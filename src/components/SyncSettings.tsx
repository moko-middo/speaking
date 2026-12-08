import { useEffect, useState } from 'react'
import { loadConfig, saveConfig, SYNC_CHANGED, SYNC_REPO, syncNow, type SyncConfig } from '../lib/sync'

/** 同期の設定と状態を読み、変わったら読み直す */
export function useSyncConfig() {
  const [config, setConfig] = useState<SyncConfig | null>(loadConfig)
  useEffect(() => {
    const reload = () => setConfig(loadConfig())
    window.addEventListener(SYNC_CHANGED, reload)
    return () => window.removeEventListener(SYNC_CHANGED, reload)
  }, [])
  return config
}

const time = (iso: string) =>
  new Date(iso).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** 設定タブの「記録の同期」欄 */
export default function SyncSettings() {
  const config = useSyncConfig()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    await syncNow()
    setBusy(false)
  }

  const connect = async () => {
    if (!token.trim()) return
    saveConfig({ token: token.trim() })
    setToken('')
    await run()
  }

  if (!config) {
    return (
      <section className="advice-box">
        <h3>記録の同期</h3>
        <p className="small">
          スピーチ集と表現カードを、GitHub の非公開リポジトリ（{SYNC_REPO.owner}/{SYNC_REPO.repo}
          ）に自動で保存します。ほかの端末でも同じ記録が使えて、ブラウザのデータを消しても記録が残ります。
        </p>
        <input
          type="password"
          placeholder="github_pat_ で始まるトークンを貼りつけ"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
        />
        <div className="actions">
          <button className="primary" onClick={connect} disabled={!token.trim() || busy}>
            {busy ? '同期中…' : '同期を始める'}
          </button>
        </div>
        <p className="small">トークンはこのブラウザの中だけに保存され、同期のファイルには入りません。</p>
      </section>
    )
  }

  return (
    <section className="advice-box">
      <h3>記録の同期</h3>
      {config.error ? (
        <p className="error">⚠️ {config.error}</p>
      ) : (
        <p className="key-ok">
          ☁️ 同期しています{config.lastSyncedAt && `（最後の同期：${time(config.lastSyncedAt)}）`}
        </p>
      )}
      <p className="small">
        開いたとき・完成したとき・アプリを閉じたときに、{SYNC_REPO.owner}/{SYNC_REPO.repo} と自動で同期します。
      </p>
      <div className="actions">
        <button
          className="secondary"
          onClick={() =>
            confirm('この端末の同期をやめますか？（記録は消えません）') &&
            (saveConfig(null), window.dispatchEvent(new Event(SYNC_CHANGED)))
          }
        >
          同期をやめる
        </button>
        <button className="primary" onClick={run} disabled={busy}>
          {busy ? '同期中…' : '今すぐ同期'}
        </button>
      </div>
    </section>
  )
}
