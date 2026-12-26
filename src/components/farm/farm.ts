import type { Bed, Farm } from '@/api/v3-farm'

export const weatherNames = { sun: '晴', rain: '雨', cloud: '多云' }
export type FarmTab = 'field' | 'mix' | 'trial' | 'supper' | 'warehouse' | 'shop' | 'expand' | 'friends' | 'challenge' | 'seed-fair' | 'old-shop' | 'nursery' | 'workshop'

// 切换活动桌时接回键盘焦点。标题已在视野上半部时，不挪动整个农场。
export function focusFarmTitle(title?: HTMLElement) {
  if (!title) return
  title.focus({ preventScroll: true })
  const top = title.getBoundingClientRect().top
  if (top < parseFloat(getComputedStyle(title).scrollMarginTop) || top > window.innerHeight / 2)
    title.scrollIntoView({ block: 'start' })
}

// 按开垦顺序从中间向外生长。数字是服务端地号，扩建不挪动原有作物。
const fieldMap = [
  17, 13, 14, 15, 16, 21,
  18,  1,  2,  3, 10, 22,
  19,  4,  5,  6, 11, 23,
  20,  7,  8,  9, 12, 24,
]

// 普通升级能结转经验，只有升到上限的最后一级会截断。以服务端下一级门槛为准。
export function harvestXp(farm: Pick<Farm, 'level' | 'xp' | 'nextXp'>, amount: number) {
  if (farm.nextXp === null) return 0
  return farm.level === 49 ? Math.min(amount, farm.nextXp - farm.xp) : amount
}

export function nextExpansion(farm: Farm) {
  return farm.tiers.find(t => t.plots > farm.beds.length)
}

export function fieldLayout(plots: number, page: number | null) {
  const full = page === null
  const start = full ? 0 : page * 6
  // 分片只展示已开垦的田。开局额外展示即将开放的一排，保留适合触屏的尺寸。
  const count = full ? fieldMap.length : plots <= 9 ? 9 : Math.min(6, plots - start)
  const columns = full ? 6 : count <= 4 ? 2 : 3
  const rows = Math.ceil(count / columns)
  const unit = Math.min(32, 154 / (columns + rows))
  return Array.from({ length: count }, (_, i) => {
    const id = start + i + 1
    const pos = full ? fieldMap.indexOf(id) : i
    const col = pos % columns, row = Math.floor(pos / columns)
    const x = col - (columns - 1) / 2, y = row - (rows - 1) / 2
    return { id, style: {
      width: unit + '%', left: 50 + (x - y) * unit / 2 + '%',
      top: 50 + (x + y) * unit * .26 + '%', '--depth': row + col + 1,
    } }
  })
}

export function remaining(ms: number) {
  if (ms <= 0) return '已成熟'
  const seconds = Math.ceil(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 60) return Math.floor(minutes / 60) + '小时' + (minutes % 60 ? minutes % 60 + '分' : '')
  return (minutes ? minutes + '分' : '') + (seconds % 60 ? seconds % 60 + '秒' : '')
}
export function duration(minutes: number) {
  return minutes % 60 === 0 ? minutes / 60 + ' 小时' : minutes + ' 分钟'
}
export function stage(bed: Pick<NonNullable<Bed>, 'plantedAt' | 'readyAt'> | null | undefined, now: number) {
  if (!bed) return 'empty'
  if (now >= bed.readyAt) return 'ripe'
  const progress = (now - bed.plantedAt) / (bed.readyAt - bed.plantedAt)
  return progress < .1 ? 'seed' : progress < .48 ? 'sprout' : 'growing'
}
export function tasks(farm: Farm, now: number) {
  const beds = farm.beds
  const empty = beds.filter(b => !b).length
  const growing = beds.filter(b => b && b.readyAt > now)
  const harvest = beds.length - empty - growing.length
  return {
    empty, harvest, water: growing.filter(b => !b?.watered).length, fertilize: growing.filter(b => !b?.fertilized).length,
    next: Math.min(...growing.map(b => b!.readyAt), Infinity),
  }
}
