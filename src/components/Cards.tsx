import { useMemo, useState } from 'react'
import { TIP_LABEL } from '../lib/advice'
import { RANKS } from '../lib/ranks'
import { loadCards } from '../lib/records'
import { speak } from '../lib/speak'

export default function Cards() {
  const cards = useMemo(loadCards, [])
  const [openId, setOpenId] = useState<string | null>(null)

  if (cards.length === 0) {
    return <p className="empty">まだカードがありません。練習で「これで完成」を押すと、もらった表現がここに入ります。</p>
  }

  return (
    <div>
      <h2 className="section-title">🪻 表現カード <small>{cards.length}枚</small></h2>
      <p className="small">
        別のお題で自分から使えると、1つ育ちます：
        {RANKS.map((r) => `${r.icon}${r.name}`).join(' → ')}
      </p>
      {[...RANKS.keys()].reverse().map((rank) => {
        const list = cards.filter((c) => c.rank === rank).reverse()
        if (list.length === 0) return null
        return (
          <section key={rank} className="rank-group">
            <h3>
              {RANKS[rank].icon} {RANKS[rank].name} <small>{list.length}枚</small>
            </h3>
            {list.map((c) => (
              <div key={c.id} className="card-item">
                <button className="card-head" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                  <b>{c.expression}</b> <small>{c.meaning_ja}</small>
                </button>
                {openId === c.id && (
                  <div className="card-body">
                    <p className="list-meta">{TIP_LABEL[c.kind ?? 'better']}・使えたお題 {c.usedIn.length}つ</p>
                    <p className="en">{c.why_en}</p>
                    <p className="ja">{c.why_ja}</p>
                    <p className="example">
                      <span className="en">例：{c.example_en}</span>
                      <span className="ja">{c.example_ja}</span>
                    </p>
                    <button className="link" onClick={() => speak(c.example_en)}>🔊 例文を聞く</button>
                  </div>
                )}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
