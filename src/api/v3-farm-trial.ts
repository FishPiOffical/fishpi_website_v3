import { count, invalid, label, list, option, row } from './town-game'
import type { CropId } from './v3-farm-mix'

// 两个水稻编号已用于旧存档和夜市链接。新编号由前后两茬组成，顺序也对应插图图集。
export const riceIds = ['scallion', 'tomato'] as const
export const rotationIds = [
  'scallion-lettuce', 'scallion-wheat', 'lettuce-radish', 'lettuce-tomato',
  'radish-scallion', 'radish-rice', 'tomato-wheat', 'tomato-berry',
  'wheat-radish', 'wheat-goldrice', 'berry-lettuce', 'berry-apple',
  'apple-berry', 'apple-goldrice', 'goldrice-rice', 'goldrice-apple',
] as const satisfies readonly `${CropId}-${CropId}`[]
export const trialIds = [...riceIds, ...rotationIds] as const
export type TrialId = typeof trialIds[number]

export function trialPair(id: TrialId): [CropId, CropId] {
  return id === 'scallion' || id === 'tomato' ? ['rice', id] : id.split('-') as [CropId, CropId]
}

export function trialOrder(id: TrialId): { crop: typeof riceIds[number] } | { rotationId: typeof rotationIds[number] } {
  return id === 'scallion' || id === 'tomato' ? { crop: id } : { rotationId: id }
}

export function farmDay(value: unknown) {
  const day = label(value, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
    || new Date(day).toISOString().slice(0, 10) !== day) return invalid()
  return day
}

function readMenu(data: Record<string, unknown>, key: 'crop' | 'id', plots: number, available: readonly CropId[]) {
  const ids = key === 'crop' ? riceIds : rotationIds
  const recipes = list(data.recipes, ids.length).map(entry => {
    const page = row(entry)
    const id = option(page[key], ids)
    if (trialPair(id).some(crop => !available.includes(crop))) return invalid()
    const day = farmDay(page.day)
    const servedDay = page.servedDay === null ? null : farmDay(page.servedDay)
    if (servedDay && servedDay < day) return invalid()
    return { id, plot: count(page.plot, 1, plots), day, servedDay }
  })
  const featured = data.featured === null ? null : option(data.featured, ids)
  if (new Set(recipes.map(r => r.id)).size !== recipes.length
    || (featured && !recipes.some(r => r.id === featured && r.servedDay))) return invalid()
  return { recipes, featured }
}

// 旧服务只支持水稻手记。扩展主打菜有值时优先显示，切回水稻后仍保留新菜的首次招待日期。
export function readTrialMenu(value: unknown, plots: number, available: readonly CropId[]) {
  const data = row(value)
  const plot = count(data.plot, 0, plots)
  const rice = readMenu(data, 'crop', plots, available)
  if (!rice.featured && rice.recipes.some(r => r.servedDay)) return invalid()
  const extra = data.rotation === undefined ? null : readMenu(row(data.rotation), 'id', plots, available)
  const featured = extra?.featured ?? rice.featured
  const recipes = extra
    ? [...rice.recipes, ...extra.recipes].sort((a, b) => a.day.localeCompare(b.day))
    : rice.recipes
  if (!featured && recipes.some(r => r.servedDay)) return invalid()
  return { plot, recipes, featured, expanded: !!extra }
}

export function decodeFarmTrial(value: unknown, available: CropId[], plots: number) {
  const previous = list(row(value).previous, plots, plots).map(id => id === null ? null : option(id, available))
  return { ...readTrialMenu(value, plots, available), previous }
}

export type TrialMenu = ReturnType<typeof readTrialMenu>
export type FarmTrial = ReturnType<typeof decodeFarmTrial>
