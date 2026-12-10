import { useEffect, useMemo, useState } from 'react'
import { getAdvice, parseAdvice, type Advice, type Attempt, type CardRef, type Drafts } from '../lib/advice'
import { RANKS } from '../lib/ranks'
import {
  REVIEW_LABEL, dueReviews, finishSpeech, growingCardsFor, loadSpeeches, newTopic, rankUp,
  type Speech,
} from '../lib/records'
import { load, save } from '../lib/storage'
import {
  DOMAIN_LABEL, KINDS, KIND_DESC, KIND_ICON, KIND_LABEL, SLOTS, TYPE_LABEL, addMyTopic, findTopic, hintsFor, slotLabel,
  type Kind, type Slot, type Topic,
} from '../lib/topics'
import AdviceView from './AdviceView'
import { ensureEarnings, yen, type Earning } from '../lib/earnings'
import SpeechText from './SpeechText'
import ColumnCard from './ColumnCard'
import MicButton from './MicButton'
import { columnFor } from '../lib/columns'
import { bannedIn, dueForAnalysis, loadBanned } from '../lib/habits'

const EMPTY: Drafts = { opinion: '', reason: '', example: '', summary: '' }
const KEY = 'speaking.practice'
const DRILL = 'speaking.drill' // 最後に選んだ型

// writing：話している / advice：アドバイスを読んでいる / done：完成した
type Phase = 'writing' | 'advice' | 'done'
// review：復習で出てきたお題のとき（何回目の復習か、前回のスピーチ）
type ReviewInfo = { stage: number; previousId: string }
type State = { topic: Topic; drafts: Drafts; history: Attempt[]; phase: Phase; review?: ReviewInfo }
type Saved = { topicId: string; drafts: Drafts; history?: Attempt[]; phase?: Phase; review?: ReviewInfo }

// 送信中の返事。届いた文字（raw）を、shown の文字数まで少しずつ見せる
type Pending = { drafts: Drafts; cards: CardRef[]; raw: string; shown: number; final?: Advice; error?: string }

const fresh = (kind: Kind, excludeId?: string): State => ({
  topic: newTopic(kind, excludeId), drafts: EMPTY, history: [], phase: 'writing',
})

function initial(): State {
  const s = load<Saved | null>(KEY, null)
  const topic = s && findTopic(s.topicId)
  if (!s || !topic || s.phase === 'done') return fresh(topic?.kind ?? load<Kind>(DRILL, 'argue'), s?.topicId)
  return {
    topic, drafts: { ...EMPTY, ...s.drafts }, history: s.history ?? [], phase: s.phase ?? 'writing', review: s.review,
  }
}

export default function Practice({ onGuide, onExpressions }: { onGuide: () => void; onExpressions: () => void }) {
  const [state, setState] = useState(initial)
  const [pending, setPending] = useState<Pending | null>(null)
  const [earned, setEarned] = useState<Earning | null>(null) // 完成でかせいだ分（完成の画面に出す）
  const { topic, drafts, history, phase, review } = state
  const kind = topic.kind
  const [writingOwn, setWritingOwn] = useState(false) // 自分でお題を決めているところ
  const [own, setOwn] = useState('')
  const banned = useMemo(loadBanned, [topic.id, phase])
  const last = history[history.length - 1]

  useEffect(() => {
    save<Saved>(KEY, { topicId: topic.id, drafts, history, phase, review })
    save<Kind>(DRILL, topic.kind)
  }, [topic.id, topic.kind, drafts, history, phase, review])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [phase, !!pending, topic.id])

  // 文字を少しずつ出す。全部出し終わって、返事も最後まで届いたら記録に入れる
  useEffect(() => {
    if (!pending || pending.error) return
    if (pending.shown < pending.raw.length) {
      const id = requestAnimationFrame(() =>
        setPending((p) =>
          p && { ...p, shown: Math.min(p.raw.length, p.shown + Math.max(2, Math.ceil((p.raw.length - p.shown) / 15))) },
        ),
      )
      return () => cancelAnimationFrame(id)
    }
    if (pending.final) {
      const { drafts: d, final } = pending
      const rankUps = rankUp(topic.id, final.used ?? [])
      if (rankUps.length) ensureEarnings()
      setState((s) => ({ ...s, history: [...s.history, { drafts: d, advice: final, rankUps }], phase: 'advice' }))
      setPending(null)
    }
  }, [pending, topic.id])

  // 復習の日が来ているお題（まだ何も始めていないときだけ案内する）
  const reviews = useMemo(() => (phase === 'writing' ? dueReviews() : []), [phase, topic.id])
  const nextReview = reviews.find((r) => r.topic.id !== topic.id)
  const started = history.length > 0 || SLOTS.some((s) => drafts[s].trim())
  const previous: Speech | undefined = useMemo(
    () => (review ? loadSpeeches().find((s) => s.id === review.previousId) : undefined),
    [review],
  )

  const setDraft = (slot: Slot, text: string) =>
    setState((s) => ({ ...s, drafts: { ...s.drafts, [slot]: text } }))

  // 🎤 で聞き取った英語を、その枠の続きに足す
  const appendDraft = (slot: Slot, text: string) =>
    setState((s) => {
      const cur = s.drafts[slot].trimEnd()
      return { ...s, drafts: { ...s.drafts, [slot]: cur ? `${cur} ${text}` : text } }
    })

  const addHint = (slot: Slot, hint: string) => {
    const cur = drafts[slot]
    setDraft(slot, cur ? `${cur} ${hint}` : hint)
  }

  const skip = () => {
    if (started && !confirm('このお題の内容は消えます。別のお題にしますか？')) return
    setPending(null)
    setState(fresh(kind, topic.id))
  }

  // 型（ドリル）を切りかえる
  const chooseKind = (k: Kind) => {
    if (k === kind && !review) return
    if (started && !confirm('いまのお題の内容は消えます。ドリルを切りかえますか？')) return
    setPending(null)
    setWritingOwn(false)
    setState(fresh(k))
  }

  // 自分で決めたお題で始める
  const startOwn = () => {
    const text = own.trim()
    if (!text) return
    if (started && !confirm('いまのお題の内容は消えます。自分のお題に切りかえますか？')) return
    setPending(null)
    setState({ topic: addMyTopic(kind, text), drafts: EMPTY, history: [], phase: 'writing' })
    setOwn('')
    setWritingOwn(false)
  }

  const startReview = () => {
    if (!nextReview) return
    if (started && !confirm('いまのお題の内容は消えます。復習のお題に切り替えますか？')) return
    setState({
      topic: nextReview.topic, drafts: EMPTY, history: [], phase: 'writing',
      review: { stage: nextReview.stage, previousId: nextReview.previous.id },
    })
  }

  const send = async (sent: Drafts = drafts, hist: Attempt[] = history) => {
    const cards = growingCardsFor(topic.id).map((c) => ({ id: c.id, expression: c.expression }))
    setPending({ drafts: sent, cards, raw: '', shown: 0 })
    try {
      const final = await getAdvice(topic, sent, hist, cards, (soFar) =>
        setPending((p) => p && { ...p, raw: soFar }),
      )
      setPending((p) => p && { ...p, final })
    } catch (e) {
      setPending((p) => p && { ...p, error: e instanceof Error ? e.message : String(e) })
    }
  }

  // 返事が途中で止まったとき：同じ内容をもう一度送る（止まった回の記録は消す）
  const resend = () => {
    const hist = history.slice(0, -1)
    setState((s) => ({ ...s, history: hist }))
    void send(last.drafts, hist)
  }

  const again = () => setState((s) => ({ ...s, drafts: EMPTY, phase: 'writing' }))

  const finish = () => {
    const id = finishSpeech(topic.id, history.length, last.advice.revised, last.drafts, history.flatMap((a) => a.advice.tips))
    setEarned(ensureEarnings().find((e) => e.id === `speech:${id}`) ?? null)
    setState((s) => ({ ...s, phase: 'done' }))
  }

  const hasText = SLOTS.some((s) => drafts[s].trim())

  if (phase === 'done') {
    const ups = history.flatMap((a) => a.rankUps ?? [])
    return (
      <div className={`practice done kind-${kind}`}>
        <p className="big">🎉 完成しました！</p>
        {earned && (
          <div className="earned">
            <p className="earned-amount">💰 +{yen(earned.amount)}</p>
            <p className="small">{earned.detail.map((l) => `${l.label} +${yen(l.amount)}`).join('・')}</p>
          </div>
        )}
        <p>スピーチは「スピーチ集」に、もらった表現は「表現カード」に入れました。</p>
        {ups.length > 0 && (
          <p>
            このお題で育った表現：
            {ups.map((u) => `${RANKS[u.to].icon} ${u.expression}`).join('、')}
          </p>
        )}
        {previous && last && (
          <section className="compare">
            <h3>前回とくらべる</h3>
            <div className="compare-cols">
              <div>
                <h4>前回（{new Date(previous.createdAt).toLocaleDateString('ja-JP')}）</h4>
                <SpeechText text={previous.text} kind={kind} />
              </div>
              <div>
                <h4>今回</h4>
                <SpeechText text={last.advice.revised} kind={kind} />
              </div>
            </div>
          </section>
        )}
        {dueForAnalysis() && (
          <section className="review-banner">
            <p>🔍 口ぐせ分析をするタイミングです。いつもの言い方がどれだけ減ったか、たしかめてみましょう。</p>
            <button className="secondary wide" onClick={onExpressions}>表現タブで分析する</button>
          </section>
        )}
        <button className="primary" onClick={() => (setEarned(null), setState(fresh(kind, topic.id)))}>
          次のお題へ
        </button>
      </div>
    )
  }

  return (
    <div className={`practice kind-${kind}`}>
      {phase === 'writing' && !pending && history.length === 0 && (
        <section className="drills">
          <div className="drill-buttons">
            {KINDS.map((k) => (
              <button key={k} className={`drill kind-${k} ${k === kind ? 'active' : ''}`} onClick={() => chooseKind(k)}>
                <span className="drill-icon">{KIND_ICON[k]}</span>
                <span className="drill-name">{KIND_LABEL[k]}</span>
              </button>
            ))}
          </div>
          <p className="drill-desc">
            {KIND_ICON[kind]} <b>{KIND_LABEL[kind]}</b>：{KIND_DESC[kind]}
            <button className="link" onClick={onGuide}>4つの型の考え方 ›</button>
          </p>
        </section>
      )}
      {phase === 'writing' && !pending && nextReview && !started && (
        <section className="review-banner">
          <p>
            🔁 <b>復習の日です</b>（{REVIEW_LABEL[nextReview.stage]}
            {reviews.length > 1 ? `、ほかに${reviews.length - 1}題` : ''}）
          </p>
          <p className="small">{nextReview.topic.situation}</p>
          <button className="secondary wide" onClick={startReview}>このお題をもう一度話す</button>
        </section>
      )}

      <section className="topic-card">
        <div className="badges">
          {review && <span className="badge review">{REVIEW_LABEL[review.stage]}</span>}
          <span className="badge kind">{KIND_ICON[kind]} {KIND_LABEL[kind]}</span>
          <span className="badge">{DOMAIN_LABEL[topic.domain]}</span>
          {topic.type !== 'custom' && <span className="badge">{TYPE_LABEL[topic.type]}</span>}
          {history.length > 0 && (
            <span className="badge">{history.length + (phase === 'writing' || pending ? 1 : 0)}回目</span>
          )}
        </div>
        <p className="situation">{topic.situation}</p>
        {topic.tone && <p className="tone">💬 {topic.tone}</p>}
        {phase === 'writing' && !pending && history.length === 0 && (
          <div className="topic-actions">
            <button className="link" onClick={skip}>🎲 別のお題にする</button>
            <button className="link" onClick={() => setWritingOwn((v) => !v)}>✏️ 自分でお題を決める</button>
          </div>
        )}
        {writingOwn && (
          <div className="own-topic">
            <p className="small">{KIND_LABEL[kind]}の型で話したいお題を書いてください。（例：今日の会議で思ったこと）</p>
            <textarea rows={2} value={own} onChange={(e) => setOwn(e.target.value)} placeholder="どんなことを話しますか？" />
            <div className="actions">
              <button className="secondary" onClick={() => setWritingOwn(false)}>やめる</button>
              <button className="primary" disabled={!own.trim()} onClick={startOwn}>このお題で話す</button>
            </div>
          </div>
        )}
      </section>

      {pending && (
        <>
          <AdviceView
            advice={parseAdvice(pending.raw.slice(0, pending.shown), pending.cards)}
            drafts={pending.drafts}
            kind={kind}
            streaming={!pending.error}
          />
          {!pending.error && <ColumnCard column={columnFor(topic, history.length)} />}
          {pending.error && (
            <>
              <p className="error">{pending.error}</p>
              <button className="secondary wide" onClick={() => setPending(null)}>
                ← 戻って送り直す
              </button>
            </>
          )}
        </>
      )}

      {!pending && phase === 'advice' && last && (
        <>
          <AdviceView advice={last.advice} drafts={last.drafts} kind={kind} rankUps={last.rankUps} />
          {last.advice.incomplete && (
            <button className="primary wide" onClick={resend}>🔄 同じ内容で送り直す</button>
          )}
          <div className="actions">
            <button className="secondary" onClick={again}>🎤 もう一度話す</button>
            <button className="primary" onClick={finish}>✅ これで完成</button>
          </div>
          <details className="prev">
            <summary>☕ さっきのコラムをもう一度読む</summary>
            <ColumnCard column={columnFor(topic, history.length - 1)} />
          </details>
        </>
      )}

      {!pending && phase === 'writing' && (
        <>
          {previous && (
            <details className="prev">
              <summary>前回のスピーチを見る（{new Date(previous.createdAt).toLocaleDateString('ja-JP')}）</summary>
              <div className="advice-box">
                <SpeechText text={previous.text} kind={kind} />
              </div>
            </details>
          )}
          {last && (
            <details className="prev">
              <summary>前回のアドバイスを見る</summary>
              <AdviceView advice={last.advice} drafts={last.drafts} kind={kind} />
            </details>
          )}
          {banned.length > 0 && (
            <p className="banned-line">
              {banned.map((b) => (
                <span key={b.id} className="banned-chip small-chip">🚫 {b.word}</span>
              ))}
              <small>は使わずに話そう</small>
            </p>
          )}
          {SLOTS.map((slot) => (
            <section key={slot} className="slot">
              <h3>{slotLabel(kind, slot)}</h3>
              <div className="hints">
                {hintsFor(topic, slot).map((h) => (
                  <button key={h} className="hint" onClick={() => addHint(slot, h)}>
                    {h}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={drafts[slot]}
                onChange={(e) => setDraft(slot, e.target.value)}
                placeholder="🎤で英語を話してください。日本語が混ざるところは手で打ってOKです"
              />
              <MicButton onText={(t) => appendDraft(slot, t)} />
              {bannedIn(drafts[slot], banned).map((b) => (
                <p key={b.id} className="banned-warn">
                  🚫 「{b.word}」が入っています
                  {b.alternatives?.length ? <> → <b>{b.alternatives.join(' / ')}</b></> : '。別の言い方にしてみよう'}
                </p>
              ))}
            </section>
          ))}
          <button className="primary" disabled={!hasText} onClick={() => void send()}>
            送信してアドバイスをもらう
          </button>
        </>
      )}
    </div>
  )
}
