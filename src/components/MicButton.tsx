import { useEffect, useRef, useState } from 'react'

/**
 * 英語専用のマイクボタン。キーボード（Gboard）の音声入力を使わず、アプリから
 * ブラウザの音声認識に「イギリス英語（en-GB）」を指定して聞き取る。
 * 途中で日本語に切り替わることがない。止めるまで聞き取りを続ける（黙ると区切って次を聞く）
 */

// ブラウザの音声認識（Chrome では webkitSpeechRecognition）
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

const Ctor = (): (new () => Recognition) | undefined => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const micSupported = () => typeof window !== 'undefined' && !!Ctor()

/** いま聞き取っているボタン（同時に 2 つは動かさない） */
let active: { stop: () => void } | null = null

export default function MicButton({ onText }: { onText: (text: string) => void }) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const rec = useRef<Recognition | null>(null)
  const on = useRef(false)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  const stop = () => {
    on.current = false
    rec.current?.stop()
    setListening(false)
    setInterim('')
    if (active?.stop === stop) active = null
  }

  const start = () => {
    const C = Ctor()
    if (!C) return
    active?.stop()
    active = { stop }
    setError('')
    on.current = true
    const r = new C()
    r.lang = 'en-GB'
    // Android の Chrome は continuous だと同じ文を何度も返すことがあるので、1 文ずつ聞いて続ける
    r.continuous = false
    r.interimResults = true
    r.onresult = (e) => {
      let text = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) {
          const t = res[0].transcript.trim()
          if (t) onTextRef.current(t)
        } else text += res[0].transcript
      }
      setInterim(text)
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      on.current = false
      setError(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'マイクが許可されていません。ブラウザの設定でマイクを許可してください'
          : e.error === 'network'
            ? '音声認識にはインターネット接続が必要です'
            : `聞き取りが止まりました（${e.error}）`,
      )
    }
    r.onend = () => {
      setInterim('')
      // 止めるボタンを押すまでは、続けて聞く
      if (on.current) {
        try {
          r.start()
          return
        } catch {
          /* 続けられなければ止める */
        }
      }
      setListening(false)
      if (active?.stop === stop) active = null
    }
    rec.current = r
    r.start()
    setListening(true)
  }

  useEffect(() => () => {
    on.current = false
    rec.current?.abort()
  }, [])

  if (!micSupported()) return null
  return (
    <div className="mic">
      <button type="button" className={`mic-btn${listening ? ' on' : ''}`} onClick={listening ? stop : start}>
        {listening ? '⏹ 止める' : '🎤 英語で話す'}
      </button>
      {listening && <span className="mic-interim">{interim || '聞いています…'}</span>}
      {error && <p className="mic-error">{error}</p>}
    </div>
  )
}
