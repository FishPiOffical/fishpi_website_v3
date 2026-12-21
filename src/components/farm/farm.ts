import type { Bed, Farm } from '@/api/v3-farm'

export const weatherNames = { sun: '晴', rain: '雨', cloud: '多云' }
export type FarmTab = 'field' | 'warehouse' | 'shop' | 'expand' | 'friends'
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
export function stage(bed: Bed, now: number) {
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
