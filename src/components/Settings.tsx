import { useState } from 'react'
import { callGemini, getGeminiKey, setGeminiKey } from '../lib/gemini'
import SyncSettings from './SyncSettings'

export default function Settings() {
  const [key, setKey] = useState(getGeminiKey)
  const [editing, setEditing] = useState(() => !getGeminiKey())
  const [msg, setMsg] = useState('')
  const [testing, setTesting] = useState(false)

  const store = () => {
    setGeminiKey(key)
    setMsg(key.trim() ? '保存しました。' : 'キーを消しました。')
    if (key.trim()) setEditing(false)
  }

  const test = async () => {
    setGeminiKey(key)
    setTesting(true)
    setMsg('')
    try {
      await callGemini('Reply with just: OK')
      setMsg('✅ つながりました。')
      setEditing(false)
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="settings">
      <section className="advice-box">
        <h3>Gemini のキー</h3>
        <p className="small">
          キーは<b>このブラウザの中だけ</b>に保存されます。ほかの場所には送りません（Geminiに話しかけるときを除く）。
        </p>
        {!editing ? (
          <>
            <p className="key-ok">✅ 設定済みです（…{key.slice(-4)}）</p>
            <div className="actions">
              <button className="secondary" onClick={() => { setEditing(true); setMsg('') }}>キーを変える</button>
              <button className="primary" onClick={test} disabled={testing}>
                {testing ? '確認中…' : 'つながるか試す'}
              </button>
            </div>
          </>
        ) : (
          <>
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="ここにキーを貼りつけ"
              autoComplete="off"
            />
            <div className="actions">
              <button className="secondary" onClick={store}>保存</button>
              <button className="primary" onClick={test} disabled={!key.trim() || testing}>
                {testing ? '確認中…' : 'つながるか試す'}
              </button>
            </div>
          </>
        )}
        {msg && <p className="small">{msg}</p>}

        <details>
          <summary>キーの取り方</summary>
          <ol className="small">
            <li>
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Google AI Studio のキーのページ
              </a>
              を開き、Googleアカウントでログインします。
            </li>
            <li>「APIキーを作成」（Create API key）を押します。</li>
            <li>できたキー（「AQ.」や「AIza」で始まる長い文字列）をコピーして、上の欄に貼りつけます。</li>
            <li>「つながるか試す」を押して、✅ が出れば完了です。</li>
          </ol>
          <p className="small">
            無料枠で使えます。キーは人に見せたり、チャットに貼ったりしないでください。
          </p>
        </details>
      </section>
      <SyncSettings />
    </div>
  )
}
