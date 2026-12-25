import { callGemini, GeminiError } from './gemini'
import type { RankUp } from './records'
import { KIND_LABEL, SLOTS, SLOT_EN, TYPE_LABEL, type Kind, type Slot, type Topic } from './topics'

export type Drafts = Record<Slot, string>

// better：もう少し良くするなら / paraphrase：くり返しの言い換え / extend：話を広げる表現
export type TipKind = 'better' | 'paraphrase' | 'extend'
export const TIP_KINDS: TipKind[] = ['better', 'paraphrase', 'extend']
export const TIP_LABEL: Record<TipKind, string> = {
  better: '🌱 もう少しだけ良くするなら',
  paraphrase: '🔁 くり返しの言い換え',
  extend: '➕ 話を広げる表現',
}

export type Tip = {
  kind?: TipKind // 古い記録にはない（better 扱い）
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
  used: string[] // 育て中のカードのうち、自分から使えたもの（カードのID）
  incomplete?: boolean // 返事が途中で止まった
}

/** silent：声に出せず、頭の中で話した部分（その部分はお手本をもらう） */
export type Attempt = { drafts: Drafts; advice: Advice; rankUps?: RankUp[]; silent?: Slot[] }

// 判定してもらうカード（Geminiには短い番号 k1, k2… で見せる）
export type CardRef = { id: string; expression: string }

function showDrafts(d: Drafts, silent: Slot[] = []) {
  return SLOTS.map((s) => `[${s}] ${silent.includes(s) ? '(SILENT: answered in their head, no text)' : d[s].trim() || '(empty)'}`).join('\n')
}

// 型ごとの、話し方の型と、直すときに見るところ
const KIND_GUIDE: Record<Kind, string> = {
  argue: `ARGUE: support a clear opinion with reasons and an example. Good answers are logical and easy to follow.`,
  narrate: `NARRATE: tell a story in time order. Good answers are easy to follow in order, and the listener can
picture the scene (who, where, what they saw and felt).`,
  explain: `EXPLAIN: help a listener who knows nothing about it understand. Good answers give the big picture first,
then clear points in a good order, with no unexplained jargon.`,
  negotiate: `NEGOTIATE: move the other person (persuade, decline, complain, ask) while keeping a good relationship.
Good answers show respect for the other side, are clear about what the speaker wants, and offer a way forward.`,
}

// 何回目の送信か（0から数える）で、アドバイスの観点を1つに決める
// 1回目：くり返しの言い換え → 2回目：もう少し良くする → 3回目：話を広げる → 4回目からまた1回目の観点
const TIP_ORDER: TipKind[] = ['paraphrase', 'better', 'extend']
export const tipKindFor = (attemptIndex: number): TipKind => TIP_ORDER[attemptIndex % TIP_ORDER.length]

const TIP_GUIDE: Record<TipKind, string> = {
  better: `Each tip: one expression that would make THIS answer a little better (more natural, clearer, or more fitting
   for the situation). Each tip should help a different part or a different point.`,
  paraphrase: `Find words or phrases the learner REPEATED in this answer (e.g. "accept" used 3 times). One tip per
   repeated word. Give 2-3 simple alternatives so they can avoid repeating it. Put them in "expression" like
   "accept → allow / approve / say yes to". In why_en, say what was repeated and how many times.
   If there are not enough repeated words, use vague words they used (good, very, thing, etc.) in the same way.`,
  extend: `Each tip: one expression that helps the learner KEEP TALKING longer about this topic (adding another
   point, giving another example, looking at the other side, talking about the future, etc.).
   Each tip should be a different way to keep talking.`,
}

const TIP_FIELDS = ['expression', 'meaning_ja', 'why_en', 'why_ja', 'example_en', 'example_ja'] as const

function buildPrompt(topic: Topic, drafts: Drafts, history: Attempt[], cards: CardRef[], silent: Slot[] = []) {
  const prev = history[history.length - 1]
  const givenTips = history.flatMap((a) => a.advice.tips.map((t) => t.expression))
  const kind = tipKindFor(history.length)
  const tipBlock = (kind: TipKind) => `@@TIP ${kind}
expression: ...
meaning_ja: ...
why_en: ...
why_ja: ...
example_en: ...
example_ja: ...`
  return `You are a kind English speaking coach for a Japanese adult learner.
The learner's goal: to keep talking about one topic for a long time.
The learner spoke into a phone with voice input, so the text may have recognition errors,
broken sentences, and some Japanese words where they could not find the English.

# Task (situation, in Japanese)
${topic.situation}
${topic.type === 'custom' ? 'The learner chose this topic themselves.\n' : ''}Style: ${KIND_LABEL[topic.kind]} / ${TYPE_LABEL[topic.type]}${topic.tone ? ` / How to say it: ${topic.tone}` : ''}
${KIND_GUIDE[topic.kind]}
The answer has 4 parts: ${SLOTS.map((s) => `${s} = ${SLOT_EN[topic.kind][s]}`).join(', ')}.

# The learner's answer (attempt ${history.length + 1})
${showDrafts(drafts, silent)}
${prev ? `\n# The learner's previous attempt\n${showDrafts(prev.drafts, prev.silent)}\n` : ''}
${cards.length ? `\n# Expressions the learner is practicing (from earlier lessons)\n${cards.map((c, i) => `k${i + 1}: ${c.expression}`).join('\n')}\n` : ''}
# What to write
${cards.length ? `0. USED: which practicing expressions did the learner use naturally in THEIR OWN answer above?
   A small change of form is OK (tense, plural, etc.). For "A → B / C" items, using B or C counts.
   Do not count it if the meaning or use is wrong. Write the numbers like "k1, k3", or "none".
` : ''}A. ${prev
    ? 'IMPROVED: compare with the previous attempt. Say concretely what got better, in 1-3 easy English sentences, then a natural Japanese translation. Be warm and specific.'
    : '(skip the IMPROVED blocks: this is the first attempt)'}
B. REVISED: for each part, the learner's OWN answer, only lightly corrected.
   - Keep the learner's words, ideas, order, and level as much as possible.
   - Fix grammar mistakes and clearly unnatural phrases. Turn Japanese parts into simple, natural English.
   - Small changes that make it work better in the ${topic.kind.toUpperCase()} style above are OK.
   - Do NOT write a perfect model answer. Do NOT add new ideas or fancy words.
   - Skip a part if the learner left it empty.${silent.length ? `
   - Parts marked SILENT (${silent.join(', ')}): the learner could not speak aloud and answered in their head.
     For these parts ONLY, write a MODEL answer instead: 2-4 easy, natural spoken sentences at the learner's level,
     in the ${topic.kind.toUpperCase()} style, fitting the situation and the learner's other parts. Talk at some length.` : ''}
C. TIPS: give 2 or 3 tips, ALL of the kind "${kind}". Each tip must be only ONE small step above the learner's
   current level: short, common, easy to say out loud. No rare or formal words.
   ${TIP_GUIDE[kind]}
   ${givenTips.length ? `Do not repeat these already given: ${givenTips.join(' / ')}` : ''}
   ${silent.length === SLOTS.length ? 'All parts are SILENT: base the tips on your model answer instead.\n   ' : ''}For each tip: meaning_ja = meaning in Japanese. why_en = why it helps, 1-2 easy English sentences (CEFR B1).
   why_ja = natural Japanese translation of why_en. example_en = one sentence using it for this task,
   based on the learner's idea. example_ja = its Japanese translation.

# Output format (plain text, NOT JSON, no markdown). Use exactly these markers, each on its own line:
${cards.length ? '@@USED\n...\n' : ''}${prev ? '@@IMPROVED_EN\n...\n@@IMPROVED_JA\n...\n' : ''}@@REVISED opinion
...
@@REVISED reason
...
@@REVISED example
...
@@REVISED summary
...
${tipBlock(kind)}
${tipBlock(kind)}
(a third @@TIP ${kind} block if useful)
@@END

Write Japanese in natural, plain Japanese.`
}

// 途中まで届いた文章からでも、読めるところまで取り出す
export function parseAdvice(text: string, cards: CardRef[] = []): Advice {
  const advice: Advice = {
    revised: { opinion: '', reason: '', example: '', summary: '' },
    tips: [],
    improved_en: '',
    improved_ja: '',
    used: [],
  }
  const blocks = text.split(/^@@/m).slice(1)
  for (const block of blocks) {
    const nl = block.indexOf('\n')
    const header = (nl < 0 ? block : block.slice(0, nl)).trim()
    const content = nl < 0 ? '' : block.slice(nl + 1).trim()
    const [name, arg] = header.split(/\s+/)
    if (name === 'USED') {
      advice.used = [...content.matchAll(/k(\d+)/g)]
        .map((m) => cards[Number(m[1]) - 1]?.id)
        .filter((id): id is string => !!id)
    } else if (name === 'IMPROVED_EN') advice.improved_en = content
    else if (name === 'IMPROVED_JA') advice.improved_ja = content
    else if (name === 'REVISED' && (SLOTS as readonly string[]).includes(arg)) {
      advice.revised[arg as Slot] = content
    } else if (name === 'TIP') {
      const tip: Tip = {
        kind: (TIP_KINDS as string[]).includes(arg) ? (arg as TipKind) : 'better',
        expression: '', meaning_ja: '', why_en: '', why_ja: '', example_en: '', example_ja: '',
      }
      for (const line of content.split('\n')) {
        const m = line.match(/^\s*([a-z_]+)\s*:\s*(.*)$/)
        if (m && (TIP_FIELDS as readonly string[]).includes(m[1])) {
          tip[m[1] as (typeof TIP_FIELDS)[number]] = m[2].trim()
        }
      }
      advice.tips.push(tip)
    }
  }
  return advice
}

export async function getAdvice(
  topic: Topic,
  drafts: Drafts,
  history: Attempt[],
  cards: CardRef[],
  onText: (soFar: string) => void,
  silent: Slot[] = [],
): Promise<Advice> {
  const text = await callGemini(buildPrompt(topic, drafts, history, cards, silent), {
    onText,
    complete: (t) => /^@@END/m.test(t),
  })
  const advice = parseAdvice(text, cards)
  if (!/^@@END/m.test(text)) advice.incomplete = true
  if (!SLOTS.some((s) => advice.revised[s]) && advice.tips.length === 0) {
    throw new GeminiError('Geminiの返事を読み取れませんでした。もう一度送ってください。')
  }
  const kind = tipKindFor(history.length)
  advice.tips = advice.tips.filter((t) => t.expression).slice(0, 3).map((t) => ({ ...t, kind }))
  return advice
}
