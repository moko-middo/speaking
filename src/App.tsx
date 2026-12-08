import { useState } from 'react'
import { RANKS } from './lib/ranks'
import Practice from './components/Practice'
import Settings from './components/Settings'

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
        {tab === 'speeches' && <p>スピーチ集（これから作ります）</p>}
        {tab === 'cards' && (
          <div>
            <h2>表現カード</h2>
            <ul className="ranks">
              {RANKS.map((r) => (
                <li key={r.name}>
                  <span className="rank-icon">{r.icon}</span> {r.name}
                  {r.note && <small>（{r.note}）</small>}
                </li>
              ))}
            </ul>
          </div>
        )}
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
