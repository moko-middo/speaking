import { useEffect, useMemo, useState } from 'react'
import { loadSpeeches, type Speech } from '../lib/records'
import { speak, stopSpeaking } from '../lib/speak'
import { KINDS, KIND_ICON, KIND_LABEL, SLOTS, TYPE_LABEL, findTopic, type Kind } from '../lib/topics'
import SpeechText from './SpeechText'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('ja-JP')

export default function Speeches() {
  const speeches = useMemo(() => [...loadSpeeches()].reverse(), [])
  const [openId, setOpenId] = useState<string | null>(null)
  const open = speeches.find((s) => s.id === openId)
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const kindOf = (topicId: string) => findTopic(topicId)?.kind ?? 'argue'
  const shown = filter === 'all' ? speeches : speeches.filter((s) => kindOf(s.topicId) === filter)

  useEffect(() => () => stopSpeaking(), [])

  if (open) return <SpeechPage speech={open} all={speeches} onBack={() => setOpenId(null)} onOpen={setOpenId} />

  if (speeches.length === 0) {
    return <p className="empty">まだスピーチがありません。練習タブで「これで完成」を押すと、ここに入ります。</p>
  }

  return (
    <div>
      <h2 className="section-title">📖 スピーチ集 <small>{speeches.length}本</small></h2>
      <div className="filter-chips">
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>すべて</button>
        {KINDS.map((k) => (
          <button key={k} className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
            {KIND_ICON[k]} {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="empty">この型のスピーチはまだありません。</p>}
      {shown.map((s) => {
        const topic = findTopic(s.topicId)
        return (
          <button key={s.id} className="list-item" onClick={() => setOpenId(s.id)}>
            <span className="list-meta">
              {fmt(s.createdAt)}
              {topic && `・${KIND_ICON[topic.kind]} ${KIND_LABEL[topic.kind]}・${TYPE_LABEL[topic.type]}`}
              ・{s.attempts}回話した
            </span>
            <span className="list-title">{topic?.situation ?? '（お題が見つかりません）'}</span>
          </button>
        )
      })}
    </div>
  )
}

function SpeechPage({ speech, all, onBack, onOpen }: {
  speech: Speech; all: Speech[]; onBack: () => void; onOpen: (id: string) => void
}) {
  const topic = findTopic(speech.topicId)
  const kind = topic?.kind ?? 'argue'
  const [playing, setPlaying] = useState(false)
  const [showOriginal, setShowOriginal] = useState(false)
  const others = all.filter((s) => s.topicId === speech.topicId && s.id !== speech.id)

  useEffect(() => {
    window.scrollTo(0, 0)
    stopSpeaking()
    setPlaying(false)
  }, [speech.id])

  const toggle = () => {
    if (playing) {
      stopSpeaking()
      setPlaying(false)
    } else {
      setPlaying(true)
      speak(SLOTS.map((s) => speech.text[s]).filter(Boolean).join(' '), () => setPlaying(false))
    }
  }

  return (
    <div className="speech-page">
      <button className="link" onClick={onBack}>← 一覧へ</button>
      <p className="list-meta">{fmt(speech.createdAt)}・{speech.attempts}回話した</p>
      <p className="situation">{topic?.situation}</p>
      <div className="book">
        <SpeechText text={speech.text} kind={kind} labels={false} />
      </div>
      <div className="actions">
        <button className="primary" onClick={toggle}>{playing ? '⏹ 止める' : '🔊 読み上げる'}</button>
      </div>
      <details className="prev" open={showOriginal} onToggle={(e) => setShowOriginal(e.currentTarget.open)}>
        <summary>最後に自分で話した文を見る</summary>
        <div className="advice-box">
          <SpeechText text={speech.original} kind={kind} />
        </div>
      </details>
      {others.length > 0 && (
        <section>
          <h3>同じお題のほかのスピーチ</h3>
          {others.map((o) => (
            <button key={o.id} className="list-item" onClick={() => onOpen(o.id)}>
              <span className="list-meta">{fmt(o.createdAt)}・{o.attempts}回話した</span>
            </button>
          ))}
        </section>
      )}
    </div>
  )
}
