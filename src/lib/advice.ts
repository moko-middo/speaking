import { callGemini, GeminiError } from './gemini'
import { SLOTS, SLOT_LABEL, TYPE_LABEL, type Slot, type Topic } from './topics'

export type Drafts = Record<Slot, string>

export type Tip = {
  expression: string // 次に試してほしい表現
  meaning_ja: string
  why_en: string // なぜ良くなるか（英語）
  why_ja: string // 同じ内容の日本語
  example_en: string // このお題での使い方
  example_ja: string
}

export type Advice = {
  revised: Drafts // 自分の答えを少しだけ直したもの
  tips: Tip[]
  improved_en: string // 前より良くなった点（1回目は空）
  improved_ja: string
}

export type Attempt = { drafts: Drafts; advice: Advice }

const S = { type: 'STRING' }
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    revised: {
      type: 'OBJECT',
      properties: { opinion: S, reason: S, example: S, summary: S },
      required: [...SLOTS],
    },
    tips: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          expression: S, meaning_ja: S, why_en: S, why_ja: S, example_en: S, example_ja: S,
        },
        required: ['expression', 'meaning_ja', 'why_en', 'why_ja', 'example_en', 'example_ja'],
      },
    },
    improved_en: S,
    improved_ja: S,
  },
  required: ['revised', 'tips', 'improved_en', 'improved_ja'],
}

function showDrafts(d: Drafts) {
  return SLOTS.map((s) => `[${s}] ${d[s].trim() || '(empty)'}`).join('\n')
}

function buildPrompt(topic: Topic, drafts: Drafts, history: Attempt[]) {
  const prev = history[history.length - 1]
  const givenTips = history.flatMap((a) => a.advice.tips.map((t) => t.expression))
  return `You are a kind English speaking coach for a Japanese adult learner.
The learner's goal: to keep talking about one topic for a long time.
The learner spoke into a phone with voice input, so the text may have recognition errors,
broken sentences, and some Japanese words where they could not find the English.

# Task (situation, in Japanese)
${topic.situation}
Type: ${TYPE_LABEL[topic.type]} / How to say it: ${topic.tone}
The answer has 4 parts: ${SLOTS.map((s) => `${s} (${SLOT_LABEL[s]})`).join(', ')}.

# The learner's answer (attempt ${history.length + 1})
${showDrafts(drafts)}
${prev ? `\n# The learner's previous attempt\n${showDrafts(prev.drafts)}\n` : ''}
# What to return (JSON)
1. "revised": for each part, the learner's OWN answer, only lightly corrected.
   - Keep the learner's words, ideas, order, and level as much as possible.
   - Fix grammar mistakes and clearly unnatural phrases. Turn Japanese parts into simple, natural English.
   - Do NOT write a perfect model answer. Do NOT add new ideas or fancy words.
   - If a part is empty, return "".
2. "tips": 2 or 3 short, reusable English expressions that would make THIS answer a little better next time
   ("if you want to make it just a bit better..."). Prefer useful chunks for talking longer.
   ${givenTips.length ? `Do not repeat these already given: ${givenTips.join(' / ')}` : ''}
   - "meaning_ja": the meaning in Japanese.
   - "why_en": why it helps, in 1-2 easy English sentences (about CEFR B1).
   - "why_ja": a natural Japanese translation of why_en.
   - "example_en": one sentence using it for this task, based on the learner's idea. "example_ja": its Japanese translation.
3. "improved_en" / "improved_ja": ${prev
    ? 'compare with the previous attempt and say concretely what got better, in 1-3 easy English sentences, and its Japanese translation. Be warm and specific.'
    : 'return "" for both (this is the first attempt).'}
Write Japanese in natural, plain Japanese.`
}

export async function getAdvice(topic: Topic, drafts: Drafts, history: Attempt[]): Promise<Advice> {
  const text = await callGemini(buildPrompt(topic, drafts, history), SCHEMA)
  try {
    const a = JSON.parse(text) as Advice
    a.tips = (a.tips ?? []).slice(0, 3)
    return a
  } catch {
    throw new GeminiError('Geminiの返事を読み取れませんでした。もう一度送ってください。')
  }
}
