// スピーチ集と表現カードの記録（ブラウザの中に保存。同期はあとで追加）
import type { Drafts, Tip } from './advice'
import { MAX_RANK } from './ranks'
import { load, save } from './storage'
import { scheduleSync } from './sync'
import { TOPICS, findTopic, type Kind, type Topic } from './topics'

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

// ランクが上がったときの知らせ
export type RankUp = { cardId: string; expression: string; from: number; to: number }

const SPEECHES = 'speaking.speeches'
const CARDS = 'speaking.cards'

export const loadSpeeches = () => load<Speech[]>(SPEECHES, [])
export const loadCards = () => load<Card[]>(CARDS, [])

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export function finishSpeech(topicId: string, attempts: number, text: Drafts, original: Drafts, tips: Tip[]): string {
  const now = new Date().toISOString()
  const id = newId()
  save(SPEECHES, [...loadSpeeches(), { id, topicId, createdAt: now, attempts, text, original }])
  const cards = loadCards()
  const known = new Set(cards.map((c) => c.expression.toLowerCase()))
  for (const t of tips) {
    if (known.has(t.expression.toLowerCase())) continue
    known.add(t.expression.toLowerCase())
    cards.push({ ...t, id: newId(), topicId, createdAt: now, rank: 0, usedIn: [] })
  }
  save(CARDS, cards)
  scheduleSync()
  return id
}

// このお題で判定してよいカード：育て中で、別のお題でもらったもの、このお題でまだ上がっていないもの
export function growingCardsFor(topicId: string): Card[] {
  return loadCards().filter((c) => c.rank < MAX_RANK && c.topicId !== topicId && !c.usedIn.includes(topicId))
}

// Geminiが「使えた」と判定したカードのランクを1つ上げる
export function rankUp(topicId: string, cardIds: string[]): RankUp[] {
  const allowed = new Set(growingCardsFor(topicId).map((c) => c.id))
  const ups: RankUp[] = []
  const cards = loadCards().map((c) => {
    if (!cardIds.includes(c.id) || !allowed.has(c.id)) return c
    ups.push({ cardId: c.id, expression: c.expression, from: c.rank, to: c.rank + 1 })
    return { ...c, rank: c.rank + 1, usedIn: [...c.usedIn, topicId] }
  })
  if (ups.length) {
    save(CARDS, cards)
    scheduleSync()
  }
  return ups
}

// 「使ってみよう」に出すカード。ランクの低いものを優先し、お題ごとに顔ぶれを変える
export function suggestCards(topicId: string, n = 2): Card[] {
  const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  return growingCardsFor(topicId)
    .sort((a, b) => a.rank - b.rank || hash(a.id + topicId) - hash(b.id + topicId))
    .slice(0, n)
}

// ---- 再登場（1週間後と1か月後） ----
const DAY = 24 * 60 * 60 * 1000
export const REVIEW_LABEL = ['1週間後の復習', '1か月後の復習']
const REVIEW_AFTER = [7 * DAY, 30 * DAY]

export type Review = { topic: Topic; stage: number; previous: Speech }

// 今日、復習の日が来ているお題（古いものから）
export function dueReviews(now = Date.now()): Review[] {
  const byTopic = new Map<string, Speech[]>()
  for (const s of loadSpeeches()) byTopic.set(s.topicId, [...(byTopic.get(s.topicId) ?? []), s])
  const out: (Review & { dueAt: number })[] = []
  for (const [topicId, list] of byTopic) {
    const stage = list.length - 1 // 1回完成→1週間後、2回完成→1か月後
    if (stage >= REVIEW_AFTER.length) continue
    const topic = findTopic(topicId)
    if (!topic) continue
    const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    const dueAt = Date.parse(sorted[0].createdAt) + REVIEW_AFTER[stage]
    if (dueAt <= now) out.push({ topic, stage, previous: sorted[sorted.length - 1], dueAt })
  }
  return out.sort((a, b) => a.dueAt - b.dueAt)
}

// その型の、まだ完成していないお題からランダムに選ぶ（全部終わっていたらその型の全体から）
export function newTopic(kind: Kind, excludeId?: string): Topic {
  const done = new Set(loadSpeeches().map((s) => s.topicId))
  const all = TOPICS.filter((t) => t.kind === kind && !t.retired && t.id !== excludeId)
  let pool = all.filter((t) => !done.has(t.id))
  if (pool.length === 0) pool = all
  return pool[Math.floor(Math.random() * pool.length)]
}
