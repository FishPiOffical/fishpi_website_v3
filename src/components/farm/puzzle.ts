import type { Crop } from '@/api/v3-farm'
import { starterIds, type SeedCounts } from '@/api/v3-farm-mix'
import { changes, measure, type Puzzle, type PuzzleGoal, type PuzzleSeed } from '@/api/v3-farm-puzzles'

export const objectives = {
  cost: { name: '省种钱', metric: '种子钱', unit: '币', icon: 'coin', guest: 'scallion-lettuce',
    ask: '茶摊刚开张，帮我省点种子钱吧。', thanks: '省下的钱正好添一只茶杯。' },
  time: { name: '少等待', metric: '收齐时间', unit: '分钟', icon: 'clock', guest: 'scallion-wheat',
    ask: '赶早送货，能让这茬菜早点收齐吗？', thanks: '赶上早市了，捎你一程！' },
  land: { name: '少占地', metric: '使用田地', unit: '格', icon: 'growth', guest: 'lettuce-tomato',
    ask: '我想再种些花，能匀出一块田吗？', thanks: '空出的地，来年就能开花了。' },
} as const
export type Tile = PuzzleSeed | null

export function draftTask(crops: Crop[], start: SeedCounts, goal: PuzzleGoal): Puzzle {
  const score = measure(crops, start)
  // 出题时先试着突破原值。保存以后，自己的实测成绩才是好友需要达到的目标。
  const target = goal === 'time'
    ? Math.max(...crops.filter(c => starterIds.some(id => id === c.id) && c.minutes < score.time).map(c => c.minutes))
    : score[goal] - 1
  return { start, goal, target, best: null, answer: null }
}

export function expandTiles(counts: SeedCounts) {
  return starterIds.flatMap(id => Array<PuzzleSeed>(counts[id] ?? 0).fill(id))
}

// 答案只有数量，先保留能不动的原格，再填补差额。避免读回时六格全部换位。
export function restoreTiles(question: Puzzle): Tile[] {
  const original = expandTiles(question.start)
  if (!question.answer) return original
  const remaining = expandTiles(question.answer)
  const retained = original.map(seed => {
    const index = remaining.indexOf(seed)
    if (index < 0) return null
    remaining.splice(index, 1)
    return seed
  })
  return retained.map(seed => seed ?? remaining.shift() ?? null)
}

export function tally(tiles: Tile[]) {
  const counts: SeedCounts = {}
  for (const seed of tiles) if (seed) counts[seed] = (counts[seed] ?? 0) + 1
  return counts
}

export function evaluate(crops: Crop[], task: Puzzle, counts: SeedCounts) {
  const original = measure(crops, task.start), current = measure(crops, counts)
  const swaps = changes(task.start, counts)
  const kinds = Math.min(3, original.kinds), value = Math.ceil(original.value * 4 / 5)
  const saved = task.answer ? measure(crops, task.answer)[task.goal] : null
  const score = current[task.goal]
  const limit = saved === null ? task.target : saved - 1
  const reason = swaps > 2 ? '最多换两格，试着换回一格。'
    : task.goal !== 'land' && current.land !== 6 ? '这道题要种满六格。'
    : current.kinds < kinds ? '还差 ' + (kinds - current.kinds) + ' 种作物。'
    : current.value < value ? '收成还差 ' + (value - current.value) + ' 币，换一种更值钱的试试。'
    : score > limit ? '' : null
  return { original, current, swaps, kinds, value, saved, score, reason, valid: reason === null }
}
