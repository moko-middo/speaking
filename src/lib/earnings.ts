/**
 * かせいだ記録。お財布アプリ（moko-middo/wallet）が speaking-data の sync.json から読んで合計する。
 *
 * 形（ほかのアプリと共通）：
 *   { id, at, label, amount, detail: [{ label, amount }] }
 *   - id は記録から決まる（同じものを2回入れない）。speech:<スピーチのID> / rank:<カードのID>:<ランク>
 *   - amount は detail の合計（円）
 *
 * 記録はスピーチ集とカードのランクから作り直せるので、ensureEarnings() で足りない分を足す。
 * これまでに完成したスピーチや、育ったカードの分も、さかのぼって入る。
 */
import { RANKS } from './ranks'
import { loadCards, loadSpeeches } from './records'
import { load, save } from './storage'

export const EARNINGS = 'speaking.earnings'

export const PRICE = {
  complete: 200, // 1題を完成させる
  retry: 30, // 話し直し1回ごと
  retryMax: 3, // 話し直しは1題につき3回まで
  review: 100, // 復習のお題を完成させる
  rankUp: [0, 30, 50, 100], // 🍑 / 🌼 / 🪻 になったとき
}

export type Line = { label: string; amount: number }
export type Earning = { id: string; at: string; label: string; amount: number; detail: Line[] }

export const loadEarnings = () => load<Earning[]>(EARNINGS, [])
export const totalEarned = () => loadEarnings().reduce((s, e) => s + e.amount, 0)

const entry = (id: string, at: string, label: string, detail: Line[]): Earning => ({
  id, at, label, detail, amount: detail.reduce((s, l) => s + l.amount, 0),
})

/** 足りないかせぎの記録を足し、新しく足した分を返す */
export function ensureEarnings(): Earning[] {
  const list = loadEarnings()
  const have = new Set(list.map((e) => e.id))
  const added: Earning[] = []
  const add = (e: Earning) => {
    if (have.has(e.id)) return
    have.add(e.id)
    added.push(e)
  }

  // スピーチ：完成・話し直し・復習
  const speeches = [...loadSpeeches()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const seenTopics = new Set<string>()
  for (const s of speeches) {
    const detail: Line[] = [{ label: '完成', amount: PRICE.complete }]
    const retries = Math.min(Math.max(s.attempts - 1, 0), PRICE.retryMax)
    if (retries) detail.push({ label: `話し直し ${retries}回`, amount: retries * PRICE.retry })
    if (seenTopics.has(s.topicId)) detail.push({ label: '復習', amount: PRICE.review })
    seenTopics.add(s.topicId)
    add(entry(`speech:${s.id}`, s.createdAt, '🎤 スピーチを完成', detail))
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

  if (added.length) save(EARNINGS, [...list, ...added].sort((a, b) => a.at.localeCompare(b.at)))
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
