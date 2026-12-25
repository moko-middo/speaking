import { useEffect, useState } from 'react'
import { TIP_LABEL, type Advice, type Drafts, type Tip, type TipKind } from '../lib/advice'
import { markChanges } from '../lib/diff'
import { RANKS } from '../lib/ranks'
import type { RankUp } from '../lib/records'
import { PRICE, yen } from '../lib/earnings'
import { SLOTS, slotLabel, type Kind, type Slot } from '../lib/topics'

type Props = { advice: Advice; drafts: Drafts; kind: Kind; streaming?: boolean; rankUps?: RankUp[]; silent?: Slot[] }

// 自分の答え → 少しだけ直したもの（直した単語に印）、そのあとに3種類のアドバイス
export default function AdviceView({ advice, drafts, kind, streaming, rankUps, silent = [] }: Props) {
  const slots = SLOTS.filter((s) => advice.revised[s]?.trim())
  const nothingYet = !advice.improved_en && slots.length === 0 && advice.tips.length === 0

  return (
    <div className="advice">
      {streaming && nothingYet && (
        <p className="thinking">
          あなたの答えを読んでいます<span className="dots" />
          <Seconds />
        </p>
      )}

      {rankUps && rankUps.length > 0 && (
        <section className="advice-box rankup">
          {rankUps.map((u) => (
            <p key={u.cardId}>
              {RANKS[u.from].icon} → {RANKS[u.to].icon} <b>{u.expression}</b> が使えました！
              {u.to === RANKS.length - 1 && '（すみれ組になりました🎉）'}
              <span className="plus"> 💰 +{yen(PRICE.rankUp[u.to])}</span>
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
          <h3>{slots.every((s) => silent.includes(s)) ? '🎧 お手本' : '✏️ あなたの答えを少しだけ直すと'}</h3>
          <p className="legend">
            <mark>色のついた語</mark>が直したところです
          </p>
          {slots.map((s) => (
            <div key={s} className="revised">
              <h4>{slotLabel(kind, s)}</h4>
              {silent.includes(s) ? (
                <>
                  <p className="mine">🤫 頭の中で話しました。🎧 お手本：</p>
                  <p className="en">{advice.revised[s]}</p>
                </>
              ) : (
                <>
                  <p className="mine">{drafts[s]}</p>
                  <p className="en">
                    {markChanges(drafts[s], advice.revised[s]).map((p, i) => (
                      <span key={i}>
                        {p.changed ? <mark>{p.text}</mark> : p.text}{' '}
                      </span>
                    ))}
                  </p>
                </>
              )}
            </div>
          ))}
        </section>
      )}

      {groupByKind(advice.tips).map(([kind, tips]) => (
        <section key={kind} className="advice-box">
          <h3>{TIP_LABEL[kind]}</h3>
          {tips.map((t, i) => (
            <div key={i} className="tip">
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
            </div>
          ))}
        </section>
      ))}

      {streaming && !nothingYet && <p className="thinking small-thinking"><span className="dots" /></p>}
      {advice.incomplete && !streaming && (
        <p className="error">
          ⚠️ Geminiの返事が途中で止まってしまいました。下の「同じ内容で送り直す」を押すと、話した内容はそのままで、もう一度アドバイスをもらえます。
        </p>
      )}
    </div>
  )
}

// 同じ観点のアドバイスを1つの枠にまとめる（古い記録は観点が混ざっている）
function groupByKind(tips: Tip[]): [TipKind, Tip[]][] {
  const groups: [TipKind, Tip[]][] = []
  for (const t of tips) {
    const kind = t.kind ?? 'better'
    const last = groups[groups.length - 1]
    if (last && last[0] === kind) last[1].push(t)
    else groups.push([kind, [t]])
  }
  return groups
}

// 待っている秒数
function Seconds() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setN((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [])
  return n >= 3 ? <small className="seconds">（{n}秒）</small> : null
}
