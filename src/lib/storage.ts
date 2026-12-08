// ブラウザの中に保存する小さな道具
export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

export function save<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value))
}
