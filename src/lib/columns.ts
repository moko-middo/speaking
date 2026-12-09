import raw from '../data/columns.json'
import type { Kind, Topic } from './topics'

// 待っている間に読むコラム（お題ごとに1本。自分で決めたお題には、型のコツ）
export type Column = { text: string; angle: string }
const DATA = raw as { topics: Record<string, Column>; kinds: Record<Kind, Column[]> }

// 何回目の送信か（0から）で出すものを変える：1回目はお題のコラム、そのあとは型のコツと交互に
export function columnFor(topic: Topic, attemptIndex: number): Column {
  const list = [DATA.topics[topic.id], ...DATA.kinds[topic.kind]].filter(Boolean)
  return list[attemptIndex % list.length]
}
