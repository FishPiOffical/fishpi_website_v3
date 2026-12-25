import { count, invalid, list, option, row } from './town-game'
import { quantities, starterIds, type SeedCounts } from './v3-farm-mix'
import { farmDay } from './v3-farm-trial'
import type { PuzzleSeed } from './v3-farm-puzzles'

export type ShopPair = readonly [PuzzleSeed, PuzzleSeed]
export type ShopOrder = { kinds: number; pair: ShopPair; total: number }
export type ShopWeights = Record<PuzzleSeed, number>

export function shopKey(order: ShopOrder) { return [order.kinds, ...order.pair, order.total].join(':') }
export function shopWeight(weights: ShopWeights, counts: SeedCounts) {
  return starterIds.reduce((sum, id) => sum + (counts[id] ?? 0) * weights[id], 0)
}
export function sameRecipe(a: SeedCounts, b: SeedCounts) {
  return starterIds.every(id => (a[id] ?? 0) === (b[id] ?? 0))
}

// 六格只按份数枚举。称重用掌柜给的格重，和种价、季节、玩家库存无关。
function recipes() {
  const rows: { counts: SeedCounts; kinds: number }[] = []
  const values: SeedCounts = {}
  function add(start: number, left: number) {
    if (!left) {
      const kinds = Object.keys(values).length
      if (kinds >= 3 && kinds <= 5) rows.push({ counts: { ...values }, kinds })
      return
    }
    for (let i = start; i < starterIds.length; i++) {
      const id = starterIds[i]!
      const old = values[id]
      values[id] = (old ?? 0) + 1
      add(i, left - 1)
      if (old) values[id] = old
      else delete values[id]
    }
  }
  add(0, 6)
  return rows
}
const allRecipes = recipes()

function matches(counts: SeedCounts, kinds: number, pair: ShopPair, target: number) {
  return kinds === target && !!counts[pair[0]] && !!counts[pair[1]]
}

// 只在玩家主动求助时提示离自己最近的一步，第二轮必须绕开第一解。
export function shopHint(weights: ShopWeights, order: ShopOrder, draft: SeedCounts, first: SeedCounts | null) {
  let next: SeedCounts | undefined, best = Infinity
  for (const { counts, kinds } of allRecipes) {
    if (!matches(counts, kinds, order.pair, order.kinds) || shopWeight(weights, counts) !== order.total
      || (first && sameRecipe(first, counts))) continue
    const distance = starterIds.reduce((sum, id) => sum + Math.abs((draft[id] ?? 0) - (counts[id] ?? 0)), 0)
    if (distance < best) { next = counts; best = distance }
  }
  if (!next || !best) return null
  return {
    remove: starterIds.find(id => (draft[id] ?? 0) > (next[id] ?? 0)),
    add: starterIds.find(id => (draft[id] ?? 0) < (next[id] ?? 0)),
  }
}

function pairOf(value: unknown): ShopPair {
  const pair = list(value, 2, 2)
  const a = option(pair[0], starterIds), b = option(pair[1], starterIds)
  if (starterIds.indexOf(a) >= starterIds.indexOf(b)) return invalid()
  return [a, b]
}

function readMenu(value: unknown, weights: ShopWeights) {
  const seen = new Set<string>()
  const rows = allRecipes.map(r => ({ ...r, total: shopWeight(weights, r.counts) }))
  return list(value, 45, 45).map(item => {
    const group = row(item)
    const pair = pairOf(group.pair)
    const kinds = count(group.kinds, 3, 5)
    const key = [kinds, ...pair].join(':')
    if (seen.has(key)) return invalid()
    seen.add(key)
    const ways = new Map<number, number>()
    for (const r of rows) {
      if (matches(r.counts, r.kinds, pair, kinds)) ways.set(r.total, (ways.get(r.total) ?? 0) + 1)
    }
    const totals = list(group.totals, 72, 1).map(n => count(n, 1, 72))
    if (totals.some((n, i) => n <= (totals[i - 1] ?? 0) || (ways.get(n) ?? 0) < 2)) return invalid()
    const done = list(group.done, totals.length).map(n => count(n, 1, 72))
    if (new Set(done).size !== done.length || done.some(n => !totals.includes(n))) return invalid()
    return { kinds, pair, totals, done, solutionCounts: totals.map(n => ways.get(n)!) }
  })
}

export function decodeOldShop(value: unknown, revision: number) {
  const shop = row(value)
  const units = row(shop.weights)
  if (Object.keys(units).length !== starterIds.length) return invalid()
  const weights = Object.fromEntries(starterIds.map(id => [id, count(units[id], 1, 12)])) as ShopWeights
  const menu = readMenu(shop.menu, weights)
  const total = menu.reduce((sum, g) => sum + g.totals.length, 0)
  const completed = menu.reduce((sum, g) => sum + g.done.length, 0)
  function orderOf(data: Record<string, unknown>, finished: boolean): ShopOrder {
    const pair = pairOf(data.pair)
    const kinds = count(data.kinds, 3, 5), total = count(data.total, 1, 72)
    const group = menu.find(m => m.kinds === kinds && m.pair[0] === pair[0] && m.pair[1] === pair[1])
    if (!group || !(finished ? group.done : group.totals).includes(total)) return invalid()
    return { kinds, pair, total }
  }
  function solution(raw: unknown, order: ShopOrder) {
    const counts = quantities(raw, starterIds, 6, true)
    if (!matches(counts, Object.keys(counts).length, order.pair, order.kinds)
      || shopWeight(weights, counts) !== order.total) return invalid()
    return counts
  }
  const pages = list(shop.pages, 6).map(item => {
    const page = row(item)
    const order = orderOf(page, true)
    const first = solution(page.first, order), second = solution(page.second, order)
    if (sameRecipe(first, second)) return invalid()
    return { ...order, first, second, day: farmDay(page.day) }
  })
  if (pages.length !== Math.min(completed, 6) || new Set(pages.map(shopKey)).size !== pages.length) return invalid()
  const data = shop.active === null ? null : row(shop.active)
  if (!revision && (data || completed)) return invalid()
  const order = data && orderOf(data, false)
  const active = data && order ? { ...order, first: data.first === null ? null : solution(data.first, order) } : null
  return { weights, menu, total, completed, active, pages }
}
export type OldShop = ReturnType<typeof decodeOldShop>
export type ShopMenu = OldShop['menu'][number]
export type ShopRun = NonNullable<OldShop['active']>
export type ShopPage = OldShop['pages'][number]
