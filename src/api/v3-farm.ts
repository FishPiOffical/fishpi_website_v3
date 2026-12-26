import { count, flag, gameData, invalid, label, list, option, row } from './town-game'
import { allCropIds, cropIds, extraCropIds, decodeFarmMix, type CropId } from './v3-farm-mix'
import { readNursery } from './v3-farm-nursery'
import { decodeFarmTrial } from './v3-farm-trial'
import { decodeFarmPuzzles } from './v3-farm-puzzles'
import { decodeOldShop } from './v3-farm-shop'
import { decodeSeedFair } from './v3-farm-seed-fair'
import { readTablePrep } from './v3-harvest-tables'
export { allCropIds, cropIds, type CropId, type ClassicCropId } from './v3-farm-mix'
const weather = ['sun', 'rain', 'cloud'] as const

function decodeCrop(value: unknown, ids: readonly CropId[]) {
  const c = row(value)
  return {
    id: option(c.id, ids), name: label(c.name), minutes: count(c.minutes, 1, 1440),
    buy: count(c.buy, 1, 9999), sell: count(c.sell, 1, 9999), xp: count(c.xp, 1),
    inSeason: flag(c.inSeason), plots: count(c.plots, 1, 24), seeds: count(c.seeds, 0, 999), stock: count(c.stock, 0, 999),
  }
}
export function bedPreview(b: Record<string, unknown>) {
  const plantedAt = count(b.plantedAt, 1)
  return {
    crop: option(b.crop, allCropIds), plantedAt, readyAt: count(b.readyAt, plantedAt, plantedAt + 86400000),
    watered: flag(b.watered),
    ...(b.strain === undefined ? {} : { strain: option(b.strain, ['trial', 'grow', 'stable']) }),
  }
}
function decodeBed(value: unknown) {
  if (value === null) return null
  const b = row(value)
  return { ...bedPreview(b), fertilized: flag(b.fertilized), weeded: flag(b.weeded), xp: count(b.xp, 1) }
}
function decodeTier(value: unknown) {
  const t = row(value)
  return { level: count(t.level, 1, 50), plots: count(t.plots, 1, 24), price: count(t.price),
    capacity: count(t.capacity, 1), benefit: label(t.benefit) }
}

export function decodeFarm(value: unknown) {
  const s = row(value)
  const serverNow = count(s.serverNow, 1)
  const raw = list(s.crops, cropIds.length, cropIds.length).map(c => decodeCrop(c, cropIds))
  const extension = s.nursery === undefined ? undefined : row(s.nursery)
  if (extension) {
    const n = extraCropIds.length
    raw.push(...list(extension.extraCrops, n, n).map(c => decodeCrop(c, extraCropIds)))
  }
  const tiers = list(s.tiers, 6, 6).map(decodeTier)
  const beds = list(s.beds, 24, 6).map(decodeBed)
  const nursery = extension && readNursery(extension, beds)
  const crops = raw.map(c => {
    const line = nursery?.lines.find(l => l.crop === c.id)
    const unlocked = line?.unlocked ?? c.plots <= beds.length
    // 只有五级新品在达到地块数后仍可能锁定。不能把入门种子全部锁住的坏目录当作空背包。
    if (unlocked ? c.plots > beds.length : c.plots <= beds.length && (line?.grade !== 5 || c.id === 'goldrice')) return invalid()
    return { ...c, line, unlocked }
  })
  const tier = tiers.find(t => t.plots === beds.length)
  const used = crops.reduce((sum, c) => sum + c.stock, 0)
  const revision = count(s.revision)
  const salesLimit = count(s.salesLimit, 1)
  const level = count(s.level, 1, 50)
  const xp = count(s.xp)
  if (!tier || tier.level > level || used > tier.capacity || crops.some(c => !tiers.some(t => t.plots === c.plots))
      || new Set(crops.map(c => c.id)).size !== crops.length || beds.some(b => b && b.plantedAt > serverNow)
      || tiers.some((t, i) => t.plots !== [6, 9, 12, 16, 20, 24][i])) return invalid()
  const available = crops.filter(c => c.unlocked).map(c => c.id)
  if (beds.some(b => b && (!available.includes(b.crop) || (!nursery && b.strain)))) return invalid()
  return {
    serverNow, nextDay: count(s.nextDay, serverNow + 1), revision, crops, tiers, tier, used, beds, nursery,
    ...(s.tablePrep === undefined ? {} : { tablePrep: readTablePrep(s.tablePrep, revision ? beds.length : 0) }),
    ...(s.oldShop === undefined ? {} : { oldShop: decodeOldShop(s.oldShop, revision) }),
    ...(s.seedFair === undefined ? {} : { seedFair: decodeSeedFair(s.seedFair, crops, serverNow, revision) }),
    ...(s.puzzles === undefined ? {} : { puzzles: decodeFarmPuzzles(s.puzzles, crops, beds.length) }),
    ...(s.trial === undefined ? {} : { trial: decodeFarmTrial(s.trial, available, beds.length) }),
    ...(s.mix === undefined ? {} : { mix: decodeFarmMix(s.mix, available, beds, serverNow) }),
    balance: s.balance === null && revision === 0 ? null : count(s.balance),
    weather: option(s.weather, weather), tomorrow: option(s.tomorrow, weather), season: option(s.season, ['春', '夏', '秋', '冬']),
    level, xp, startXp: count(s.startXp, 0, xp), nextXp: s.nextXp === null && level === 50 ? null : count(s.nextXp, xp + 1),
    salesLimit, sales: count(s.sales, 0, salesLimit), waterPercent: count(s.waterPercent, 1, 100),
    boostPercent: count(s.boostPercent, 1, 100), fertilizer: count(s.fertilizer, 0, 999),
    relief: flag(s.relief), henReady: flag(s.henReady), visitable: flag(s.visitable), helpCount: count(s.helpCount),
  }
}

export type Farm = ReturnType<typeof decodeFarm>
export type Crop = ReturnType<typeof decodeCrop> & { unlocked: boolean; line: import('./v3-farm-nursery').Line | undefined }
export type Bed = ReturnType<typeof decodeBed>
export async function getFarm() { return decodeFarm(await gameData('farm')) }

export async function getFarmFriends(page: number) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) return invalid()
  const state = await gameData('farm', '/friends?p=' + page)
  if (state.page !== page) return invalid()
  const items = list(state.items, 12).map(value => {
    const item = row(value)
    if (typeof item.id !== 'string' || !/^[1-9][0-9]{0,18}$/.test(item.id)) return invalid()
    return { id: item.id, name: label(item.name, 256), level: count(item.level, 1, 50),
      revision: count(item.revision, 1), count: count(item.count, 0, 24) }
  })
  return { page, items, more: flag(state.more) }
}
