import { ApiError } from './http'

interface Priced { id: string; name: string; price: number }
export interface GardenSect {
  guild: { id: string; name: string; theme: number; members: number } | null
  total: number
  mine: number
  title: string
  projects: Priced[]
}
export type GarageSlot = 'plate' | 'backdrop' | 'trail' | 'car'
export interface GardenGarage {
  joined: boolean
  catalog: (Priced & { slot: GarageSlot })[]
  owned: string[]
  equipped: Partial<Record<GarageSlot, string>>
  plate: string
}

function invalid(): never { throw new ApiError('游园展示数据不完整，请刷新', 502, 'invalid_response') }
function obj(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid()
}
function str(value: unknown) { return typeof value === 'string' && value.length <= 64 ? value : invalid() }
function num(value: unknown, min = 0) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : invalid()
}
function slot(value: unknown): GarageSlot {
  return value === 'plate' || value === 'backdrop' || value === 'trail' || value === 'car' ? value : invalid()
}
function prices<T extends Priced>(value: unknown, read: (row: Record<string, unknown>, item: Priced) => T): T[] {
  if (!Array.isArray(value) || !value.length || value.length > 64) return invalid()
  const seen = new Set<string>()
  return value.map(entry => {
    const row = obj(entry), id = str(row.id), name = str(row.name)
    if (!/^[a-z-]{1,12}$/.test(id) || seen.has(id) || !name.trim()) return invalid()
    seen.add(id)
    return read(row, { id, name, price: num(row.price, 1) })
  })
}

export function decodeSect(value: unknown): GardenSect {
  const row = obj(value), raw = row.guild === null ? null : obj(row.guild)
  const guild = raw && { id: str(raw.id), name: str(raw.name), theme: num(raw.theme), members: num(raw.members, 1) }
  const projects = prices(row.projects, (_, item) => item)
  const total = num(row.total), mine = num(row.mine), title = str(row.title)
  if (guild && (!/^[1-9]\d{0,18}$/.test(guild.id) || !guild.name.trim() || guild.theme > 2)) return invalid()
  const goal = projects.reduce((sum, item) => sum + item.price, 0)
  if (!Number.isSafeInteger(goal) || total > goal || mine > total || !guild && (total || title)) return invalid()
  return { guild, total, mine, title, projects }
}

export function decodeGarage(value: unknown): GardenGarage {
  const row = obj(value), plate = str(row.plate)
  if (typeof row.joined !== 'boolean' || !Array.isArray(row.owned)) return invalid()
  const catalog = prices(row.catalog, (entry, item) => ({ ...item, slot: slot(entry.slot) }))
  const owned = row.owned.map(str)
  if (new Set(owned).size !== owned.length || owned.some(id => !catalog.some(item => item.id === id))) return invalid()
  const equipped: GardenGarage['equipped'] = {}
  for (const [key, id] of Object.entries(obj(row.equipped))) {
    if (!owned.includes(str(id)) || !catalog.some(item => item.id === id && item.slot === key)) return invalid()
    equipped[slot(key)] = str(id)
  }
  if (plate && (!owned.includes('custom') || !/^[A-Z0-9]{3,6}$/.test(plate)) || equipped.plate === 'custom' && !plate) return invalid()
  return { joined: row.joined, catalog, owned, equipped, plate }
}

// 宗门累计值转换为每期独立进度。只对未完成的第一期开放捐献。
export function sectStages(data: GardenSect) {
  let start = 0
  return data.projects.map(project => {
    const paid = Math.max(0, Math.min(project.price, data.total - start))
    const current = data.total >= start && paid < project.price
    start += project.price
    return { ...project, paid, current, remaining: project.price - paid }
  })
}
