import { useEffect, useState } from 'react'
import {
  MIN_SPEECHES, REANALYZE_EVERY, addBanned, analyzeHabits, loadAnalyses, loadBanned, perSpeech, removeBanned,
  speechesSinceAnalysis, type Analysis, type Habit,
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
  const words = banned.map((b) => b.word.toLowerCase())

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

  const ban = (h: Habit) => {
    addBanned(h)
    setBannedState(loadBanned())
  }
  const unban = (word: string) => {
    if (!confirm(`「${word}」を禁止ワードから外しますか？`)) return
    removeBanned(word)
    setBannedState(loadBanned())
  }

  return (
    <div className="expressions">
      <section className="advice-box banned-box">
        <h3>🚫 禁止ワード <small>{banned.length}こ</small></h3>
        {banned.length === 0 ? (
          <p className="small">まだありません。下の口ぐせ分析で見つけた口ぐせを、禁止にしていきましょう。</p>
        ) : (
          <>
            <div className="banned-chips">
              {banned.map((b) => (
                <button key={b.id} className="banned-chip" onClick={() => unban(b.word)} aria-label={`${b.word} を禁止ワードから外す`}>
                  🚫 {b.word} <span>×</span>
                </button>
              ))}
            </div>
            <p className="small">
              禁止ワードは、分析のたびに増やしていけます。練習で入力すると、その場で注意と代わりの言い方が出ます。
            </p>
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
              自分で話した文（直す前）から、子どもっぽく聞こえる口ぐせを5つ見つけます。禁止ずみの言葉はのぞいて、新しい口ぐせを探します。
              {latest
                ? since >= REANALYZE_EVERY
                  ? `前回の分析から${since}題たちました。次の口ぐせを見つけましょう。`
                  : `前回の分析から${since}題（${REANALYZE_EVERY}題ごとの分析がおすすめです）。`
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
          {latest.habits.map((h) => (
            <HabitCard key={h.target} habit={h} speeches={latest.speechCount} banned={words.includes(h.target.toLowerCase())} onBan={() => ban(h)} />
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

function HabitCard({ habit: h, speeches, banned, onBan }: { habit: Habit; speeches: number; banned: boolean; onBan: () => void }) {
  return (
    <div className="habit-card">
      <div className="habit-head">
        <b className="habit-word">{h.target}</b>
        <small>{h.count}回（1題あたり{perSpeech(h.count, speeches)}回）</small>
        {banned ? (
          <span className="banned-toggle on">🚫 禁止中</span>
        ) : (
          <button className="banned-toggle" onClick={onBan}>禁止にする</button>
        )}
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
