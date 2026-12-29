import { useEffect, useState } from 'react'
import { STORAGE_SYNCED, scheduleSync, syncNow } from './lib/sync'
import { ensureEarnings, totalEarned, yen } from './lib/earnings'
import { WeekBar } from './components/WeekBar'
import { conversationDays, spokenThisWeek } from './lib/week'
import EarningsPage from './components/EarningsPage'
import GuidePage from './components/GuidePage'
import { useSyncConfig } from './components/SyncSettings'
import Practice from './components/Practice'
import Settings from './components/Settings'
import Expressions from './components/Expressions'
import History from './components/History'
import { Confetti } from './components/Confetti'
import { GoalBar } from './components/GoalBar'
import { useGoalCelebration } from './hooks/useGoalCelebration'
import { dayOf, goalOf } from './lib/celebrate'
import { loadSpeeches, SPEECH_FINISHED } from './lib/records'
import { load, save } from './lib/storage'

/** 1日の目標（何題完成させるか） */
const GOAL = 1
const goalNow = () => goalOf(loadSpeeches().map((s) => s.createdAt), GOAL)

type Tab = 'practice' | 'cards' | 'history' | 'settings'

// タブの並びは3つのアプリで共通：やる → ためたもの → 履歴 → 設定
const TABS: { id: Tab; label: string }[] = [
  { id: 'practice', label: '練習' },
  { id: 'cards', label: '分析' },
  { id: 'history', label: '履歴' },
  { id: 'settings', label: '設定' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('practice')
  // 同期で記録が書きかわったら、分析（表現カード）と履歴を読み直す
  const [dataVersion, setDataVersion] = useState(0)
  const sync = useSyncConfig()
  const [showEarnings, setShowEarnings] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [total, setTotal] = useState(() => {
    // これまでの分も含めて、かせいだ記録を足りない分だけ足す
    if (ensureEarnings().length) scheduleSync()
    return totalEarned()
  })
  const [goal, setGoal] = useState(goalNow)
  const [sound, setSoundState] = useState(() => load<boolean>('speaking.sound', true))
  const setSound = (v: boolean) => (save('speaking.sound', v), setSoundState(v))
  const celebrate = useGoalCelebration(goal.today, GOAL, sound)
  const todayEarned = () =>
    load<{ at: string; amount: number }[]>('speaking.earnings', [])
      .filter((e) => dayOf(new Date(e.at)) === dayOf(new Date()))
      .reduce((s, e) => s + e.amount, 0)
  // 完成やカードが育ったあと・同期のあとに、合計を読み直す
  useEffect(() => {
    const refresh = () => (setTotal(totalEarned()), setGoal(goalNow()))
    const onSynced = () => {
      if (ensureEarnings().length) scheduleSync()
      refresh()
    }
    const timer = setInterval(refresh, 2000)
    window.addEventListener(STORAGE_SYNCED, onSynced)
    window.addEventListener(SPEECH_FINISHED, onSynced)
    return () => {
      clearInterval(timer)
      window.removeEventListener(STORAGE_SYNCED, onSynced)
      window.removeEventListener(SPEECH_FINISHED, onSynced)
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
        <header className="header">
          <div className="header-row">
            <h1>
              スピーキング<span>練習</span>
            </h1>
            <button className="balance-chip" onClick={() => setShowEarnings(true)} aria-label="かせいだお金">
              💰 {yen(total)}
            </button>
          </div>
          <GoalBar goal={goal} unit="題" sound={sound} onToggleSound={() => setSound(!sound)} />
          <WeekBar
            days={spokenThisWeek([
              ...loadSpeeches().filter((s) => !s.silent).map((s) => dayOf(new Date(s.createdAt))),
              ...conversationDays(),
            ])}
          />
        </header>
        {celebrate && (
          <Confetti
            title="🎉 今日の目標達成！"
            lines={[{ text: `🔥 ${goal.streak}日連続` }, { text: `💰 今日 +${yen(todayEarned())}`, earned: true }]}
          />
        )}
        <nav className="tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={t.id === tab && !showEarnings && !showGuide ? 'active' : ''}
              onClick={() => (setTab(t.id), setShowEarnings(false), setShowGuide(false))}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {showEarnings && <EarningsPage onBack={() => setShowEarnings(false)} />}
        {sync?.error && tab !== 'settings' && (
          <button className="sync-warning" onClick={() => setTab('settings')}>
            ⚠️ 同期できていません（設定タブで確認）
          </button>
        )}
        {showGuide && !showEarnings && <GuidePage onBack={() => setShowGuide(false)} />}
        {!showEarnings && !showGuide && tab === 'practice' && <Practice onGuide={() => setShowGuide(true)} onExpressions={() => setTab('cards')} />}
        {!showEarnings && !showGuide && tab === 'cards' && <Expressions key={dataVersion} />}
        {!showEarnings && !showGuide && tab === 'history' && <History key={dataVersion} />}
        {!showEarnings && !showGuide && tab === 'settings' && <Settings />}
      </main>
    </div>
  )
}
