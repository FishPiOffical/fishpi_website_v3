import { starterIds, type SeedCounts } from '@/api/v3-farm-mix'
import type { ShopPair } from '@/api/v3-farm-shop'
import type { PuzzleSeed } from '@/api/v3-farm-puzzles'

export function extras(pair: ShopPair, counts: SeedCounts) {
  return starterIds.flatMap(id => Array<PuzzleSeed>((counts[id] ?? 0) - Number(pair.includes(id))).fill(id))
}

// 两样招牌各固定一格，换法时最多换掉四格。
const portions = ['', '一', '两', '三', '四']
export function difference(from: SeedCounts, to: SeedCounts, names: Record<string, string>) {
  return starterIds.flatMap(id => {
    const n = (from[id] ?? 0) - (to[id] ?? 0)
    return n > 0 ? [portions[n] + '格' + names[id]] : []
  }).join('、')
}
