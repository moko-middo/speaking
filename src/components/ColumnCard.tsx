import type { Column } from '../lib/columns'

// 待ち時間に読むコラム
export default function ColumnCard({ column }: { column: Column }) {
  return (
    <section className="column-card">
      <h3>☕ 待っている間に</h3>
      <p>{column.text}</p>
      <p className="column-angle">💡 {column.angle}</p>
    </section>
  )
}
