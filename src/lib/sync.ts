/**
 * GitHub の非公開リポジトリ（moko-middo/speaking-data）の sync.json に記録を保存し、複数の端末で同じ記録を使う。
 * 英作文ドリル（eisakubun）の src/lib/sync.ts と同じ仕組み。
 *
 * - トークンはこの端末の localStorage（speaking.sync）にだけ置く。同期のファイルには入れない
 * - 合わせ方は「前回の同期のときの内容」を基準にした 3 方向マージ
 *   - スピーチ集：両方で増えたものは両方残し、どちらかで消したものは消す
 *   - 表現カード：上と同じ。両方にあるカードは、ランクの高いほう・使えたお題は両方を合わせる
 *   - かせいだ記録：スピーチ集と同じ（IDが記録から決まるので、同じものが2つになることはない）
 *   - 自分で決めたお題・口ぐせ分析・禁止ワード：スピーチ集と同じ
 * - お題の履歴（いつ完成したか）はスピーチ集から分かるので、別には持たない
 * - 練習の途中の内容と Gemini のキーは端末ごと（同期しない）
 */

export const SYNC_REPO = { owner: 'moko-middo', repo: 'speaking-data', path: 'sync.json' }
const CONFIG_KEY = 'speaking.sync'
const BASE_KEY = 'speaking.sync.base'
const SPEECHES = 'speaking.speeches'
const CARDS = 'speaking.cards'
const EARNINGS = 'speaking.earnings' // かせいだ記録（お財布アプリが読む）
const MY_TOPICS = 'speaking.myTopics' // 自分で決めたお題
const ANALYSES = 'speaking.analyses' // 口ぐせ分析
const BANNED = 'speaking.banned' // 禁止ワード
const KEYS = [SPEECHES, CARDS, EARNINGS, MY_TOPICS, ANALYSES, BANNED]

type Item = Record<string, unknown>
type Data = Record<string, unknown>

export interface SyncConfig {
  token: string
  lastSyncedAt?: string
  error?: string
}

export function loadConfig(): SyncConfig | null {
  try {
    return JSON.parse(localStorage.getItem(CONFIG_KEY) ?? 'null')
  } catch {
    return null
  }
}

export function saveConfig(config: SyncConfig | null) {
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
  else {
    localStorage.removeItem(CONFIG_KEY)
    localStorage.removeItem(BASE_KEY)
  }
}

// ── 合わせ方 ──────────────────────────────────

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const arr = (v: unknown) => (Array.isArray(v) ? (v as Item[]) : [])

// 両方にあるカードを 1 枚にまとめる：ランクの高いほう、使えたお題は両方
function combineCard(a: Item, b: Item): Item {
  const rank = Math.max(Number(a.rank ?? 0), Number(b.rank ?? 0))
  const usedIn = [...new Set([...arr(a.usedIn), ...arr(b.usedIn)].map(String))]
  return { ...a, rank, usedIn }
}

function mergeList(local: unknown, remote: unknown, base: unknown, combine?: (a: Item, b: Item) => Item) {
  const id = (x: Item) => String(x.id)
  const l = arr(local)
  const r = arr(remote)
  const baseIds = new Set(arr(base).map(id))
  const localIds = new Set(l.map(id))
  const remoteIds = new Set(r.map(id))
  const out = new Map<string, Item>()
  for (const x of [...r, ...l]) {
    const k = id(x)
    // 前回の同期のときにあって、どちらかで消えたものは消したとみなす
    if (baseIds.has(k) && (!localIds.has(k) || !remoteIds.has(k))) continue
    const prev = out.get(k)
    out.set(k, prev && combine ? combine(x, prev) : x)
  }
  const time = (x: Item) => String(x.createdAt ?? x.at)
  return [...out.values()].sort((a, b) => time(a).localeCompare(time(b)))
}

export function merge(local: Data, remote: Data, base: Data): Data {
  return {
    [SPEECHES]: mergeList(local[SPEECHES], remote[SPEECHES], base[SPEECHES]),
    [CARDS]: mergeList(local[CARDS], remote[CARDS], base[CARDS], combineCard),
    [EARNINGS]: mergeList(local[EARNINGS], remote[EARNINGS], base[EARNINGS]),
    [MY_TOPICS]: mergeList(local[MY_TOPICS], remote[MY_TOPICS], base[MY_TOPICS]),
    [ANALYSES]: mergeList(local[ANALYSES], remote[ANALYSES], base[ANALYSES]),
    [BANNED]: mergeList(local[BANNED], remote[BANNED], base[BANNED]),
  }
}

// ── GitHub とのやりとり ──────────────────────────

const url = () => `https://api.github.com/repos/${SYNC_REPO.owner}/${SYNC_REPO.repo}/contents/${SYNC_REPO.path}`
const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
})

const toBase64 = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(bin)
}
const fromBase64 = (b64: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

class SyncError extends Error {}

function explain(status: number) {
  if (status === 401) return 'トークンが正しくないか、期限が切れています'
  if (status === 403) return 'トークンに書き込みの権限がありません（Contents: Read and write にしてください）'
  if (status === 404) return `リポジトリ ${SYNC_REPO.repo} が見つかりません（トークンで選んだリポジトリを確認してください）`
  return `GitHub との通信に失敗しました（${status}）`
}

async function fetchRemote(token: string): Promise<{ data: Data; sha?: string }> {
  const res = await fetch(url(), { headers: headers(token), cache: 'no-store' })
  if (res.status === 404) {
    // ファイルがまだない（はじめての同期）か、リポジトリが見えないかを区別する
    const repo = await fetch(`https://api.github.com/repos/${SYNC_REPO.owner}/${SYNC_REPO.repo}`, { headers: headers(token) })
    if (!repo.ok) throw new SyncError(explain(repo.status))
    return { data: {} }
  }
  if (!res.ok) throw new SyncError(explain(res.status))
  const body = await res.json()
  return { data: JSON.parse(fromBase64(body.content)).data ?? {}, sha: body.sha }
}

async function pushRemote(token: string, data: Data, sha?: string) {
  const content = toBase64(JSON.stringify({ app: 'speaking', version: 1, savedAt: new Date().toISOString(), data }, null, 1))
  const res = await fetch(url(), {
    method: 'PUT',
    headers: headers(token),
    body: JSON.stringify({ message: `sync ${new Date().toISOString()}`, content, ...(sha ? { sha } : {}) }),
  })
  if (res.status === 409 || res.status === 422) return false // ほかの端末が先に書いた
  if (!res.ok) throw new SyncError(explain(res.status))
  return true
}

const readLocal = (): Data => {
  const d: Data = {}
  for (const key of KEYS) {
    const v = localStorage.getItem(key)
    d[key] = v === null ? [] : JSON.parse(v)
  }
  return d
}

/** 同期で手元の記録が書きかわったときのイベント（画面を読み直す） */
export const STORAGE_SYNCED = 'speaking-storage-synced'
/** 同期の状態（最後に同期した時刻・エラー）が変わったときのイベント */
export const SYNC_CHANGED = 'speaking-sync-changed'

let running: Promise<void> | null = null

/**
 * GitHub と同期する。GitHub の内容を読み、手元と合わせて、変わったところを両方に書く。
 * 同時に呼ばれたら 1 回にまとめる。結果は設定（lastSyncedAt / error）に残す
 */
export function syncNow(): Promise<void> {
  running ??= (async () => {
    const config = loadConfig()
    if (!config) return
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await fetchRemote(config.token)
        const local = readLocal()
        const base: Data = JSON.parse(localStorage.getItem(BASE_KEY) ?? '{}')
        const merged = merge(local, remote.data, base)
        if (!same(merged, local)) {
          for (const [k, v] of Object.entries(merged)) localStorage.setItem(k, JSON.stringify(v))
          window.dispatchEvent(new Event(STORAGE_SYNCED))
        }
        if (!same(merged, remote.data) && !(await pushRemote(config.token, merged, remote.sha))) continue
        localStorage.setItem(BASE_KEY, JSON.stringify(merged))
        saveConfig({ token: config.token, lastSyncedAt: new Date().toISOString() })
        return
      }
      throw new SyncError('ほかの端末と同時に保存したため、同期できませんでした。もう一度お試しください')
    } catch (e) {
      const message = e instanceof SyncError ? e.message : '通信できませんでした（電波のよいところで自動でやり直します）'
      saveConfig({ ...config, error: message })
    } finally {
      window.dispatchEvent(new Event(SYNC_CHANGED))
    }
  })().finally(() => {
    running = null
  })
  return running
}

let timer: number | undefined
/** 少し待ってから同期する（続けて保存したときは 1 回にまとめる） */
export function scheduleSync(ms = 5_000) {
  if (!loadConfig()) return
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), ms)
}
