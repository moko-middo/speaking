import { useState } from 'react'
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
  return (
    <div className="app">
      <main className="main">
        <header className="app-header">
          <h1>🪻 スピーキング練習</h1>
          <p>1つの話題について、長く話し続ける練習</p>
        </header>
        {tab === 'practice' && <Practice />}
        {tab === 'speeches' && <Speeches />}
        {tab === 'cards' && <Cards />}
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
