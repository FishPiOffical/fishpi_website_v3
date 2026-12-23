import { count, invalid, label, list, option, row } from './town-game'
import type { CropId } from './v3-farm-mix'

export const trialCrops = ['scallion', 'tomato'] as const
export type TrialCrop = typeof trialCrops[number]

function date(value: unknown) {
  const day = label(value, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
    || new Date(day).toISOString().slice(0, 10) !== day) return invalid()
  return day
}

// 农场手记与夜市共用同一份传承记录。主打菜必须是自己已解锁、已端上过的菜。
export function readTrialMenu(value: unknown, plots: number) {
  const data = row(value)
  const plot = count(data.plot, 0, plots)
  const recipes = list(data.recipes, trialCrops.length).map(entry => {
    const recipe = row(entry)
    const crop = option(recipe.crop, trialCrops)
    const day = date(recipe.day)
    const servedDay = recipe.servedDay === null ? null : date(recipe.servedDay)
    if (servedDay && servedDay < day) return invalid()
    return { crop, plot: count(recipe.plot, 1, plots), day, servedDay }
  })
  const featured = data.featured === null ? null : option(data.featured, trialCrops)
  if (new Set(recipes.map(r => r.crop)).size !== recipes.length
    || (featured ? !recipes.some(r => r.crop === featured && r.servedDay) : recipes.some(r => r.servedDay))) return invalid()
  return { plot, recipes, featured }
}

export function decodeFarmTrial(value: unknown, available: CropId[], plots: number) {
  const previous = list(row(value).previous, plots, plots).map(id => id === null ? null : option(id, available))
  return { ...readTrialMenu(value, plots), previous }
}

export type TrialMenu = ReturnType<typeof readTrialMenu>
export type FarmTrial = ReturnType<typeof decodeFarmTrial>
