import { useEffect, useState } from 'react'
import { STORAGE_SYNCED, scheduleSync, syncNow } from './lib/sync'
import { ensureEarnings, totalEarned, yen } from './lib/earnings'
import EarningsPage from './components/EarningsPage'
import GuidePage from './components/GuidePage'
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
  const [showEarnings, setShowEarnings] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [total, setTotal] = useState(() => {
    // これまでの分も含めて、かせいだ記録を足りない分だけ足す
    if (ensureEarnings().length) scheduleSync()
    return totalEarned()
  })
  // 完成やカードが育ったあと・同期のあとに、合計を読み直す
  useEffect(() => {
    const refresh = () => setTotal(totalEarned())
    const onSynced = () => {
      if (ensureEarnings().length) scheduleSync()
      refresh()
    }
    const timer = setInterval(refresh, 2000)
    window.addEventListener(STORAGE_SYNCED, onSynced)
    return () => {
      clearInterval(timer)
      window.removeEventListener(STORAGE_SYNCED, onSynced)
    }
  }, [])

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
          <button className="total-chip" onClick={() => setShowEarnings(true)}>
            💰 これまでにかせいだ {yen(total)} ›
          </button>
        </header>
        {showEarnings && <EarningsPage onBack={() => setShowEarnings(false)} />}
        {sync?.error && tab !== 'settings' && (
          <button className="sync-warning" onClick={() => setTab('settings')}>
            ⚠️ 同期できていません（設定を見る）
          </button>
        )}
        {showGuide && !showEarnings && <GuidePage onBack={() => setShowGuide(false)} />}
        {!showEarnings && !showGuide && tab === 'practice' && <Practice onGuide={() => setShowGuide(true)} />}
        {!showEarnings && !showGuide && tab === 'speeches' && <Speeches key={dataVersion} />}
        {!showEarnings && !showGuide && tab === 'cards' && <Cards key={dataVersion} />}
        {!showEarnings && !showGuide && tab === 'settings' && <Settings />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={t.id === tab ? 'active' : ''}
            onClick={() => (setTab(t.id), setShowEarnings(false), setShowGuide(false))}
          >
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
