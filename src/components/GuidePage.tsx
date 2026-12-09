import { useEffect } from 'react'
import { KINDS, KIND_DESC, KIND_ICON, KIND_LABEL, SLOTS, SLOT_NAMES, type Kind } from '../lib/topics'

// 型ごとの「中の種類」と、その型の大事なところ
const KIND_DETAIL: Record<Kind, { types: string; point: string; basis: string }> = {
  argue: {
    types: '意見を言う／比べて選ぶ／提案',
    point: '最初に結論を言い、理由と例で支えて、最後にもう一度結論にもどる。聞き手が迷わない話し方です。',
    basis: 'PREP法（Point → Reason → Example → Point）。ビジネス文書の書き方として広まった手法です。',
  },
  narrate: {
    types: '学びを語る／思い出を語る／最近の話／紹介する／ハプニング／もしも',
    point: '起きた順に話し、聞き手が場面を思い浮かべられるようにする。最後に「だから今こう思う」で締めると、ただの出来事が意味のある話になります。',
    basis: '言語学者ラボフ（Labov）が整理した「物語の構造」：場面の説明 → 出来事 → 評価（どう感じたか）→ 結末。',
  },
  explain: {
    types: 'やり方／仕組み／文化・習慣／報告',
    point: '最初に全体像を見せてから、ポイントを2つにしぼって順に話す。知らない人の目線に立つのがコツです。',
    basis: '説明文の基本の型（全体 → 部分 → まとめ）。',
  },
  negotiate: {
    types: '説得／断る／苦情',
    point: 'いきなり本題に入らず、まず相手を受け止める（お礼・気持ちへの理解）。代わりの案と次の一歩まで言えると、関係を保ったまま話が前に進みます。',
    basis: '言語学の「言語行為論」と「ポライトネス理論」（相手の気分を害しかねない言い方をどう和らげるか）。',
  },
}

// このアプリの話し方の4つの型と、その元になっている考え方
export default function GuidePage({ onBack }: { onBack: () => void }) {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="guide">
      <button className="link" onClick={onBack}>← もどる</button>
      <h2 className="section-title">📐 4つの型の考え方</h2>
      <p>
        「どんな話でも英語で話せる」ようになるために、話し方を<b>何のために話すか</b>で4つの型に分けています。
        型ごとに、4つの枠（話す順番）がちがいます。
      </p>

      {KINDS.map((k) => (
        <section key={k} className={`guide-kind kind-${k}`}>
          <h3>
            {KIND_ICON[k]} {KIND_LABEL[k]} <small>{KIND_DESC[k]}</small>
          </h3>
          <p className="guide-flow">{SLOTS.map((s) => SLOT_NAMES[k][s]).join(' → ')}</p>
          <p>{KIND_DETAIL[k].point}</p>
          <p className="small">お題の種類：{KIND_DETAIL[k].types}</p>
          <p className="small">元になっている考え方：{KIND_DETAIL[k].basis}</p>
        </section>
      ))}

      <h3>ほかの分け方とくらべると</h3>
      <div className="table-wrap">
        <table className="guide-table">
          <thead>
            <tr>
              <th>このアプリ</th>
              <th>ベインの4つの型</th>
              <th>CEFR（ひとりで話す力）</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>🧭 主張</td><td>Argumentation（主張）</td><td>主張する</td></tr>
            <tr><td>📖 語り</td><td>Narration（語り）</td><td>経験を語る</td></tr>
            <tr><td>🗺️ 説明</td><td>Exposition（説明）</td><td>情報を伝える</td></tr>
            <tr><td>🤝 交渉</td><td>―</td><td>―（「やりとり」の側の力）</td></tr>
            <tr><td>―</td><td>Description（描写）</td><td>―（「経験を語る」に含まれる）</td></tr>
          </tbody>
        </table>
      </div>
      <ul className="guide-notes">
        <li>
          <b>ベインの4つの型</b>：19世紀の修辞学者アレクサンダー・ベインが整理した、文章の4つの型。英語の作文教育で今も定番の分け方です。
        </li>
        <li>
          <b>CEFR</b>：英語力の A1〜C2 を決めている、ヨーロッパの言語の共通の基準。「ひとりで続けて話す力」を、経験を語る・情報を伝える・主張する、に分けています。
        </li>
        <li>
          <b>主張・語り・説明</b>の3つは、どの分け方にも出てくる、いちばん確かな柱です。
        </li>
        <li>
          <b>交渉</b>は文章の型の理論にはありませんが、仕事の英語では欠かせない力なので、4本目の柱として足しています。
        </li>
        <li>
          <b>描写</b>（様子を目に浮かぶように話す）は、話す練習では「語り」や「説明」の中に自然に入ってくるので、独立させていません。
        </li>
      </ul>

      <h3>お題のもらい方</h3>
      <p>
        型を選ぶと、その型のお題がランダムに出てきます。
        「✏️ 自分でお題を決める」を押すと、選んでいる型の枠で、好きなことについて話せます（つぶやきや日記のように使えます）。
        どちらも、完成すると1週間後・1か月後に復習の案内が出ます。
      </p>
    </div>
  )
}
