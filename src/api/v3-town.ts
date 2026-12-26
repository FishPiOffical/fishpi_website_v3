import { count, flag, gameData, invalid, label, list, option, row } from './town-game'
import { allCropIds, bedPreview, cropIds, type CropId } from './v3-farm'
import { extraCropIds } from './v3-farm-mix'
import { readWorkshop } from './v3-farm-nursery'
import { readFair } from './v3-town-fair'
import { readTrialMenu } from './v3-farm-trial'
import { readHarvest } from './v3-town-harvest'
import { readCultivationLook } from './v3-cultivation'
import { readAlbum } from './v3-town-album'
import { readWindow } from './v3-town-window'
import { readPost } from './v3-town-post'
import { readShift } from './v3-town-shift'
import { readGuide } from './v3-town-guide'
import { readHost } from './v3-town-host'
import { readExhibit } from './v3-town-exhibit'
import { dishes, townStops, valleyRoutes } from './town-catalog'

export { dishes, townStops, valleyRoutes }
export type TownStop = typeof townStops[number]
export const townStop = (value: unknown) => townStops.find(stop => stop === value)
export type ValleyRoute = typeof valleyRoutes[number]
export type TownDish = typeof dishes[number]

const text = (v: unknown, max = 256) => typeof v === 'string' && v.length <= max ? v : invalid()
function unique<T>(values: T[]) {
  return new Set(values).size === values.length ? values : invalid()
}

function readPet(value: unknown) {
  const p = row(value)
  const id = label(p.id, 19)
  const activity = option(p.activity, ['', 'rest', 'outing', 'work', 'course'])
  const endsAt = count(p.endsAt)
  if (!/^\d+$/.test(id) || !!activity !== !!endsAt) return invalid()
  return {
    id, name: label(p.name, 256), species: label(p.species, 24), activity, endsAt,
    food: count(p.food), rain: flag(p.rain), forestChime: flag(p.forestChime),
    placed: unique(list(p.placed, 3).map(v => option(v, ['reed-boat', 'forest-chime', 'shell-frame']))),
    pose: p.pose === null ? null : option(p.pose, ['idle', 'play', 'sleep']),
  }
}

function readMountain(value: unknown) {
  const m = row(value)
  const plot = m.plot === null ? null : row(m.plot)
  const pages = list(m.pages, 3).map(item => {
    const p = row(item)
    return { route: option(p.route, valleyRoutes), story: label(p.story, 1000), completedAt: p.completedAt === null ? null : count(p.completedAt, 1),
      petName: text(p.petName), carName: text(p.carName), hostName: text(p.hostName), guestName: text(p.guestName) }
  })
  unique(pages.map(p => p.route))
  return { pages, dye: flag(m.dye), hasSeed: flag(m.hasSeed), inValley: flag(m.inValley),
    look: m.look === undefined ? undefined : readCultivationLook(m.look),
    wornDye: m.wornDye === undefined ? undefined : text(m.wornDye, 32),
    plot: plot && { region: count(plot.region, 0, 8), readyAt: count(plot.readyAt, 1) } }
}

function readMarket(value: unknown) {
  const m = row(value)
  const recipes = list(m.recipes, 3).map(item => {
    const r = row(item)
    return { dish: option(r.dish, dishes), runnerName: label(r.runnerName, 256), cookName: label(r.cookName, 256), stars: count(r.stars, 1, 3) }
  })
  unique(recipes.map(r => r.dish))
  return { recipes, joined: flag(m.joined), partners: count(m.partners), order: option(m.order, ['', 'invited', 'accepted']), lantern: flag(m.lantern) }
}

function shopSummary(value: unknown) {
  const info = row(value)
  const total = count(info.total, 1)
  return { total, completed: count(info.completed, 0, total), stage: option(info.stage, ['choose', 'first', 'second']) }
}

function readFarm(value: unknown, now: number) {
  const f = row(value)
  function itemList(value: unknown, ids: readonly CropId[], min = 0) {
    return list(value, ids.length, min).map(item => {
      const g = row(item)
      return { id: option(g.id, ids), name: label(g.name), stock: count(g.stock, 0, 999), total: count(g.total, 1) }
    })
  }
  const goods = itemList(f.goods, cropIds, 6)
  if (f.extraGoods !== undefined) goods.push(...itemList(f.extraGoods, extraCropIds))
  unique(goods.map(g => g.id))
  const plots = count(f.plots, 6, 24)
  const dates = list(f.dates, plots).map(t => count(t, 1))
  // 旧版小镇没有菜畦预览，保留农场入口，不把缺失的预览画成空田。
  const preview = f.preview === undefined ? undefined : list(f.preview, 3, 3).map(v => v === null ? null : bedPreview(row(v)))
  if (preview?.some(b => b && (b.plantedAt > now || !dates.includes(b.readyAt) || !goods.some(g => g.id === b.crop)))) return invalid()
  return { revision: count(f.revision, 1), level: count(f.level, 1, 50), plots, goods, dates, preview,
    ...(f.workshop === undefined ? {} : { workshop: readWorkshop(f.workshop) }),
    ...(f.trial === undefined ? {} : { trial: readTrialMenu(f.trial, plots, goods.map(g => g.id)) }),
    ...(f.shopOrders === undefined ? {} : { shopOrders: shopSummary(f.shopOrders) }),
    ...(f.seedSeals === undefined ? {} : { seedSeals: count(f.seedSeals, 0, 6) }),
    space: count(f.space), remaining: count(f.remaining), bonus: count(f.bonus) }
}

function readStamps(value: unknown) {
  // 老服务没有这个字段，仍可散步，但不能把未开通的盖章功能显示成空册。
  if (value === undefined) return undefined
  const stamps = list(value, townStops.length).map(item => {
    const stamp = row(item)
    const day = label(stamp.day, 10)
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
        || new Date(day).toISOString().slice(0, 10) !== day) return invalid()
    return { stop: option(stamp.stop, townStops), day }
  })
  unique(stamps.map(s => s.stop))
  return stamps
}

export function decodeTown(value: unknown) {
  const s = row(value)
  const serverNow = count(s.serverNow, 1)
  const revision = count(s.revision)
  const day = label(s.day, 10)
  const parking = s.parking === null ? null : row(s.parking)
  const delivery = s.delivery === null ? null : row(s.delivery)
  const tune = option(s.tune, ['', ...valleyRoutes])
  const souvenirs = unique(list(s.souvenirs, 3).map(r => option(r, valleyRoutes)))
  const farm = s.farm === null ? null : readFarm(s.farm, serverNow)
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || (tune && !souvenirs.includes(tune)) || (!farm && delivery)) return invalid()
  return {
    revision, serverNow, day, nextDay: count(s.nextDay, serverNow + 1),
    balance: s.balance === null && !farm ? null : count(s.balance), pinwheel: flag(s.pinwheel), tune, souvenirs,
    weather: option(s.weather, ['sun', 'rain', 'cloud']), season: option(s.season, ['春', '夏', '秋', '冬']),
    ...(s.fair === undefined ? {} : { fair: readFair(s.fair, farm?.goods.map(g => g.id) ?? [], day) }),
    album: readAlbum(s.album, revision, serverNow),
    window: readWindow(s.window, day, !!farm),
    post: readPost(s.post, day, parking, delivery),
    shift: readShift(s.shift, day),
    guide: readGuide(s.guide, day, revision),
    host: readHost(s.host, day, revision),
    exhibit: readExhibit(s.exhibit, day, revision),
    stamps: readStamps(s.stamps), recipes: unique(list(s.recipes, 3).map(d => option(d, dishes))),
    pet: s.pet === null ? null : readPet(s.pet), mountain: s.mountain === null ? null : readMountain(s.mountain),
    market: readMarket(s.market), harvest: readHarvest(s.harvest, serverNow, farm, day), farm,
    parking: parking && { id: label(parking.id, 20), name: label(parking.name), paint: text(parking.paint, 32), parkedUntil: count(parking.parkedUntil) },
    delivery: delivery && { crop: option(delivery.crop, allCropIds), name: label(delivery.name), count: count(delivery.count, 1),
      total: count(delivery.total, 1), car: text(delivery.car, 20), readyAt: count(delivery.readyAt, 1) },
    sentToday: flag(s.sentToday), exchangedToday: flag(s.exchangedToday), searchedToday: flag(s.searchedToday),
    boxSize: count(s.boxSize, 1), riceCost: count(s.riceCost, 1), seeds: count(s.seeds, 1),
    walkMinutes: count(s.walkMinutes, 1), carMinutes: count(s.carMinutes, 1),
  }
}

export type Town = ReturnType<typeof decodeTown>
export async function getTown() { return decodeTown(await gameData('town')) }
