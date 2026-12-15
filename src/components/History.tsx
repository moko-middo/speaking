import { useState } from 'react'
import { loadCards, loadSpeeches } from '../lib/records'
import { MAX_RANK } from '../lib/ranks'

const WEEK = ['日', '月', '火', '水', '木', '金', '土']

/** 端末の時刻での日付（YYYY-MM-DD） */
const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 完成したスピーチの数で色の濃さを決める（0 / 1 題 / 2 題 / 3 題以上） */
const levelOf = (n: number) => Math.min(n, 3)

/** 履歴タブ: がんばった日がひと目で分かるカレンダー（やる気を出すためのもの）。ほかの 2 つのアプリと同じ形 */
export default function History() {
  const now = new Date()
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const speeches = loadSpeeches()
  const cards = loadCards()

  const byDay = new Map<string, number>()
  for (const s of speeches) {
    const d = localDate(new Date(s.createdAt))
    byDay.set(d, (byDay.get(d) ?? 0) + 1)
  }
  const talks = speeches.reduce((sum, s) => sum + (s.attempts || 0), 0)
  const owned = cards.filter((c) => c.rank >= MAX_RANK).length

  // カレンダーのマス（月の初めの曜日まで空ける）
  const y = month.getFullYear()
  const m = month.getMonth()
  const days = new Date(y, m + 1, 0).getDate()
  const cells: (string | null)[] = [...Array(new Date(y, m, 1).getDay()).fill(null)]
  for (let d = 1; d <= days; d++) cells.push(localDate(new Date(y, m, d)))
  const monthDays = cells.filter((c): c is string => !!c && byDay.has(c))
  const monthCount = monthDays.reduce((s, d) => s + byDay.get(d)!, 0)
  const today = localDate(now)
  const isThisMonth = y === now.getFullYear() && m === now.getMonth()

  return (
    <section className="calendar-page">
      <div className="effort">
        <div>
          <strong>{speeches.length}</strong>
          <span className="small muted">題完成</span>
        </div>
        <div>
          <strong>{talks}</strong>
          <span className="small muted">回話した</span>
        </div>
        <div>
          <strong>🪻 {owned}</strong>
          <span className="small muted">自分の表現</span>
        </div>
      </div>

      <div className="cal-head">
        <button className="cal-nav" onClick={() => setMonth(new Date(y, m - 1, 1))} aria-label="前の月">
          ‹
        </button>
        <strong>
          {y}年{m + 1}月
        </strong>
        <button className="cal-nav" onClick={() => setMonth(new Date(y, m + 1, 1))} disabled={isThisMonth} aria-label="次の月">
          ›
        </button>
      </div>
      <p className="muted small cal-sum">
        この月：{monthDays.length}日・{monthCount}題
      </p>

      <div className="cal">
        {WEEK.map((w) => (
          <span key={w} className="cal-week small muted">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />
          const n = byDay.get(d) ?? 0
          return (
            <div key={d} className={`cal-day lv${levelOf(n)}${d === today ? ' today' : ''}`}>
              <span className="cal-date">{Number(d.slice(8))}</span>
              {n > 0 && <span className="cal-n">{n}</span>}
            </div>
          )
        })}
      </div>
      <p className="muted small cal-legend">
        <span className="cal-key lv1" /> 1題　<span className="cal-key lv2" /> 2題　<span className="cal-key lv3" /> 3題以上
      </p>
    </section>
  )
}
