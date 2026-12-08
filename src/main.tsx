import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './style.css'
import { registerSW } from 'virtual:pwa-register'

// 新しい版が公開されていたら、自動で切り替える（開き直さなくてよいように）
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    // 開いたままでも、ときどき新しい版がないか確かめる
    setInterval(() => void reg.update(), 60 * 60 * 1000)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update()
    })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
