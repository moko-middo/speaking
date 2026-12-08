import { useEffect, useState } from 'react'
import { STORAGE_SYNCED, syncNow } from './lib/sync'
import { useSyncConfig } from './components/SyncSettings'
import Practice from './components/Practice'
import Settings from './components/Settings'
import Speeches from './components/Speeches'
import Cards from './components/Cards'

type Tab = 'practice' | 'speeches' | 'cards' | 'settings'

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'practice', icon: '🎤', label: '練習' },
  { id: 'speeches', icon: '📖', label: 'スピーチ集' },
  { id: 'cards', icon: '🪻', label: '表現カード' },
  { id: 'settings', icon: '⚙️', label: '設定' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('practice')
  // 同期で記録が書きかわったら、スピーチ集とカードを読み直す
  const [dataVersion, setDataVersion] = useState(0)
  const sync = useSyncConfig()

  // 開いたとき・アプリを閉じたとき・電波が戻ったときに同期する
  useEffect(() => {
    if (!sync) return
    void syncNow()
    const onHide = () => document.visibilityState === 'hidden' && void syncNow()
    const onOnline = () => void syncNow()
    const onSynced = () => setDataVersion((v) => v + 1)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('online', onOnline)
    window.addEventListener(STORAGE_SYNCED, onSynced)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('online', onOnline)
      window.removeEventListener(STORAGE_SYNCED, onSynced)
    }
  }, [!!sync])
  return (
    <div className="app">
      <main className="main">
        <header className="app-header">
          <h1>🪻 スピーキング練習</h1>
          <p>1つの話題について、長く話し続ける練習</p>
        </header>
        {sync?.error && tab !== 'settings' && (
          <button className="sync-warning" onClick={() => setTab('settings')}>
            ⚠️ 同期できていません（設定を見る）
          </button>
        )}
        {tab === 'practice' && <Practice />}
        {tab === 'speeches' && <Speeches key={dataVersion} />}
        {tab === 'cards' && <Cards key={dataVersion} />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={t.id === tab ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
