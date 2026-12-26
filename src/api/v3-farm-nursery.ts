import { count, flag, invalid, label, list, option, row } from './town-game'
import { allCropIds, type CropId } from './v3-farm-mix'
import { farmDay } from './v3-farm-trial'

export const families = ['叶菜', '根茎', '瓜菜', '粮豆', '水果', '花卉', '香草', '水生'] as const
export const soils = ['普通土', '沃土', '红土', '黑土'] as const
export const materials = ['lettuce', 'berry', 'sunflower'] as const
export const places = ['yard', 'stall', 'ferry'] as const
export type Material = typeof materials[number]
export type Place = typeof places[number]
export type Family = typeof families[number]

function unique<T>(values: T[]) {
  return new Set(values).size === values.length ? values : invalid()
}

export function readWorkshop(value: unknown) {
  const w = row(value)
  const made = unique(list(w.made, materials.length).map(c => option(c, materials)))
  const placed: Partial<Record<Place, Material>> = {}
  for (const [key, id] of Object.entries(row(w.placed))) placed[option(key, places)] = option(id, made)
  unique(Object.values(placed))
  return { made, placed, windmill: option(w.windmill, ['', ...allCropIds]) }
}

export function monday(value: unknown) {
  const day = farmDay(value)
  return new Date(day).getUTCDay() === 1 ? day : invalid()
}

function readLine(value: unknown) {
  const r = row(value)
  const crop = option(r.crop, allCropIds)
  const partner = option(r.partner, allCropIds)
  const grade = count(r.grade, 1, 5)
  const soil = count(r.soil, 1, 3)
  const unlocked = flag(r.unlocked)
  const found = flag(r.found)
  const tries = count(r.tries, found ? 1 : 0, found ? 4 : 3)
  const grown = count(r.grown, 0, found ? 2 : 0)
  const fresh = flag(r.fresh)
  if (partner === crop || soil !== Math.ceil(grade / 2) || (!unlocked && tries)
      || (fresh && grown !== 2) || (crop === 'lettuce' && tries !== Number(found))) return invalid()
  return { crop, partner, grade, soil, unlocked, found, tries, grown, fresh,
    variant: label(r.variant), use: label(r.use), family: option(r.family, families),
    season: option(r.season, ['春', '夏', '秋', '冬']), adjacent: flag(r.adjacent) }
}

export type Line = ReturnType<typeof readLine>
type Bed = { crop: CropId; strain?: 'trial' | 'grow' | 'stable' } | null

export function readNursery(data: Record<string, unknown>, beds: Bed[]) {
  const plots = beds.length
  const size = allCropIds.length
  const lines = list(data.lines, size, size).map(readLine)
  unique(lines.map(l => l.crop))
  for (const family of families) {
    if (lines.filter(l => l.family === family).map(l => l.grade).sort().join('') !== '112345') return invalid()
  }
  const available = lines.filter(l => l.unlocked).map(l => l.crop)
  const stable = lines.filter(l => l.grown === 2).map(l => l.crop)
  const workshop = readWorkshop(data.workshop)
  if (workshop.made.some(id => !stable.includes(id))
      || (workshop.windmill && (plots < 24 || !stable.includes(workshop.windmill)))) return invalid()
  const soil = list(data.soil, plots, plots).map((item, i) => {
    const s = row(item)
    const neighbors = unique(list(s.neighbors, 4, 1).map(n => count(n, 1, plots)))
    const rank = count(s.rank, 0, 3)
    const cost = count(s.cost, 0, 12)
    const sign = option(s.sign, ['', ...stable])
    if (neighbors.includes(i + 1) || (sign && rank !== 3)
        || (rank ? cost !== [0, 6, 12, 0][rank] : cost !== 0 && cost !== 2)) return invalid()
    return { rank, cost, sign, neighbors, days: count(s.days, 0, 18), kinds: count(s.kinds, 0, 6),
      need: s.need === '' ? '' : label(s.need), previous: option(s.previous, ['', ...available]) }
  })
  if (soil.some((s, i) => s.neighbors.some(n => !soil[n - 1]!.neighbors.includes(i + 1)))) return invalid()
  const slots = count(data.slots, 1, 2)
  const growing: CropId[] = []
  beds.forEach((bed, i) => {
    if (!bed?.strain) return
    const line = lines.find(l => l.crop === bed.crop)!
    if (bed.strain !== (line.grown === 2 ? 'stable' : line.found ? 'grow' : 'trial')) invalid()
    if (bed.strain === 'stable') return
    if (soil[i]!.rank < line.soil) invalid()
    growing.push(bed.crop)
  })
  if (slots !== (plots >= 12 ? 2 : 1) || unique(growing).length > slots) return invalid()
  return { version: count(data.version, 1, 1), week: monday(data.week), lines, slots, soil, workshop, growing }
}
export type Nursery = ReturnType<typeof readNursery>
