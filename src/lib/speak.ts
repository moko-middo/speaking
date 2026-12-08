// iPhoneに入っている英語の声で読み上げる（お金はかからない）
export function speak(text: string, onEnd?: () => void) {
  const synth = window.speechSynthesis
  if (!synth) return alert('この端末では読み上げが使えません。')
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.95
  const voice = synth.getVoices().find((v) => v.lang === 'en-US' && v.localService) ??
    synth.getVoices().find((v) => v.lang.startsWith('en'))
  if (voice) u.voice = voice
  if (onEnd) {
    u.onend = onEnd
    u.onerror = onEnd
  }
  synth.speak(u)
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel()
}
