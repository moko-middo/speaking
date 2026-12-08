import { useEffect, useMemo, useState } from 'react'
import { getAdvice, parseAdvice, type Advice, type Attempt, type CardRef, type Drafts } from '../lib/advice'
import { RANKS } from '../lib/ranks'
import {
  REVIEW_LABEL, dueReviews, finishSpeech, growingCardsFor, loadSpeeches, newTopic, rankUp, suggestCards,
  type Speech,
} from '../lib/records'
import { load, save } from '../lib/storage'
import { SLOTS, SLOT_LABEL, TOPICS, TYPE_LABEL, hintsFor, type Slot, type Topic } from '../lib/topics'
import AdviceView from './AdviceView'
import { ensureEarnings, yen, type Earning } from '../lib/earnings'
import SpeechText from './SpeechText'

const EMPTY: Drafts = { opinion: '', reason: '', example: '', summary: '' }
const KEY = 'speaking.practice'

// writing：話している / advice：アドバイスを読んでいる / done：完成した
type Phase = 'writing' | 'advice' | 'done'
// review：復習で出てきたお題のとき（何回目の復習か、前回のスピーチ）
type ReviewInfo = { stage: number; previousId: string }
type State = { topic: Topic; drafts: Drafts; history: Attempt[]; phase: Phase; review?: ReviewInfo }
type Saved = { topicId: string; drafts: Drafts; history?: Attempt[]; phase?: Phase; review?: ReviewInfo }

// 送信中の返事。届いた文字（raw）を、shown の文字数まで少しずつ見せる
type Pending = { drafts: Drafts; cards: CardRef[]; raw: string; shown: number; final?: Advice; error?: string }

const fresh = (excludeId?: string): State => ({
  topic: newTopic(excludeId), drafts: EMPTY, history: [], phase: 'writing',
})

function initial(): State {
  const s = load<Saved | null>(KEY, null)
  const topic = s && TOPICS.find((t) => t.id === s.topicId)
  if (!s || !topic || s.phase === 'done') return fresh(s?.topicId)
  return {
    topic, drafts: { ...EMPTY, ...s.drafts }, history: s.history ?? [], phase: s.phase ?? 'writing', review: s.review,
  }
}

export default function Practice() {
  const [state, setState] = useState(initial)
  const [pending, setPending] = useState<Pending | null>(null)
  const [earned, setEarned] = useState<Earning | null>(null) // 完成でかせいだ分（完成の画面に出す）
  const { topic, drafts, history, phase, review } = state
  const last = history[history.length - 1]

  useEffect(() => {
    save<Saved>(KEY, { topicId: topic.id, drafts, history, phase, review })
  }, [topic.id, drafts, history, phase, review])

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
  const suggestions = useMemo(() => suggestCards(topic.id), [topic.id, history.length])
  const previous: Speech | undefined = useMemo(
    () => (review ? loadSpeeches().find((s) => s.id === review.previousId) : undefined),
    [review],
  )

  const setDraft = (slot: Slot, text: string) =>
    setState((s) => ({ ...s, drafts: { ...s.drafts, [slot]: text } }))

  const addHint = (slot: Slot, hint: string) => {
    const cur = drafts[slot]
    setDraft(slot, cur ? `${cur} ${hint}` : hint)
  }

  const skip = () => {
    if (started && !confirm('このお題の内容は消えます。別のお題にしますか？')) return
    setPending(null)
    setState(fresh(topic.id))
  }

  const startReview = () => {
    if (!nextReview) return
    if (started && !confirm('いまのお題の内容は消えます。復習のお題に切り替えますか？')) return
    setState({
      topic: nextReview.topic, drafts: EMPTY, history: [], phase: 'writing',
      review: { stage: nextReview.stage, previousId: nextReview.previous.id },
    })
  }

  const send = async () => {
    const sent = drafts
    const cards = growingCardsFor(topic.id).map((c) => ({ id: c.id, expression: c.expression }))
    setPending({ drafts: sent, cards, raw: '', shown: 0 })
    try {
      const final = await getAdvice(topic, sent, history, cards, (soFar) =>
        setPending((p) => p && { ...p, raw: soFar }),
      )
      setPending((p) => p && { ...p, final })
    } catch (e) {
      setPending((p) => p && { ...p, error: e instanceof Error ? e.message : String(e) })
    }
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
      <div className="practice done">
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
                <SpeechText text={previous.text} />
              </div>
              <div>
                <h4>今回</h4>
                <SpeechText text={last.advice.revised} />
              </div>
            </div>
          </section>
        )}
        <button className="primary" onClick={() => (setEarned(null), setState(fresh(topic.id)))}>
          次のお題へ
        </button>
      </div>
    )
  }

  return (
    <div className="practice">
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
          <span className="badge">{topic.domain === 'business' ? '仕事' : '社会・暮らし'}</span>
          <span className="badge">{TYPE_LABEL[topic.type]}</span>
          {history.length > 0 && (
            <span className="badge">{history.length + (phase === 'writing' || pending ? 1 : 0)}回目</span>
          )}
        </div>
        <p className="situation">{topic.situation}</p>
        <p className="tone">💬 {topic.tone}</p>
        <button className="link" onClick={skip}>別のお題にする ⟳</button>
      </section>

      {pending && (
        <>
          <AdviceView
            advice={parseAdvice(pending.raw.slice(0, pending.shown), pending.cards)}
            drafts={pending.drafts}
            streaming={!pending.error}
          />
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
          <AdviceView advice={last.advice} drafts={last.drafts} rankUps={last.rankUps} />
          <div className="actions">
            <button className="secondary" onClick={again}>🎤 もう一度話す</button>
            <button className="primary" onClick={finish}>✅ これで完成</button>
          </div>
        </>
      )}

      {!pending && phase === 'writing' && (
        <>
          {previous && (
            <details className="prev">
              <summary>前回のスピーチを見る（{new Date(previous.createdAt).toLocaleDateString('ja-JP')}）</summary>
              <div className="advice-box">
                <SpeechText text={previous.text} />
              </div>
            </details>
          )}
          {last && (
            <details className="prev">
              <summary>前回のアドバイスを見る</summary>
              <AdviceView advice={last.advice} drafts={last.drafts} />
            </details>
          )}
          {suggestions.length > 0 && (
            <section className="try-cards">
              <h3>🪻 使ってみよう</h3>
              {suggestions.map((c) => (
                <p key={c.id}>
                  <span className="rank-icon-sm">{RANKS[c.rank].icon}</span>
                  <b>{c.expression}</b> <small>{c.meaning_ja}</small>
                </p>
              ))}
            </section>
          )}
          {SLOTS.map((slot) => (
            <section key={slot} className="slot">
              <h3>{SLOT_LABEL[slot]}</h3>
              <div className="hints">
                {hintsFor(topic.type, slot).map((h) => (
                  <button key={h} className="hint" onClick={() => addHint(slot, h)}>
                    {h}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={drafts[slot]}
                onChange={(e) => setDraft(slot, e.target.value)}
                placeholder="キーボードのマイクで話してください。日本語が混ざってもOKです"
              />
            </section>
          ))}
          <button className="primary" disabled={!hasText} onClick={send}>
            送信してアドバイスをもらう
          </button>
        </>
      )}
    </div>
  )
}
