import { useEffect, useState } from 'react'
import {
  MAX_BANNED, MIN_SPEECHES, REANALYZE_EVERY, analyzeHabits, changesSince, loadAnalyses, loadBanned, perSpeech,
  setBanned, speechesSinceAnalysis, type Analysis, type Habit,
} from '../lib/habits'
import { loadCards, loadSpeeches } from '../lib/records'
import Cards from './Cards'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('ja-JP')

// 表現タブ：禁止ワード・口ぐせ分析・これまでの表現カード
export default function Expressions() {
  const [analyses, setAnalyses] = useState(loadAnalyses)
  const [banned, setBannedState] = useState(loadBanned)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const speeches = loadSpeeches().length
  const since = speechesSinceAnalysis()
  const latest = analyses[analyses.length - 1]
  const prev = analyses[analyses.length - 2]
  const changes = latest && prev ? changesSince(prev, latest) : []
  const words = banned.map((b) => b.word)

  useEffect(() => {
    if (!busy) return
    setSeconds(0)
    const id = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [busy])

  const run = async () => {
    setBusy(true)
    setError('')
    try {
      await analyzeHabits()
      setAnalyses(loadAnalyses())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (word: string) => {
    const next = words.includes(word) ? words.filter((w) => w !== word) : [...words, word]
    if (next.length > MAX_BANNED) return alert(`禁止ワードは${MAX_BANNED}つまでです。どれかを外してから選んでください。`)
    setBanned(next)
    setBannedState(loadBanned())
  }

  return (
    <div className="expressions">
      <section className="advice-box banned-box">
        <h3>🚫 いまの禁止ワード</h3>
        {words.length === 0 ? (
          <p className="small">まだありません。下の口ぐせ分析から、{MAX_BANNED}つまで選べます。</p>
        ) : (
          <>
            <div className="banned-chips">
              {words.map((w) => (
                <button key={w} className="banned-chip" onClick={() => toggle(w)} aria-label={`${w} を禁止ワードから外す`}>
                  🚫 {w} <span>×</span>
                </button>
              ))}
            </div>
            <p className="small">練習で入力すると、その場で注意が出ます。×で外せます。</p>
          </>
        )}
      </section>

      <section className="habit-run">
        <h3>🔍 口ぐせ分析</h3>
        {speeches < MIN_SPEECHES ? (
          <p className="small">スピーチを{MIN_SPEECHES}本完成させると、分析できます（いま{speeches}本）。</p>
        ) : (
          <>
            <p className="small">
              自分で話した文（直す前）から、子どもっぽく聞こえる口ぐせを5つ見つけます。
              {latest
                ? since >= REANALYZE_EVERY
                  ? `前回の分析から${since}題たちました。もう一度分析して、減ったかどうかくらべてみましょう。`
                  : `前回の分析から${since}題（あと${REANALYZE_EVERY - since}題で、くらべるのにちょうどよくなります）。`
                : ''}
            </p>
            <button className="primary wide" disabled={busy} onClick={run}>
              {busy ? `分析しています…${seconds >= 3 ? `（${seconds}秒）` : ''}` : latest ? 'もう一度分析する' : '口ぐせを分析する'}
            </button>
            {error && <p className="error">{error}</p>}
          </>
        )}
      </section>

      {latest && (
        <section>
          <p className="list-meta">
            {fmt(latest.createdAt)}の分析（新しいほうから{latest.speechCount}題）
          </p>
          {changes.length > 0 && (
            <div className="advice-box improved">
              <h3>📉 前回の口ぐせは、どうなった？</h3>
              <p className="small">1題あたりに使った回数（前回の分析 → そのあとのスピーチ）</p>
              {changes.map((c) => (
                <p key={c.target}>
                  <b>{c.target}</b>：{c.before}回 → {c.after}回 {c.after < c.before ? (c.after === 0 ? '🎓 卒業！' : '👍') : ''}
                </p>
              ))}
            </div>
          )}
          {latest.habits.map((h) => (
            <HabitCard key={h.target} habit={h} speeches={latest.speechCount} banned={words.includes(h.target)} onToggle={() => toggle(h.target)} />
          ))}
        </section>
      )}

      {analyses.length > 1 && (
        <details className="prev">
          <summary>これまでの分析（{analyses.length - 1}回）</summary>
          {[...analyses].slice(0, -1).reverse().map((a: Analysis) => (
            <p key={a.id} className="small">
              {fmt(a.createdAt)}：{a.habits.map((h) => `${h.target}（${perSpeech(h.count, a.speechCount)}回/題）`).join('、')}
            </p>
          ))}
        </details>
      )}

      <details className="prev">
        <summary>🪻 これまでの表現カード（{loadCards().length}枚）</summary>
        <Cards />
      </details>
    </div>
  )
}

function HabitCard({ habit: h, speeches, banned, onToggle }: { habit: Habit; speeches: number; banned: boolean; onToggle: () => void }) {
  return (
    <div className="habit-card">
      <div className="habit-head">
        <b className="habit-word">{h.target}</b>
        <small>{h.count}回（1題あたり{perSpeech(h.count, speeches)}回）</small>
        <button className={banned ? 'banned-toggle on' : 'banned-toggle'} onClick={onToggle}>
          {banned ? '🚫 禁止中' : '禁止にする'}
        </button>
      </div>
      <p className="small">{h.why_ja}</p>
      <div className="ladder">
        <p><span className="ladder-label">今</span>{h.now}</p>
        <p><span className="ladder-label">1段上</span>{h.step1}</p>
        <p><span className="ladder-label">2段上</span>{h.step2}</p>
      </div>
      {h.alternatives.length > 0 && <p className="small">代わりに：{h.alternatives.join(' / ')}</p>}
    </div>
  )
}
