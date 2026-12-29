/**
 * かせいだ記録。お財布アプリ（moko-middo/wallet）が speaking-data の sync.json から読んで合計する。
 *
 * 形（ほかのアプリと共通）：
 *   { id, at, label, amount, detail: [{ label, amount }] }
 *   - id は記録から決まる（同じものを2回入れない）。speech:<スピーチのID> / rank:<カードのID>:<ランク>
 *   - amount は detail の合計（円）
 *   - spoke は声で話した日（お財布アプリが「週に3日話した」ボーナスを数えるのに使う）
 *
 * 記録はスピーチ集とカードのランクから作り直せるので、ensureEarnings() で足りない分を足す。
 * これまでに完成したスピーチや、育ったカードの分も、さかのぼって入る。
 * 金額が今の PRICE とちがう記録は、日時はそのままで、金額だけ計算し直す。
 */
import { RANKS } from './ranks'
import { loadCards, loadSpeeches } from './records'
import { load, save } from './storage'

export const EARNINGS = 'speaking.earnings'

// 2026-12-30 に上げた（話す練習がいちばんかせげるように。聞き取りドリルは下げた）。
// 金額を変えると、これまでの記録も ensureEarnings() で新しい金額に計算し直される
export const PRICE = {
  complete: 500, // 1題を完成させる
  silent: 150, // 4つの枠とも声に出せずに完成させる（お手本をもらう）
  retry: 50, // 話し直し1回ごと
  retryMax: 3, // 話し直しは1題につき3回まで
  review: 200, // 復習のお題を完成させる
  rankUp: [0, 15, 25, 50], // 🍑 / 🌼 / 🪻 になったとき
}

export type Line = { label: string; amount: number }
export type Earning = { id: string; at: string; label: string; amount: number; detail: Line[]; spoke?: string[] }

export const loadEarnings = () => load<Earning[]>(EARNINGS, [])
export const totalEarned = () => loadEarnings().reduce((s, e) => s + e.amount, 0)

const entry = (id: string, at: string, label: string, detail: Line[]): Earning => ({
  id, at, label, detail, amount: detail.reduce((s, l) => s + l.amount, 0),
})

/** 足りないかせぎの記録を足し、金額が変わった記録を直す。足したり直したりした分を返す */
export function ensureEarnings(): Earning[] {
  const list = loadEarnings()
  const byId = new Map(list.map((e) => [e.id, e]))
  const added: Earning[] = []
  const add = (e: Earning) => {
    const old = byId.get(e.id)
    if (!old) {
      byId.set(e.id, e)
      added.push(e)
    } else if (JSON.stringify(old.detail) !== JSON.stringify(e.detail) || (e.spoke && !old.spoke)) {
      const fixed = { ...e, at: old.at, ...(old.spoke ? { spoke: old.spoke } : {}) } // いつかせいだか・話した日は、そのまま
      byId.set(e.id, fixed)
      added.push(fixed)
    }
  }

  // スピーチ：完成・話し直し・復習
  const speeches = [...loadSpeeches()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const seenTopics = new Set<string>()
  for (const s of speeches) {
    const detail: Line[] = [{ label: '完成', amount: s.silent ? PRICE.silent : PRICE.complete }]
    const retries = Math.min(Math.max(s.attempts - 1, 0), PRICE.retryMax)
    if (retries) detail.push({ label: `話し直し ${retries}回`, amount: retries * PRICE.retry })
    if (seenTopics.has(s.topicId)) detail.push({ label: '復習', amount: PRICE.review })
    seenTopics.add(s.topicId)
    const e = entry(`speech:${s.id}`, s.createdAt, s.silent ? '🤫 スピーチを完成（声に出さずに）' : '🎤 スピーチを完成', detail)
    add(s.silent ? e : { ...e, spoke: [localDate(s.createdAt)] })
  }

  // カードが育った
  const now = new Date().toISOString()
  for (const c of loadCards()) {
    for (let to = 1; to <= c.rank; to++) {
      const r = RANKS[to]
      add(entry(`rank:${c.id}:${to}`, now, `${r.icon} カードが育った`, [
        { label: `${c.expression}（${r.name}）`, amount: PRICE.rankUp[to] },
      ]))
    }
  }

  if (added.length) save(EARNINGS, [...byId.values()].sort((a, b) => a.at.localeCompare(b.at)))
  return added
}

export const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

// ── 1日ごとにまとめる（表示だけ。記録は1件ずつ持つ） ──

export type DaySummary = { date: string; title: string; amount: number; lines: Line[] }

const localDate = (iso: string) => new Date(iso).toLocaleDateString('sv-SE') // 2026-12-08

/** かせいだ記録を日ごとにまとめる（新しい日から） */
export function byDay(list: Earning[]): DaySummary[] {
  const days = new Map<string, Earning[]>()
  for (const e of list) {
    const d = localDate(e.at)
    days.set(d, [...(days.get(d) ?? []), e])
  }
  return [...days.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, es]) => {
      const speeches = es.filter((e) => e.id.startsWith('speech:'))
      const ranks = es.filter((e) => e.id.startsWith('rank:'))
      const sum = (pred: (l: Line) => boolean) =>
        speeches.flatMap((e) => e.detail).filter(pred).reduce((t, l) => t + l.amount, 0)
      const retryCount = speeches
        .flatMap((e) => e.detail)
        .reduce((t, l) => t + (l.label.startsWith('話し直し') ? Number(l.label.match(/\d+/)?.[0] ?? 0) : 0), 0)
      const reviewCount = speeches.filter((e) => e.detail.some((l) => l.label === '復習')).length
      const lines: Line[] = []
      if (speeches.length) lines.push({ label: `完成 ${speeches.length}題`, amount: sum((l) => l.label === '完成') })
      if (retryCount) lines.push({ label: `話し直し ${retryCount}回`, amount: sum((l) => l.label.startsWith('話し直し')) })
      if (reviewCount) lines.push({ label: `復習 ${reviewCount}題`, amount: sum((l) => l.label === '復習') })
      if (ranks.length)
        lines.push({ label: `カードが育った ${ranks.length}枚`, amount: ranks.reduce((t, e) => t + e.amount, 0) })
      const title = [speeches.length && `スピーチ ${speeches.length}題`, ranks.length && `カード ${ranks.length}枚`]
        .filter(Boolean)
        .join('・')
      return { date, title: `🎤 ${title}`, amount: es.reduce((t, e) => t + e.amount, 0), lines }
    })
}
