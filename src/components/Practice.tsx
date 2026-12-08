import { useEffect, useState } from 'react'
import { getAdvice, parseAdvice, type Advice, type Attempt, type Drafts } from '../lib/advice'
import { finishSpeech } from '../lib/records'
import { load, save } from '../lib/storage'
import {
  SLOTS, SLOT_LABEL, TOPICS, TYPE_LABEL, hintsFor, randomTopic, type Slot, type Topic,
} from '../lib/topics'
import AdviceView from './AdviceView'

const EMPTY: Drafts = { opinion: '', reason: '', example: '', summary: '' }
const KEY = 'speaking.practice'

// writing：話している / advice：アドバイスを読んでいる / done：完成した
type Phase = 'writing' | 'advice' | 'done'
type State = { topic: Topic; drafts: Drafts; history: Attempt[]; phase: Phase }
type Saved = { topicId: string; drafts: Drafts; history?: Attempt[]; phase?: Phase }

// 送信中の返事。届いた文字（raw）を、shown の文字数まで少しずつ見せる
type Pending = { drafts: Drafts; raw: string; shown: number; final?: Advice; error?: string }

const fresh = (excludeId?: string): State => ({
  topic: randomTopic(excludeId), drafts: EMPTY, history: [], phase: 'writing',
})

function initial(): State {
  const s = load<Saved | null>(KEY, null)
  const topic = s && TOPICS.find((t) => t.id === s.topicId)
  if (!s || !topic || s.phase === 'done') return fresh(s?.topicId)
  return { topic, drafts: { ...EMPTY, ...s.drafts }, history: s.history ?? [], phase: s.phase ?? 'writing' }
}

export default function Practice() {
  const [state, setState] = useState(initial)
  const [pending, setPending] = useState<Pending | null>(null)
  const { topic, drafts, history, phase } = state
  const last = history[history.length - 1]

  useEffect(() => {
    save<Saved>(KEY, { topicId: topic.id, drafts, history, phase })
  }, [topic.id, drafts, history, phase])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [phase, !!pending])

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
      setState((s) => ({ ...s, history: [...s.history, { drafts: d, advice: final }], phase: 'advice' }))
      setPending(null)
    }
  }, [pending])

  const setDraft = (slot: Slot, text: string) =>
    setState((s) => ({ ...s, drafts: { ...s.drafts, [slot]: text } }))

  const addHint = (slot: Slot, hint: string) => {
    const cur = drafts[slot]
    setDraft(slot, cur ? `${cur} ${hint}` : hint)
  }

  const skip = () => {
    const started = history.length > 0 || SLOTS.some((s) => drafts[s].trim())
    if (started && !confirm('このお題の内容は消えます。別のお題にしますか？')) return
    setPending(null)
    setState(fresh(topic.id))
  }

  const send = async () => {
    const sent = drafts
    setPending({ drafts: sent, raw: '', shown: 0 })
    try {
      const final = await getAdvice(topic, sent, history, (soFar) =>
        setPending((p) => p && { ...p, raw: soFar }),
      )
      setPending((p) => p && { ...p, final })
    } catch (e) {
      setPending((p) => p && { ...p, error: e instanceof Error ? e.message : String(e) })
    }
  }

  const again = () => setState((s) => ({ ...s, drafts: EMPTY, phase: 'writing' }))

  const finish = () => {
    finishSpeech(topic.id, history.length, last.advice.revised, last.drafts, history.flatMap((a) => a.advice.tips))
    setState((s) => ({ ...s, phase: 'done' }))
  }

  const hasText = SLOTS.some((s) => drafts[s].trim())

  if (phase === 'done') {
    return (
      <div className="practice done">
        <p className="big">🎉 完成しました！</p>
        <p>スピーチは「スピーチ集」に、もらった表現は「表現カード」に入れました。</p>
        <button className="primary" onClick={() => setState(fresh(topic.id))}>
          次のお題へ
        </button>
      </div>
    )
  }

  return (
    <div className="practice">
      <section className="topic-card">
        <div className="badges">
          <span className="badge">{topic.domain === 'business' ? '仕事' : '社会・暮らし'}</span>
          <span className="badge">{TYPE_LABEL[topic.type]}</span>
          {history.length > 0 && (
            <span className="badge">{history.length + (phase === 'writing' || pending ? 1 : 0)}回目</span>
          )}
        </div>
        <p className="situation">{topic.situation}</p>
        <p className="tone">💬 {topic.tone}</p>
        {history.length > 0 && (
          <div className="words">
            {topic.words.map((w) => (
              <span key={w.en} className="word">
                <b>{w.en}</b> <small>{w.ja}</small>
              </span>
            ))}
          </div>
        )}
        <button className="link" onClick={skip}>別のお題にする ⟳</button>
      </section>

      {pending && (
        <>
          <AdviceView
            advice={parseAdvice(pending.raw.slice(0, pending.shown))}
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
          <AdviceView advice={last.advice} drafts={last.drafts} />
          <div className="actions">
            <button className="secondary" onClick={again}>🎤 もう一度話す</button>
            <button className="primary" onClick={finish}>✅ これで完成</button>
          </div>
        </>
      )}

      {!pending && phase === 'writing' && (
        <>
          {last && (
            <details className="prev">
              <summary>前回のアドバイスを見る</summary>
              <AdviceView advice={last.advice} drafts={last.drafts} />
            </details>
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
