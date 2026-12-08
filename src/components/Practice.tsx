import { useEffect, useState } from 'react'
import { load, save } from '../lib/storage'
import {
  SLOTS, SLOT_LABEL, TOPICS, TYPE_LABEL, hintsFor, randomTopic,
  type Slot, type Topic,
} from '../lib/topics'

type Drafts = Record<Slot, string>
const EMPTY: Drafts = { opinion: '', reason: '', example: '', summary: '' }
const KEY = 'speaking.practice'

// attempt：このお題で何回送信したか。1回目は自力で話すので、単語のヒントは出さない
type Saved = { topicId: string; drafts: Drafts; attempt?: number }

function initial(): { topic: Topic; drafts: Drafts; attempt: number } {
  const s = load<Saved | null>(KEY, null)
  const topic = s && TOPICS.find((t) => t.id === s.topicId)
  if (s && topic) return { topic, drafts: { ...EMPTY, ...s.drafts }, attempt: s.attempt ?? 0 }
  return { topic: randomTopic(), drafts: EMPTY, attempt: 0 }
}

export default function Practice() {
  const [state, setState] = useState(initial)
  const { topic, drafts, attempt } = state

  useEffect(() => {
    save<Saved>(KEY, { topicId: topic.id, drafts, attempt })
  }, [topic.id, drafts, attempt])

  const setDraft = (slot: Slot, text: string) =>
    setState((s) => ({ ...s, drafts: { ...s.drafts, [slot]: text } }))

  const addHint = (slot: Slot, hint: string) => {
    const cur = drafts[slot]
    setDraft(slot, cur ? `${cur} ${hint}` : hint)
  }

  const skip = () => {
    const filled = SLOTS.some((s) => drafts[s].trim())
    if (filled && !confirm('入力した内容は消えます。別のお題にしますか？')) return
    setState({ topic: randomTopic(topic.id), drafts: EMPTY, attempt: 0 })
  }

  const hasText = SLOTS.some((s) => drafts[s].trim())

  return (
    <div className="practice">
      <section className="topic-card">
        <div className="badges">
          <span className="badge">{topic.domain === 'business' ? '仕事' : '社会・暮らし'}</span>
          <span className="badge">{TYPE_LABEL[topic.type]}</span>
        </div>
        <p className="situation">{topic.situation}</p>
        <p className="tone">💬 {topic.tone}</p>
        {attempt > 0 && (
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

      <button className="primary" disabled={!hasText} title="アドバイスは次のステップでつなぎます">
        送信してアドバイスをもらう
      </button>
      <p className="note">※ アドバイスの機能は、次のステップでつなぎます。</p>
    </div>
  )
}
