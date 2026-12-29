import { useMemo } from 'react'
import { WEEK_BONUS, WEEK_DAYS } from '../lib/week'
import { PRICE, byDay, loadEarnings, yen } from '../lib/earnings'

const md = (date: string) => {
  const d = new Date(`${date}T12:00:00`)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

// このアプリでかせいだ履歴（残高ではなく、かせいだ合計）。1日ごとにまとめる。使うのはお財布アプリで
export default function EarningsPage({ onBack }: { onBack: () => void }) {
  const list = useMemo(loadEarnings, [])
  const days = useMemo(() => byDay(list), [list])
  const total = list.reduce((s, e) => s + e.amount, 0)
  return (
    <div>
      <button className="link" onClick={onBack}>← もどる</button>
      <section className="advice-box total-box">
        <p className="small">このアプリでこれまでにかせいだ</p>
        <p className="earned-amount">💰 {yen(total)}</p>
        <p className="small">
          使い道は、<a href="https://moko-middo.github.io/wallet/">お財布アプリ</a>で決めます。
        </p>
      </section>
      <h3>かせいだ履歴</h3>
      {days.length === 0 && <p className="empty">まだありません。1題完成させると、ここに入ります。</p>}
      {days.map((d) => (
        <div key={d.date} className="earning-row">
          <span className="earning-day">{md(d.date)}</span>
          <div className="earning-main">
            <span>{d.title}</span>
            <small>{d.lines.map((l) => `${l.label} +${l.amount}`).join('・')}</small>
          </div>
          <span className="earning-amount">+{yen(d.amount)}</span>
        </div>
      ))}
      <details className="prev">
        <summary>お金のもらい方</summary>
        <ul className="small">
          <li>1題完成させる：{yen(PRICE.complete)}（4つの枠とも声なしなら {yen(PRICE.silent)}）</li>
          <li>話し直し1回ごと：+{yen(PRICE.retry)}（1題につき{PRICE.retryMax}回まで）</li>
          <li>復習のお題を完成させる：+{yen(PRICE.review)}</li>
          <li>表現カードが育つ：🍑 {yen(PRICE.rankUp[1])}・🌼 {yen(PRICE.rankUp[2])}・🪻 {yen(PRICE.rankUp[3])}</li>
          <li>月〜日の間に{WEEK_DAYS}日、声に出して話す：+{yen(WEEK_BONUS)}（英会話と合わせて数え、お財布アプリに入ります）</li>
        </ul>
      </details>
    </div>
  )
}
