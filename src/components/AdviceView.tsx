import type { Advice, Drafts } from '../lib/advice'
import { markChanges } from '../lib/diff'
import { SLOTS, SLOT_LABEL } from '../lib/topics'

// 自分の答え → 少しだけ直したもの（直した単語に印）、そのあとに「もう少し良くするなら」
export default function AdviceView({ advice, drafts }: { advice: Advice; drafts: Drafts }) {
  return (
    <div className="advice">
      {advice.improved_en && (
        <section className="advice-box improved">
          <h3>🌟 前より良くなったところ</h3>
          <p className="en">{advice.improved_en}</p>
          <p className="ja">{advice.improved_ja}</p>
        </section>
      )}

      <section className="advice-box">
        <h3>✏️ あなたの答えを少しだけ直すと</h3>
        <p className="legend">
          <mark>色のついた語</mark>が直したところです
        </p>
        {SLOTS.filter((s) => drafts[s].trim() || advice.revised[s]?.trim()).map((s) => (
          <div key={s} className="revised">
            <h4>{SLOT_LABEL[s]}</h4>
            <p className="mine">{drafts[s]}</p>
            <p className="en">
              {markChanges(drafts[s], advice.revised[s] ?? '').map((p, i) => (
                <span key={i}>
                  {p.changed ? <mark>{p.text}</mark> : p.text}{' '}
                </span>
              ))}
            </p>
          </div>
        ))}
      </section>

      <section className="advice-box">
        <h3>🌱 もう少しだけ良くするなら</h3>
        {advice.tips.map((t) => (
          <div key={t.expression} className="tip">
            <p className="expression">
              {t.expression} <small>{t.meaning_ja}</small>
            </p>
            <p className="en">{t.why_en}</p>
            <p className="ja">{t.why_ja}</p>
            <p className="example">
              <span className="en">例：{t.example_en}</span>
              <span className="ja">{t.example_ja}</span>
            </p>
          </div>
        ))}
      </section>
    </div>
  )
}
