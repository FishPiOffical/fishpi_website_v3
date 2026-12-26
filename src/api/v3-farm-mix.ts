import { count, invalid, list, option, row } from './town-game'

export const starterIds = ['scallion', 'lettuce', 'radish', 'tomato', 'wheat', 'rice'] as const
export const cropIds = [...starterIds, 'berry', 'apple', 'goldrice'] as const
export const supperRoutes = ['takeout', 'table'] as const
// 旧的九项仍是单独的协议段，六种入门作物也仍然是老题库的全集。
export const extraCropIds = [
  'bokchoy', 'spinach', 'cabbage', 'iceplant', 'potato', 'sweetpotato', 'taro',
  'yam', 'lily', 'cucumber', 'pepper', 'pumpkin', 'eggplant', 'melon',
  'soy', 'corn', 'buckwheat', 'cherry', 'grape', 'peach', 'pear',
  'daisy', 'sunflower', 'rapeseed', 'lavender', 'rose', 'peony', 'mint',
  'basil', 'rosemary', 'perilla', 'lemongrass', 'vanilla', 'cress', 'chestnut',
  'caltrop', 'cane', 'lotus', 'gorgon',
] as const
export const allCropIds = [...cropIds, ...extraCropIds] as const
export type ClassicCropId = typeof cropIds[number]
export type CropId = typeof allCropIds[number]
export type SeedCounts = Partial<Record<CropId, number>>
export type SupperRoute = typeof supperRoutes[number]

export function quantities(value: unknown, available: readonly CropId[], limit: number, exact = false): SeedCounts {
  const result: SeedCounts = {}
  let total = 0
  for (const [key, raw] of Object.entries(row(value))) {
    const id = option(key, available)
    result[id] = count(raw, 1, limit)
    total += result[id]
  }
  if (total === 0 || total > limit || (exact && total !== limit)) return invalid()
  return result
}

function batch(value: unknown) { return quantities(value, starterIds, 6, true) }

function menu(value: unknown) {
  const data = row(value)
  return { counts: batch(data.counts), round: count(data.round, 1, 3) }
}
export type SupperMenu = ReturnType<typeof menu>

export function decodeSupperDisplay(value: unknown) {
  if (value === null) return null
  return { route: option(row(value).route, supperRoutes), ...menu(value) }
}

type Plots = readonly ({ crop: CropId; plantedAt: number } | null)[]
function pendingBatch(value: unknown, beds: Plots, now: number) {
  if (value === null) return null
  const data = row(value)
  const plantedAt = count(data.plantedAt, 1, now)
  const counts = batch(data.counts)
  const plots = list(data.plots, 6, 1).map(n => count(n, 1, beds.length))
  if (new Set(plots).size !== plots.length) return invalid()
  // 旧服务回退期间可能收过田，不能把同一地块后来种的菜当作本茬。保留结束筹备的入口。
  const left = { ...counts }
  const changed = plots.some(n => {
    const bed = beds[n - 1]
    if (!bed || bed.plantedAt !== plantedAt || !left[bed.crop]) return true
    left[bed.crop] = left[bed.crop]! - 1
    return false
  })
  return { counts, plots, plantedAt, changed }
}
function journey(value: unknown, beds: Plots, now: number) {
  if (value === null) return null
  const data = row(value)
  const rounds = list(data.rounds, 3).map(batch)
  const pending = pendingBatch(data.pending, beds, now)
  if (pending ? rounds.length === 3 : !rounds.length) return invalid()
  return { route: option(data.route, supperRoutes), rounds, pending }
}

export function decodeFarmMix(value: unknown, available: CropId[], beds: Plots, now: number) {
  // 兼容还没提供混种的服务。已提供却损坏的字段须明确报错，不能伪造一份空进度。
  const data = row(value)
  const plans = list(data.plans, 3, 3).map(p => p === null ? null : quantities(p, available, beds.length))
  const s = row(data.supper)
  const opened: Partial<Record<SupperRoute, SupperMenu>> = {}
  for (const [key, value] of Object.entries(row(s.opened))) opened[option(key, supperRoutes)] = menu(value)
  const display = s.display === null ? null : option(s.display, supperRoutes)
  if (display ? !opened[display] : Object.keys(opened).length) return invalid()
  return { plans, supper: { journey: journey(s.journey, beds, now), opened, display } }
}

export type FarmMix = ReturnType<typeof decodeFarmMix>
