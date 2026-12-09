// Gemini を呼び出す。混んでいたら少し待って再試行し、だめなら次のモデルに切り替える
// （podcast-tadoku の scripts/transcribe.py と同じ順番）
import { load, save } from './storage'

const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest']
const KEY_STORAGE = 'speaking.geminiKey'
const PREFERRED_KEY = 'speaking.geminiModel' // 前回うまくいったモデル

// キーはこのブラウザの中にだけ保存する
export const getGeminiKey = () => load<string>(KEY_STORAGE, '')
export const setGeminiKey = (k: string) => save(KEY_STORAGE, k.trim())

export class GeminiError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// 返事の前の「考える時間」を短くする設定。モデルの世代で書き方がちがうので、断られたら次を試す
// （新しい世代：thinkingLevel / ひとつ前の世代：thinkingBudget / どちらもだめなら設定なし）
const THINKING: (object | null)[] = [{ thinkingLevel: 'minimal' }, { thinkingBudget: 0 }, null]
const THINKING_KEY = 'speaking.geminiThinking' // モデルごとに、通った設定の番号を覚えておく
const thinkingIndex = (model: string) => load<Record<string, number>>(THINKING_KEY, {})[model] ?? 0
const rememberThinking = (model: string, i: number) =>
  save(THINKING_KEY, { ...load<Record<string, number>>(THINKING_KEY, {}), [model]: i })

type Options = {
  schema?: object // JSONで返してほしいとき
  onText?: (soFar: string) => void // 指定すると、文字が届くたびに呼ばれる（少しずつ表示）
  complete?: (text: string) => boolean // 返事が最後まで届いたかを見分ける（届いていなければ次のモデルで）
}

// ---- 時間がかかった場所を調べるための記録（設定タブで見られる。キーや文章は入れない） ----
export type GeminiStep = {
  model: string
  thinking: string // 考える時間の設定
  result: string // ok / 400 / timeout など
  headers?: number // 返事が始まるまで（ミリ秒）
  firstChunk?: number // 最初のかたまりが届くまで（考え中のメモも含む）
  firstText?: number // 画面に出す文字が最初に届くまで
  end: number
  finish?: string // 返事が終わった理由（STOP なら正常）
}
export type GeminiLog = { at: string; steps: GeminiStep[]; hidden?: boolean; offline?: boolean }
const LOG_KEY = 'speaking.geminiLog'
export const loadGeminiLog = () => load<GeminiLog[]>(LOG_KEY, [])

export async function callGemini(prompt: string, opts: Options = {}): Promise<string> {
  const log: GeminiLog = { at: new Date().toISOString(), steps: [] }
  // 待っている間にアプリを離れたか（スマホは裏に回ると通信が止まることがある）・電波がなかったか
  const onHide = () => document.visibilityState === 'hidden' && (log.hidden = true)
  const onOffline = () => (log.offline = true)
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('offline', onOffline)
  if (!navigator.onLine) log.offline = true
  try {
    return await callGeminiInner(prompt, opts, log.steps)
  } finally {
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('offline', onOffline)
    save(LOG_KEY, [log, ...loadGeminiLog()].slice(0, 5))
  }
}

async function callGeminiInner(prompt: string, opts: Options, steps: GeminiStep[]): Promise<string> {
  const key = getGeminiKey()
  if (!key) throw new GeminiError('Geminiのキーが入っていません。「設定」タブで入力してください。')

  const bodyFor = (model: string) => {
    const config: Record<string, unknown> = { maxOutputTokens: 8192 }
    if (opts.schema) Object.assign(config, { responseMimeType: 'application/json', responseSchema: opts.schema })
    const thinking = THINKING[thinkingIndex(model)]
    if (thinking) config.thinkingConfig = thinking
    return { contents: [{ parts: [{ text: prompt }] }], generationConfig: config }
  }
  // 少しずつ受け取る（ストリーム）。途中で切れたときは、そのモデルに「まとめて受け取る」でもう一度頼む
  let stream = !!opts.onText
  const isComplete = (t: string) => !opts.complete || opts.complete(t)

  let last = ''
  // 送り方：ヘッダーで送る → だめならURLに付けて送る（新しい「AQ.」のキーのため）
  let useQuery = false
  // 前回うまく返事をくれたモデルから試す（いつものモデルが混んでいて止まりがちなときのため）
  const preferred = load<string>(PREFERRED_KEY, '')
  const order = MODELS.includes(preferred) ? [preferred, ...MODELS.filter((m) => m !== preferred)] : MODELS
  let partial = '' // 途中で止まった返事（ほかのモデルでもだめだったときに使う）
  for (const model of order) {
    stream = !!opts.onText
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController()
      // 返事が始まるまでは25秒で見切って次のモデルへ。始まってからは、60秒とぎれたら打ち切る
      let timer = setTimeout(() => ctrl.abort(), 25_000)
      let received = ''
      const t0 = performance.now()
      const ms = () => Math.round(performance.now() - t0)
      const step: GeminiStep = {
        model: stream ? model : `${model}（まとめて受け取る）`, thinking: JSON.stringify(THINKING[thinkingIndex(model)] ?? 'なし'), result: '', end: 0,
      }
      steps.push(step)
      try {
        const base = `https://generativelanguage.googleapis.com/v1beta/models/${model}:`
        const params = new URLSearchParams()
        if (stream) params.set('alt', 'sse')
        if (useQuery) params.set('key', key)
        const qs = params.toString()
        const url = `${base}${stream ? 'streamGenerateContent' : 'generateContent'}${qs ? `?${qs}` : ''}`
        const res = await fetch(url, {
          method: 'POST',
          headers: useQuery
            ? { 'Content-Type': 'application/json' }
            : { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(bodyFor(model)),
          signal: ctrl.signal,
        })
        step.headers = ms()
        step.result = String(res.status)
        clearTimeout(timer)
        timer = setTimeout(() => ctrl.abort(), 60_000)
        if (res.ok) {
          if (!stream) {
            const data = await res.json()
            const text = textOf(data)
            step.finish = data?.candidates?.[0]?.finishReason
            if (text && isComplete(text)) {
              opts.onText?.(text)
              return (save(PREFERRED_KEY, model), text)
            }
            if (text) {
              step.result = `途中で止まった（${step.finish ?? '理由不明'}）`
              partial = text.length > partial.length ? text : partial
              last = `${model}: 返事が途中で止まりました`
              break
            }
            last = `${model}: 返事が空でした`
          } else {
            // 少しずつ届く返事を読む
            const reader = res.body!.getReader()
            const decoder = new TextDecoder()
            let buf = ''
            const handle = (ev: string) => {
              const line = ev.split(/\r?\n/).find((l) => l.startsWith('data:'))
              if (!line) return
              try {
                const data = JSON.parse(line.slice(5))
                const finish = data?.candidates?.[0]?.finishReason
                if (finish) step.finish = finish
                received += textOf(data)
                if (received) step.firstText ??= ms()
                opts.onText!(received)
              } catch {
                /* 途中の切れ端は無視 */
              }
            }
            for (;;) {
              const { done, value } = await reader.read()
              if (done) break
              step.firstChunk ??= ms()
              clearTimeout(timer)
              timer = setTimeout(() => ctrl.abort(), 60_000)
              buf += decoder.decode(value, { stream: true })
              const events = buf.split(/\r?\n\r?\n/)
              buf = events.pop() ?? ''
              events.forEach(handle)
            }
            if (buf.trim()) handle(buf) // 最後のかたまり（区切りの空行がないとき）
            if (received && isComplete(received)) return (save(PREFERRED_KEY, model), received)
            if (received) {
              // 途中で止まった返事。同じモデルに、まとめて受け取る形ですぐ頼み直す
              step.result = `途中で止まった（${step.finish ?? '理由不明'}）`
              partial = received.length > partial.length ? received : partial
              last = `${model}: 返事が途中で止まりました`
              stream = false
              attempt--
              continue
            }
            last = `${model}: 返事が空でした`
          }
        } else if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) {
          const detail = await res.text()
          if (!useQuery && (res.status === 401 || res.status === 403)) {
            useQuery = true // 別の送り方でもう一度
            attempt--
            continue
          }
          // 考える時間の設定がこのモデルに合わないときは、次の書き方でもう一度
          const ti = thinkingIndex(model)
          if (res.status === 400 && /thinking/i.test(detail) && ti < THINKING.length - 1) {
            rememberThinking(model, ti + 1)
            attempt--
            continue
          }
          if (res.status === 404) {
            last = `${model}: 404`
            break // このモデルは使えないので次へ
          }
          throw new GeminiError(`Geminiに断られました（${res.status}）。理由：${reason(detail)}`)
        } else {
          last = `${model}: ${res.status}`
        }
      } catch (e) {
        if (e instanceof GeminiError) throw e
        // 途中まで表示したあとで切れたときは、やり直さずに知らせる
        if (received) throw new GeminiError('通信が途中で切れました。もう一度送ってください。')
        const msg = e instanceof Error ? e.message : String(e)
        last = `${model}: ${msg}`
        const noReply = ctrl.signal.aborted && step.headers === undefined
        step.result = !ctrl.signal.aborted ? `通信エラー（${msg.slice(0, 60)}）`
          : noReply ? '25秒たっても返事が始まらない' : '返事が60秒とぎれた'
        step.end = ms()
        clearTimeout(timer)
        if (noReply) break // このモデルは今つかまらないので、すぐ次のモデルへ
      } finally {
        step.end = ms()
        clearTimeout(timer)
      }
      if (attempt === 0) await sleep(3000)
    }
  }
  if (partial) return partial
  throw new GeminiError(`Geminiが混んでいて返事がありません。少し待ってからもう一度送ってください。（${last}）`)
}

// 返事から文章の部分だけを取り出す（考え中のメモは除く）
function textOf(data: unknown): string {
  const parts = (data as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] })
    ?.candidates?.[0]?.content?.parts ?? []
  return parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('')
}

// Googleの返事から理由の部分だけ取り出す（キーそのものは含まれない）
function reason(detail: string): string {
  try {
    const e = JSON.parse(detail)?.error
    const extra = (e?.details ?? []).map((d: { reason?: string }) => d.reason).filter(Boolean).join(', ')
    return [e?.status, e?.message, extra].filter(Boolean).join(' / ').slice(0, 300)
  } catch {
    return detail.slice(0, 300)
  }
}
