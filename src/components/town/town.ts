import type { Town, TownDish, ValleyRoute } from '@/api/v3-town'
import { guestReady } from '@/api/v3-town-harvest'
import { remaining } from '@/components/farm/farm'

export const panels = {
  home: '小院手记', valley: '青竹谷', market: '夜市鱼丸摊', delivery: '溪畔驿站', pet: '院里的伙伴', book: '我的收藏',
  pond: '池塘来信', walk: '小镇漫游', harvest: '丰收夜市', album: '冬日画册', window: '窗前小展', post: '两岸通邮', shift: '换班掌勺', guide: '小镇导游',
  host: '一日东家', exhibit: '三年小展', flower: '渡口花市',
}
export type TownPanel = keyof typeof panels
export function panelName(value: unknown): TownPanel {
  return typeof value === 'string' && Object.hasOwn(panels, value) ? value as TownPanel : 'home'
}
export const routes: Record<ValleyRoute, { name: string; sound: string; hint: string }> = {
  foot: { name: '古道步行', sound: '溪桥清响', hint: '听溪水淌过石桥' },
  pet: { name: '灵宠引路', sound: '林间回声', hint: '跟着伙伴钻进竹林' },
  cart: { name: '驿车巡游', sound: '竹筒滴答', hint: '乘车去看守桥人' },
}
export function townTrail(value: unknown): ValleyRoute | undefined {
  return typeof value === 'string' && Object.hasOwn(routes, value) ? value as ValleyRoute : undefined
}

export const menu: Record<TownDish, { name: string; customer: string; guest: string; wish: string }> = {
  'clear-cup': { name: '清汤鱼丸杯', customer: 'commuter', guest: '赶车的客人', wish: '末班车快到了，来点清淡的汤，装在能带走的杯子里吧。' },
  'pepper-skewer': { name: '麻辣鱼丸串', customer: 'musician', guest: '街头乐手', wish: '唱完还有一首安可，想吃辣的！用竹签串起来就好。' },
  'kelp-pot': { name: '海带鱼丸锅', customer: 'fisher', guest: '晚归的渔夫', wish: '江上风真凉。给我一口热砂锅，多放几片海带，暖暖胃。' },
}
export const ingredients = { broth: '清汤', chili: '辣椒', pot: '砂锅', skewer: '竹签', kelp: '海带', cup: '纸杯' }
export type Ingredient = keyof typeof ingredients
export const hasThread = (s: Town) => !!(s.recipes.length || s.market.recipes.length)
export function hasPage(s: Town, path: ValleyRoute) {
  return s.mountain?.pages.some(page => page.route === path) ?? false
}
export function canHang(s: Town, path: ValleyRoute) {
  return s.souvenirs.includes(path) || (!!s.mountain?.dye && hasPage(s, path) && hasThread(s))
}
export function farmNote(farm: Town['farm'], now: number) {
  if (!farm) return '免费开垦'
  const ripe = farm.dates.filter(end => end <= now).length
  return ripe ? ripe + ' 块可收' : farm.dates.length < farm.plots ? (farm.plots - farm.dates.length) + ' 块空田'
    : remaining(Math.min(...farm.dates) - now) + '后收获'
}

export function petCanSearch(pet: Town['pet'], now: number) {
  return !!pet && (!pet.activity || (pet.activity === 'rest' && pet.endsAt <= now))
}

export function petNote(pet: Town['pet'], now: number) {
  if (!pet) return '免费领养'
  if (!pet.activity) return pet.name + '在家'
  if (now >= pet.endsAt) return pet.activity === 'rest' ? '休息结束' : '可以领取成果'
  return ({ outing: '外出', course: '上课', work: '兼职', rest: '休息' })[pet.activity] + '中'
}

export function tripNote(s: Town, now: number) {
  if (s.delivery) {
    if (s.delivery.readyAt > now) return remaining(s.delivery.readyAt - now) + '后送达'
    return s.farm && s.farm.remaining < s.delivery.total ? '送达，待额度恢复' : '送达，等你收款'
  }
  if (s.parking?.parkedUntil) return s.parking.parkedUntil <= now ? '停车收益已满' : '停车计费中'
  return s.sentToday ? '今天已发货' : '去送货'
}
/** 风铃挂好后，手记改为展示已经开始的事情。只提示进度，不代替玩家结算。 */
export function dayNotes(s: Town, now: number) {
  const farm = s.farm
  const ripe = farm?.dates.some(at => at <= now)
  const pet = s.pet
  const collecting = !!pet?.activity && pet.activity !== 'rest' && pet.endsAt <= now
  const parked = !!s.parking?.parkedUntil && s.parking.parkedUntil <= now
  const delivered = !!s.delivery && s.delivery.readyAt <= now
  const hasOrder = !!s.market.order
  return [
    { name: '田里的作物', panel: 'farm', icon: 'growth', ready: !!ripe,
      hint: ripe && !farm?.space ? '仓库已满' : farmNote(farm, now),
      text: farm?.space ? '去农场收菜' : '去农场整理仓库' },
    { name: pet?.name || '院里的伙伴', panel: 'pet', icon: 'pet', ready: collecting,
      hint: pet && !pet.activity ? '在家' : petNote(pet, now), text: '去看看伙伴的收获' },
    { name: s.delivery ? s.delivery.name + '配送' : '车库与驿站', panel: 'delivery', icon: 'outing', ready: delivered || parked,
      hint: tripNote(s, now), text: parked ? '去车库看看' : '查看送达的货物' },
    { name: '夜市鱼丸摊', panel: 'market', icon: 'shop', ready: hasOrder,
      hint: hasOrder ? '有搭子客单' : '联名菜谱 ' + s.market.recipes.length + ' / 3', text: '查看搭子客单' },
  ] as const
}

export function nextTask(s: Town, now: number): { panel: TownPanel | 'farm'; text: string } {
  const m = s.mountain
  if (s.delivery && s.delivery.readyAt <= now && s.farm && s.farm.remaining >= s.delivery.total)
    return { panel: 'delivery', text: '去驿站收款' }
  if (guestReady(s.harvest, now)) return { panel: 'harvest', text: '去丰收夜市招呼客人' }
  if (s.tune) {
    const task = dayNotes(s, now).find(item => item.ready)
    return task ?? { panel: 'book', text: '翻开我的收藏' }
  }
  if (!m?.dye && m?.plot?.region === 0 && now >= m.plot.readyAt) return { panel: 'valley', text: '收取青竹霜' }
  if (!m?.pages.length) return { panel: 'valley', text: '去青竹谷选路' }
  if (!m.dye && !m.plot) return { panel: 'valley', text: m.hasSeed ? '去灵圃种下霜竹' : '去山里采染种' }
  if (!hasThread(s)) return { panel: 'market', text: '去夜市做鱼丸' }
  if (!m.dye) return { panel: 'valley', text: '看看灵圃' }
  return { panel: 'book', text: '挑一首风铃声' }
}
