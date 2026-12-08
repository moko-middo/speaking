import { TIP_LABEL, type Advice, type Drafts } from '../lib/advice'
import { markChanges } from '../lib/diff'
import { RANKS } from '../lib/ranks'
import type { RankUp } from '../lib/records'
import { SLOTS, SLOT_LABEL } from '../lib/topics'

type Props = { advice: Advice; drafts: Drafts; streaming?: boolean; rankUps?: RankUp[] }

// 自分の答え → 少しだけ直したもの（直した単語に印）、そのあとに3種類のアドバイス
export default function AdviceView({ advice, drafts, streaming, rankUps }: Props) {
  const slots = SLOTS.filter((s) => advice.revised[s]?.trim())
  const nothingYet = !advice.improved_en && slots.length === 0 && advice.tips.length === 0

  return (
    <div className="advice">
      {streaming && nothingYet && (
        <p className="thinking">
          あなたの答えを読んでいます<span className="dots" />
        </p>
      )}

      {rankUps && rankUps.length > 0 && (
        <section className="advice-box rankup">
          {rankUps.map((u) => (
            <p key={u.cardId}>
              {RANKS[u.from].icon} → {RANKS[u.to].icon} <b>{u.expression}</b> が使えました！
              {u.to === RANKS.length - 1 && '（すみれ組になりました🎉）'}
            </p>
          ))}
        </section>
      )}

      {advice.improved_en && (
        <section className="advice-box improved">
          <h3>🌟 前より良くなったところ</h3>
          <p className="en">{advice.improved_en}</p>
          {advice.improved_ja && <p className="ja">{advice.improved_ja}</p>}
        </section>
      )}

      {slots.length > 0 && (
        <section className="advice-box">
          <h3>✏️ あなたの答えを少しだけ直すと</h3>
          <p className="legend">
            <mark>色のついた語</mark>が直したところです
          </p>
          {slots.map((s) => (
            <div key={s} className="revised">
              <h4>{SLOT_LABEL[s]}</h4>
              <p className="mine">{drafts[s]}</p>
              <p className="en">
                {markChanges(drafts[s], advice.revised[s]).map((p, i) => (
                  <span key={i}>
                    {p.changed ? <mark>{p.text}</mark> : p.text}{' '}
                  </span>
                ))}
              </p>
            </div>
          ))}
        </section>
      )}

      {advice.tips.map((t, i) => (
        <section key={i} className="advice-box">
          <h3>{TIP_LABEL[t.kind ?? 'better']}</h3>
          {t.expression && (
            <p className="expression">
              {t.expression} {t.meaning_ja && <small>{t.meaning_ja}</small>}
            </p>
          )}
          {t.why_en && <p className="en">{t.why_en}</p>}
          {t.why_ja && <p className="ja">{t.why_ja}</p>}
          {t.example_en && (
            <p className="example">
              <span className="en">例：{t.example_en}</span>
              {t.example_ja && <span className="ja">{t.example_ja}</span>}
            </p>
          )}
        </section>
      ))}

      {streaming && !nothingYet && <p className="thinking small-thinking"><span className="dots" /></p>}
    </div>
  )
}
