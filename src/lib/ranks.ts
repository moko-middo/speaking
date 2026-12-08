// 表現カードのランク。保育園のクラスの順に育っていく。
export const RANKS = [
  { icon: '🍒', name: 'さくらんぼ', note: 'もらった' },
  { icon: '🍑', name: 'もも', note: '' },
  { icon: '🌼', name: 'たんぽぽ', note: '' },
  { icon: '🪻', name: 'すみれ', note: '' },
  { icon: '🌷', name: 'ゆり', note: '' },
  { icon: '🌹', name: 'バラ', note: '自分のものになった' },
] as const

export const MAX_RANK = RANKS.length - 1
