import type { Drafts } from '../lib/advice'
import { SLOTS, SLOT_LABEL } from '../lib/topics'

// スピーチを、枠ごとの段落で見せる
export default function SpeechText({ text, labels = true }: { text: Drafts; labels?: boolean }) {
  return (
    <div className="speech-text">
      {SLOTS.filter((s) => text[s]?.trim()).map((s) => (
        <p key={s}>
          {labels && <small className="slot-label">{SLOT_LABEL[s]}</small>}
          {text[s]}
        </p>
      ))}
    </div>
  )
}
