import { useMemo } from 'react'
import { loadEarnings, yen } from '../lib/earnings'

const day = (iso: string) => new Date(iso).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })

// このアプリでかせいだ履歴（残高ではなく、かせいだ合計）。使うのはお財布アプリで
export default function EarningsPage({ onBack }: { onBack: () => void }) {
  const list = useMemo(() => [...loadEarnings()].reverse(), [])
  const total = list.reduce((s, e) => s + e.amount, 0)
  return (
    <div>
      <button className="link" onClick={onBack}>← もどる</button>
      <section className="advice-box total-box">
        <p className="small">このアプリでこれまでにかせいだ</p>
        <p className="earned-amount">💰 {yen(total)}</p>
        <p className="small">使い道は、お財布アプリで決めます。</p>
      </section>
      <h3>かせいだ履歴</h3>
      {list.length === 0 && <p className="empty">まだありません。1題完成させると、ここに入ります。</p>}
      {list.map((e) => (
        <div key={e.id} className="earning-row">
          <span className="earning-day">{day(e.at)}</span>
          <div className="earning-main">
            <span>{e.label}</span>
            <small>{e.detail.map((l) => `${l.label} +${l.amount}`).join('・')}</small>
          </div>
          <span className="earning-amount">+{yen(e.amount)}</span>
        </div>
      ))}
    </div>
  )
}
