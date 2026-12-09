// 口ぐせ分析と禁止ワード
// ① 自分で話した文（直す前）から、子どもっぽく聞こえる口ぐせを Gemini に5つ見つけてもらう
// ② その中から禁止ワードを最大3つ選ぶ。練習中に入力すると、その場で注意が出る
// ③ 5題ごとに再分析をすすめ、前回の分析とくらべて減ったかを見せる
import { callGemini, GeminiError } from './gemini'
import { loadSpeeches, type Speech } from './records'
import { load, save } from './storage'
import { scheduleSync } from './sync'
import { SLOTS } from './topics'

export type Habit = {
  target: string // 口ぐせ（数えるときに探す言葉）
  why_ja: string // なぜ子どもっぽく聞こえるか
  now: string // 自分の文
  step1: string // 1段上
  step2: string // 2段上
  alternatives: string[] // 代わりに使える言い方
  count: number // 分析したスピーチの中で使った回数
}

export type Analysis = {
  id: string
  createdAt: string
  speechCount: number // 分析したスピーチの数
  habits: Habit[]
}

export type Banned = { id: string; word: string; createdAt: string }

export const ANALYSES = 'speaking.analyses'
export const BANNED = 'speaking.banned'
export const MAX_BANNED = 3
export const REANALYZE_EVERY = 5 // 何題ごとに再分析をすすめるか
const WINDOW = 10 // 分析に使う、新しいほうからのスピーチの数
export const MIN_SPEECHES = 3 // 分析できる最低のスピーチ数

export const loadAnalyses = () => load<Analysis[]>(ANALYSES, [])
export const loadBanned = () => load<Banned[]>(BANNED, [])
export const latestAnalysis = (): Analysis | undefined => loadAnalyses().slice(-1)[0]

// 前回の分析のあとに完成したスピーチの数
export function speechesSinceAnalysis(): number {
  const last = latestAnalysis()
  const all = loadSpeeches()
  return last ? all.filter((s) => s.createdAt > last.createdAt).length : all.length
}

export const dueForAnalysis = () => {
  const n = loadSpeeches().length
  if (n < MIN_SPEECHES) return false
  return !latestAnalysis() || speechesSinceAnalysis() >= REANALYZE_EVERY
}

// ---- 数える ----
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pattern = (word: string) => new RegExp(`(?<![A-Za-z'])${escape(word.trim()).replace(/\s+/g, '\\s+')}(?![A-Za-z'])`, 'gi')

export const countIn = (text: string, word: string) => (word.trim() ? text.match(pattern(word))?.length ?? 0 : 0)

const ownText = (s: Speech) => SLOTS.map((k) => s.original?.[k] ?? '').join('\n')

/** 入力の中の禁止ワード（見つかったものだけ） */
export function bannedIn(text: string, banned: Banned[]): string[] {
  return banned.filter((b) => countIn(text, b.word) > 0).map((b) => b.word)
}

/** 前の分析の口ぐせが、新しいスピーチでは1題あたり何回になったか */
export function perSpeech(count: number, speeches: number) {
  return speeches ? Math.round((count / speeches) * 10) / 10 : 0
}

// ---- 禁止ワード ----
export function setBanned(words: string[]) {
  const now = new Date().toISOString()
  const old = loadBanned()
  const next = words.slice(0, MAX_BANNED).map((w) => old.find((b) => b.word === w) ?? { id: w.toLowerCase(), word: w, createdAt: now })
  save(BANNED, next)
  scheduleSync()
}

// ---- 分析 ----
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    habits: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          target: { type: 'STRING' },
          why_ja: { type: 'STRING' },
          now: { type: 'STRING' },
          step1: { type: 'STRING' },
          step2: { type: 'STRING' },
          alternatives: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['target', 'why_ja', 'now', 'step1', 'step2', 'alternatives'],
      },
    },
  },
  required: ['habits'],
}

function buildPrompt(texts: string[], previous: string[]) {
  return `You are a kind English speaking coach for a Japanese adult learner (about CEFR A2-B1).
Below are things the learner SAID (voice input, not corrected). They may contain recognition errors and Japanese words.
The learner says their English sounds "childish, like a baby". Find what makes it sound that way.

# The learner's speeches
${texts.map((t, i) => `--- speech ${i + 1} ---\n${t}`).join('\n')}

# Task
Find the 5 habits that most make this English sound childish or too basic. Good candidates:
- simple words used again and again (very, good, many, so, thing, nice, big, like ...)
- the same sentence starter again and again (I think, And, So, Then ...)
- simple phrases where an adult would use a more precise one (very good, a lot of, want to ...)
Do NOT pick grammar mistakes or Japanese words. Pick habits that really appear many times in the texts above.
${previous.length ? `These were found last time: ${previous.join(', ')}. Include them again only if they are still frequent.` : ''}

For each habit:
- target: the exact word or short phrase (1-3 words) as it appears in the texts, so it can be searched.
- why_ja: in natural, plain Japanese, 1-2 sentences: why it sounds childish or basic.
- now: ONE real sentence from the texts that contains the target. Fix only obvious grammar errors, keep the target.
- step1: the same sentence, ONE step more mature (B1+). Small change, natural, easy to say.
- step2: the same sentence, TWO steps more mature (B2). Still natural spoken English, not formal writing.
- alternatives: 2-4 words or phrases the learner can use instead of the target.`
}

export async function analyzeHabits(): Promise<Analysis> {
  const speeches = [...loadSpeeches()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-WINDOW)
  if (speeches.length < MIN_SPEECHES) throw new GeminiError(`分析には、完成したスピーチが${MIN_SPEECHES}本以上いります。`)
  const texts = speeches.map(ownText)
  const all = texts.join('\n')
  const prev = latestAnalysis()
  const raw = await callGemini(buildPrompt(texts, prev?.habits.map((h) => h.target) ?? []), { schema: SCHEMA })
  let habits: Habit[]
  try {
    const data = JSON.parse(raw) as { habits: Omit<Habit, 'count'>[] }
    habits = data.habits
      .filter((h) => h.target?.trim())
      .slice(0, 5)
      .map((h) => ({ ...h, target: h.target.trim(), alternatives: h.alternatives ?? [], count: countIn(all, h.target) }))
  } catch {
    throw new GeminiError('Geminiの返事を読み取れませんでした。もう一度ためしてください。')
  }
  if (habits.length === 0) throw new GeminiError('口ぐせが見つかりませんでした。もう一度ためしてください。')
  const analysis: Analysis = {
    id: Date.now().toString(36),
    createdAt: new Date().toISOString(),
    speechCount: speeches.length,
    habits: habits.sort((a, b) => b.count - a.count),
  }
  save(ANALYSES, [...loadAnalyses(), analysis])
  scheduleSync()
  return analysis
}

/** 前回の分析の口ぐせが、そのあとのスピーチでどれだけ減ったか */
export type Change = { target: string; before: number; after: number }
export function changesSince(prev: Analysis, latest: Analysis): Change[] {
  const speeches = loadSpeeches().filter((s) => s.createdAt > prev.createdAt && s.createdAt <= latest.createdAt)
  if (speeches.length === 0) return []
  const text = speeches.map(ownText).join('\n')
  return prev.habits.map((h) => ({
    target: h.target,
    before: perSpeech(h.count, prev.speechCount),
    after: perSpeech(countIn(text, h.target), speeches.length),
  }))
}
