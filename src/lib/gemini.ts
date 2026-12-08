// Gemini を呼び出す。混んでいたら少し待って再試行し、だめなら次のモデルに切り替える
// （podcast-tadoku の scripts/transcribe.py と同じ順番）
import { load, save } from './storage'

const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest']
const KEY_STORAGE = 'speaking.geminiKey'

// キーはこのブラウザの中にだけ保存する
export const getGeminiKey = () => load<string>(KEY_STORAGE, '')
export const setGeminiKey = (k: string) => save(KEY_STORAGE, k.trim())

export class GeminiError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function callGemini(prompt: string, schema?: object): Promise<string> {
  const key = getGeminiKey()
  if (!key) throw new GeminiError('Geminiのキーが入っていません。「設定」タブで入力してください。')

  const body: Record<string, unknown> = { contents: [{ parts: [{ text: prompt }] }] }
  if (schema) {
    body.generationConfig = { responseMimeType: 'application/json', responseSchema: schema }
  }

  let last = ''
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 60_000)
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify(body),
            signal: ctrl.signal,
          },
        )
        if (res.ok) {
          const data = await res.json()
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
          if (typeof text === 'string') return text
          last = `${model}: 返事が空でした`
        } else if (res.status === 400 || res.status === 401 || res.status === 403) {
          const detail = await res.text()
          if (/API_KEY|api key|permission/i.test(detail)) {
            throw new GeminiError('Geminiのキーが正しくないようです。「設定」タブで確認してください。')
          }
          throw new GeminiError(`Geminiでエラーが起きました（${res.status}）。`)
        } else {
          last = `${model}: ${res.status}`
        }
      } catch (e) {
        if (e instanceof GeminiError) throw e
        last = `${model}: ${e instanceof Error ? e.message : String(e)}`
      } finally {
        clearTimeout(timer)
      }
      if (attempt === 0) await sleep(3000)
    }
  }
  throw new GeminiError(`Geminiが混んでいて返事がありません。少し待ってからもう一度送ってください。（${last}）`)
}
