import { count, flag, invalid, list, option, row } from './town-game'
import { starterIds, type SeedCounts } from './v3-farm-mix'
import { farmDay, trialIds, trialPair } from './v3-farm-trial'
import type { Crop } from './v3-farm'
import type { PuzzleSeed } from './v3-farm-puzzles'

export type SeedSource = 'village' | 'own' | 'friend'
export type SeedRun = {
  source: SeedSource
  expired: false
  plots: PuzzleSeed[]
  floor: number
  rotated: PuzzleSeed[] | null
  budget: number | null
}

// 题面只有数量，按基础作物目录先后排满每一列，与服务端六格的编号一致。
export function seedPlots(counts: SeedCounts): PuzzleSeed[] {
  const sorted = starterIds.flatMap(id => Array<PuzzleSeed>(counts[id] ?? 0).fill(id))
  if (sorted.length !== 6) return invalid()
  return [0, 2, 4, 1, 3, 5].map(i => sorted[i]!)
}

export function seedCounts(plots: PuzzleSeed[]): SeedCounts {
  const result: SeedCounts = {}
  for (const crop of plots) result[crop] = (result[crop] ?? 0) + 1
  return result
}

// 与试验田共用后茬，但在种子会上只用六种基础种子。
export function seedChoices(before: PuzzleSeed) {
  return trialIds.flatMap(id => {
    const [first, last] = trialPair(id)
    const crop = starterIds.find(key => key === last)
    return first === before && crop ? [{ id, crop }] : []
  })
}

export function seedCost(crops: Crop[], plots: PuzzleSeed[], top = 0, bottom = 0) {
  return plots.reduce((total, id, i) => {
    if (i + 1 === top || i + 1 === bottom) return total
    return total + (crops.find(c => c.id === id)?.buy ?? invalid())
  }, 0)
}

function cheapest(crops: Crop[], plots: PuzzleSeed[]) {
  return Math.min(...[1, 2, 3].flatMap(top => [4, 5, 6]
    .filter(bottom => top + 3 !== bottom).map(bottom => seedCost(crops, plots, top, bottom))))
}

function board(value: unknown) {
  return list(value, 6, 6).map(id => option(id, starterIds))
}
function initial(value: unknown) {
  const plots = board(value)
  if (seedPlots(seedCounts(plots)).some((crop, i) => crop !== plots[i])) return invalid()
  return plots
}

function readRun(value: unknown, crops: Crop[], sample: PuzzleSeed[]): SeedRun | { source: 'friend'; expired: true } | null {
  if (value === null) return null
  const data = row(value)
  const source = option(data.source, ['village', 'own', 'friend'])
  if (data.expired !== undefined) {
    if (source !== 'friend' || data.expired !== true || Object.keys(data).length !== 2) return invalid()
    return { source, expired: true }
  }
  const plots = initial(data.plots)
  if (source === 'village' && plots.some((id, i) => id !== sample[i])) return invalid()
  const floor = count(data.floor, 4, 4 * 9999)
  const rotated = data.rotated === null ? null : board(data.rotated)
  const budget = data.budget === null ? null : count(data.budget, floor)
  if (rotated) {
    const moves = plots.filter((id, i) => id !== rotated[i])
    if (moves.length !== 2 || budget !== cheapest(crops, rotated) || plots.some((id, i) =>
      id !== rotated[i] && !seedChoices(id).some(choice => choice.crop === rotated[i]))) return invalid()
  } else if (budget !== null) return invalid()
  return { source, expired: false, plots, floor, rotated, budget }
}

export function decodeSeedFair(value: unknown, crops: Crop[], serverNow: number, revision: number) {
  const data = row(value)
  const total = count(data.total, 1)
  const number = count(data.number, 1, total)
  const sample = initial(data.sample)
  if (new Set(sample).size < 3 || starterIds.some(id => !crops.some(c => c.id === id && c.plots === 6))) return invalid()
  const active = readRun(data.active, crops, sample)
  const seals = list(data.seals, starterIds.length).map(value => {
    const item = row(value)
    return { crop: option(item.crop, starterIds), gold: flag(item.gold) }
  })
  if (new Set(seals.map(s => s.crop)).size !== seals.length) return invalid()
  const local = new Date(serverNow + 8 * 3600000)
  if (!Number.isFinite(local.getTime())) return invalid()
  const today = local.toISOString().slice(0, 10)
  const pages = list(data.pages, 6).map(value => {
    const item = row(value)
    const plots = board(item.plots)
    const top = count(item.top, 1, 3), bottom = count(item.bottom, 4, 6)
    const cost = count(item.cost, 4), day = farmDay(item.day)
    if (day > today || bottom === top + 3 || cost !== seedCost(crops, plots, top, bottom)
      || cost !== cheapest(crops, plots)) return invalid()
    return { plots, top, bottom, cost, day, gold: flag(item.gold) }
  })
  if (!!pages.length !== !!seals.length || (!revision && (active || pages.length || number !== 1))) return invalid()
  return { total, number, sample, active, seals, pages }
}

export type SeedFair = ReturnType<typeof decodeSeedFair>
export type SeedPage = SeedFair['pages'][number]
