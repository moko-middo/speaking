// スピーチ集と表現カードの記録（ブラウザの中に保存。同期はあとで追加）
import type { Drafts, Tip } from './advice'
import { load, save } from './storage'

export type Speech = {
  id: string
  topicId: string
  createdAt: string
  attempts: number
  text: Drafts // 完成版（最後のアドバイスで少し直したもの）
  original: Drafts // 最後に自分で話したもの
}

export type Card = Tip & {
  id: string
  topicId: string
  createdAt: string
  rank: number // 0=さくらんぼ … 3=すみれ
  usedIn: string[] // 自分から使えたお題のID
}

const SPEECHES = 'speaking.speeches'
const CARDS = 'speaking.cards'

export const loadSpeeches = () => load<Speech[]>(SPEECHES, [])
export const loadCards = () => load<Card[]>(CARDS, [])

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export function finishSpeech(topicId: string, attempts: number, text: Drafts, original: Drafts, tips: Tip[]) {
  const now = new Date().toISOString()
  save(SPEECHES, [...loadSpeeches(), { id: newId(), topicId, createdAt: now, attempts, text, original }])
  const cards = loadCards()
  const known = new Set(cards.map((c) => c.expression.toLowerCase()))
  for (const t of tips) {
    if (known.has(t.expression.toLowerCase())) continue
    known.add(t.expression.toLowerCase())
    cards.push({ ...t, id: newId(), topicId, createdAt: now, rank: 0, usedIn: [] })
  }
  save(CARDS, cards)
}
