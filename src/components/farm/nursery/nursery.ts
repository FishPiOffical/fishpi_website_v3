import type { Crop, CropId, Farm } from '@/api/v3-farm'
import type { Line, Material, Nursery, Place } from '@/api/v3-farm-nursery'

export const crafts: Record<Material, string> = { lettuce: '田园野餐篮', berry: '初雪莓糕', sunflower: '夕照葵花环' }
export const displayPlaces: Record<Place, string> = { yard: '小院', stall: '夜市摊位', ferry: '渡口' }
export const rankLabels = ['普通土', '沃', '红', '黑']

export function strainName(c: Crop, mode?: string) {
  if (!c.line || !mode) return c.name
  return mode === 'trial' ? c.name + ' · 试育中' : c.line.variant + (mode === 'grow' ? ' · 复种中' : '')
}

export function progressText(l: Line) {
  if (l.grown === 2) return l.fresh ? '本周已收' : '已留种'
  if (l.found) return '复种 ' + l.grown + '/2'
  if (l.tries) return '已试 ' + l.tries + '/4'
  return l.unlocked ? '待发现' : '待解锁'
}

export function unlockedHint(c: Crop, plots: number) {
  if (c.plots > plots) return c.plots + ' 块地开放'
  return c.unlocked ? '' : '先留一种' + c.line?.family + '变种'
}

// 仅用于田地高亮和预览。邻居由全场地号决定，翻页时不根据屏幕上的位置重排。
export function matches(farm: Farm, l: Line, i: number) {
  const s = farm.nursery?.soil[i]
  if (!s) return false
  if (l.tries || l.found) return true
  return l.adjacent ? s.neighbors.some(n => farm.beds[n - 1]?.crop === l.partner) : s.previous === l.partner
}

export function openSpots(farm: Farm, l: Line) {
  const n = farm.nursery
  if (!n || !l.unlocked) return []
  return n.soil.flatMap((s, i) => !farm.beds[i] && (l.grown === 2 || (s.rank >= l.soil && matches(farm, l, i))) ? [i + 1] : [])
}

export function busy(n: Nursery, l: Line) {
  if (l.grown === 2) return ''
  if (n.growing.includes(l.crop)) return '这个品种正在培育'
  return n.growing.length >= n.slots ? '育种位已满，先收获正在培育的作物' : ''
}

export function suggested(farm: Farm, plot: number) {
  const n = farm.nursery
  if (!n) return
  const candidates = n.lines.filter(l => !l.fresh && l.grown !== 2 && l.unlocked && !busy(n, l))
  const weight = (l: Line) => l.found ? 0 : l.tries ? 1 : l.crop === 'lettuce' ? 2 : 3
  return candidates.sort((a, b) => weight(a) - weight(b)).find(l => {
    const spots = openSpots(farm, l)
    return plot ? spots.includes(plot) : spots.length
  })
}

export function choosePlot(farm: Farm, crop: CropId, selected: number) {
  if (selected) return selected
  const growing = farm.beds.findIndex(b => b?.crop === crop && b.strain)
  if (growing >= 0) return growing + 1
  const line = farm.nursery?.lines.find(l => l.crop === crop)
  const spots = line && openSpots(farm, line)
  if (spots?.length) return spots[0]!
  const soil = farm.nursery?.soil
  // 重进手记时优先找回还没收的前茬，避免重复消耗种子。
  if (line && !line.tries && !line.adjacent) {
    const before = farm.beds.findIndex(b => b?.crop === line.partner)
    if (before >= 0) return before + 1
  }
  const ready = soil?.findIndex((s, i) => !farm.beds[i] && (!s.need || s.rank && line && matches(farm, line, i)))
  if (ready != null && ready >= 0) return ready + 1
  return Math.max(1, farm.beds.findIndex(b => !b) + 1)
}
