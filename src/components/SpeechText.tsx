import type { Drafts } from '../lib/advice'
import { SLOTS, slotLabel, type Kind } from '../lib/topics'

// スピーチを、枠ごとの段落で見せる
export default function SpeechText({ text, kind, labels = true }: { text: Drafts; kind: Kind; labels?: boolean }) {
  return (
    <div className="speech-text">
      {SLOTS.filter((s) => text[s]?.trim()).map((s) => (
        <p key={s}>
          {labels && <small className="slot-label">{slotLabel(kind, s)}</small>}
          {text[s]}
        </p>
      ))}
    </div>
  )
}
