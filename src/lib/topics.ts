import raw from '../data/topics.json'

export type TopicType =
  | 'persuade' | 'decline' | 'propose' | 'complain'
  | 'compare' | 'experience' | 'opinion'

export type Topic = {
  id: string
  type: TopicType
  domain: 'business' | 'social'
  situation: string
  tone: string
  words: { en: string; ja: string }[]
}

export const TOPICS = raw as Topic[]

export const TYPE_LABEL: Record<TopicType, string> = {
  persuade: '説得', decline: '断る', propose: '提案', complain: '苦情',
  compare: '比べて選ぶ', experience: '経験を話す', opinion: '意見を言う',
}

// 4つの枠：意見・理由・具体例・まとめ
export const SLOTS = ['opinion', 'reason', 'example', 'summary'] as const
export type Slot = (typeof SLOTS)[number]
export const SLOT_LABEL: Record<Slot, string> = {
  opinion: '① 意見', reason: '② 理由', example: '③ 具体例', summary: '④ まとめ',
}

const COMMON: Record<Slot, string[]> = {
  opinion: ['I think…', 'In my opinion…', 'I believe that…'],
  reason: ['The main reason is…', 'This is because…', 'On top of that…'],
  example: ['For example…', 'For instance…', 'Let me give you an example.'],
  summary: ['So, in short…', 'That\'s why I…', 'To sum up…'],
}

// 種類ごとに、最初の枠（意見）のヒントだけ変える
const OPENER: Record<TopicType, string[]> = {
  persuade: ['I understand your concern, but…', 'I really think we should…'],
  decline: ['Thank you for asking, but…', 'I\'m afraid I can\'t…'],
  propose: ['I\'d like to suggest…', 'How about…?'],
  complain: ['I\'d like to talk about a problem…', 'I\'m calling about…'],
  compare: ['I would choose… over…', 'Both have good points, but…'],
  experience: ['One time, I…', 'I remember when…'],
  opinion: COMMON.opinion,
}

export function hintsFor(type: TopicType, slot: Slot): string[] {
  return slot === 'opinion' ? OPENER[type] : COMMON[slot]
}

export function randomTopic(excludeId?: string): Topic {
  const pool = TOPICS.filter((t) => t.id !== excludeId)
  return pool[Math.floor(Math.random() * pool.length)]
}
