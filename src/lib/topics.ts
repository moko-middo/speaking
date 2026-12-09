import raw from '../data/topics.json'
import { load, save } from './storage'

// 4つの型（くわしくは「4つの型の考え方」のページ）
export type Kind = 'argue' | 'narrate' | 'explain' | 'negotiate'
export const KINDS: Kind[] = ['argue', 'narrate', 'explain', 'negotiate']
export const KIND_LABEL: Record<Kind, string> = {
  argue: '主張', narrate: '語り', explain: '説明', negotiate: '交渉',
}
export const KIND_ICON: Record<Kind, string> = {
  argue: '🧭', narrate: '📖', explain: '🗺️', negotiate: '🤝',
}
export const KIND_DESC: Record<Kind, string> = {
  argue: '考えを筋道立てて話す',
  narrate: '出来事を物語にする',
  explain: '知らない人に分かってもらう',
  negotiate: '気をつかって相手を動かす',
}

// 型の中の種類
export type TopicType =
  | 'opinion' | 'compare' | 'propose'
  | 'lesson' | 'memory' | 'recent' | 'introduce' | 'happening' | 'whatif'
  | 'howto' | 'mechanism' | 'culture' | 'report'
  | 'persuade' | 'decline' | 'complain'
  | 'custom'

export type Topic = {
  id: string
  kind: Kind
  type: TopicType
  domain: 'business' | 'social' | 'custom'
  situation: string
  tone: string
  retired?: boolean // もう出さないお題（前のスピーチを見るために残している）
  createdAt?: string // 自分で決めたお題のとき
}

export const TYPE_LABEL: Record<TopicType, string> = {
  opinion: '意見を言う', compare: '比べて選ぶ', propose: '提案',
  lesson: '学びを語る', memory: '思い出を語る', recent: '最近の話', introduce: '紹介する',
  happening: 'ハプニング', whatif: 'もしも',
  howto: 'やり方', mechanism: '仕組み', culture: '文化・習慣', report: '報告',
  persuade: '説得', decline: '断る', complain: '苦情',
  custom: '自分のお題',
}

export const DOMAIN_LABEL: Record<Topic['domain'], string> = {
  business: '仕事', social: '社会・暮らし', custom: '自分で決めた',
}

export const TOPICS = raw as Topic[]

// ---- 自分で決めたお題（同期する） ----
export const MY_TOPICS = 'speaking.myTopics'
export const loadMyTopics = () => load<Topic[]>(MY_TOPICS, [])

export function addMyTopic(kind: Kind, situation: string): Topic {
  const topic: Topic = {
    id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kind, type: 'custom', domain: 'custom', situation, tone: '', createdAt: new Date().toISOString(),
  }
  save(MY_TOPICS, [...loadMyTopics(), topic])
  return topic
}

export const findTopic = (id: string): Topic | undefined =>
  TOPICS.find((t) => t.id === id) ?? loadMyTopics().find((t) => t.id === id)

// ---- 4つの枠（中身は型ごとに変わる。保存のときの名前は共通） ----
export const SLOTS = ['opinion', 'reason', 'example', 'summary'] as const
export type Slot = (typeof SLOTS)[number]

export const SLOT_NAMES: Record<Kind, Record<Slot, string>> = {
  argue: { opinion: '意見', reason: '理由', example: '具体例', summary: 'まとめ' },
  narrate: { opinion: '場面', reason: '出来事', example: 'どうした・どう感じた', summary: '学び・今思うこと' },
  explain: { opinion: '全体像', reason: '1つめのポイント', example: '2つめのポイント', summary: 'まとめ' },
  negotiate: { opinion: '切り出す', reason: '自分の立場', example: '代わりの案', summary: '次の一歩' },
}
const NUM: Record<Slot, string> = { opinion: '①', reason: '②', example: '③', summary: '④' }
export const slotLabel = (kind: Kind, slot: Slot) => `${NUM[slot]} ${SLOT_NAMES[kind][slot]}`

// Gemini に伝える、枠ごとの中身（英語）
export const SLOT_EN: Record<Kind, Record<Slot, string>> = {
  argue: { opinion: 'opinion', reason: 'reasons', example: 'example', summary: 'summary' },
  narrate: {
    opinion: 'scene (when, where, what was going on)', reason: 'what happened',
    example: 'what I did / how I felt', summary: 'what I learned / how I see it now',
  },
  explain: {
    opinion: 'big picture', reason: 'point 1', example: 'point 2', summary: 'summary / check understanding',
  },
  negotiate: {
    opinion: 'opening (acknowledge the other person / raise the issue)', reason: 'my position',
    example: 'alternative / what I suggest', summary: 'next step',
  },
}

const COMMON: Record<Kind, Record<Slot, string[]>> = {
  argue: {
    opinion: ['I think…', 'In my opinion…', 'I believe that…'],
    reason: ['The main reason is…', 'This is because…', 'On top of that…'],
    example: ['For example…', 'For instance…', 'Let me give you an example.'],
    summary: ['So, in short…', "That's why I…", 'To sum up…'],
  },
  narrate: {
    opinion: ['A few years ago, …', 'When I was…', 'It was a…day.'],
    reason: ['Then, …', 'Suddenly, …', 'The problem was…'],
    example: ['So I decided to…', 'I felt…', 'At first…, but later…'],
    summary: ['Looking back, …', 'That taught me…', 'Since then, …'],
  },
  explain: {
    opinion: ['Let me explain how…works.', 'Basically, …', 'There are two main points.'],
    reason: ['First, …', 'The first thing is…', 'The key point is…'],
    example: ['Second, …', 'Another thing is…', 'Also, keep in mind that…'],
    summary: ['So, in short…', 'Does that make sense?', 'If you remember one thing, …'],
  },
  negotiate: {
    opinion: ['I understand your concern.', 'Thank you for…', 'I wanted to talk about…'],
    reason: ['The thing is, …', 'From my side, …', "I'm afraid…"],
    example: ['How about…?', 'Instead, could we…?', 'What if we…?'],
    summary: ['Could we…by…?', "Let's…", "I'd appreciate it if…"],
  },
}

// 種類ごとの、最初の枠の言い出し
const OPENER: Partial<Record<TopicType, string[]>> = {
  compare: ['I would choose…over…', 'Both have good points, but…'],
  propose: ["I'd like to suggest…", 'How about…?'],
  lesson: ['One thing I learned the hard way was…'],
  memory: ['I still remember…'],
  recent: ['The other day, …'],
  introduce: ['Let me tell you about…'],
  happening: ["You won't believe what happened…"],
  whatif: ['If I could…, I would…'],
  report: ["I'd like to update you on…"],
  culture: ['In Japan, …'],
  persuade: ['I understand your concern, but…', 'I really think we should…'],
  decline: ['Thank you for asking, but…', "I'm afraid I can't…"],
  complain: ["I'd like to talk about a problem…", "I'm calling about…"],
}

export function hintsFor(topic: Topic, slot: Slot): string[] {
  const common = COMMON[topic.kind][slot]
  if (slot !== 'opinion') return common
  return [...(OPENER[topic.type] ?? []), ...common].slice(0, 3)
}
