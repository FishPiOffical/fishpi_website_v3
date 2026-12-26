import { count, invalid, label, list, option, row } from './town-game'
import { dishes } from './town-catalog'
import { guestIds, dishIds } from './v3-town-harvest'
import { farmDay } from './v3-farm-trial'

const leads = ['listen', 'cook'] as const
export type ShiftLead = typeof leads[number]
export const arrangements = ['012', '021', '102', '120', '201', '210'] as const
export type ShiftClue = { kind: 'with' | 'without' | 'left' | 'near'; a: number; b: number }

export function fitsClue(slots: string, { kind, a, b }: ShiftClue) {
  switch (kind) {
    case 'with': return slots[a] === String(b)
    case 'without': return slots[a] !== String(b)
    case 'left': return slots.indexOf(String(a)) < slots.indexOf(String(b))
    case 'near': return Math.abs(slots.indexOf(String(a)) - slots.indexOf(String(b))) === 1
  }
}

export function swapPlaces(slots: string, a: number, b: number) {
  const items = Array.from(slots)
  ;[items[a], items[b]] = [items[b]!, items[a]!]
  return items.join('')
}

function solutions(clues: ShiftClue[]) {
  return arrangements.filter(slots => clues.every(clue => fitsClue(slots, clue)))
}

// 只提示下一对可以交换的位置。排序、交班和出餐均由玩家操作。
export function nextSwap(slots: string, clues: ShiftClue[]) {
  const answer = solutions(clues)[0]
  if (!answer || !arrangements.some(a => a === slots) || slots === answer) return
  const a = Array.from(slots).findIndex((s, i) => s !== answer[i])
  return [a, slots.indexOf(answer[a]!)] as const
}

export function readShiftSource(value: unknown) {
  const s = row(value)
  return { role: option(s.role, ['runner', 'cook']), dish: option(s.dish, dishes), stars: count(s.stars, 1, 3) }
}

function board(value: unknown, passed: boolean) {
  const v = row(value)
  const layout = option(v.layout, arrangements)
  const length = passed ? 3 : 2
  const clues = list(v.clues, length, length).map(item => {
    const c = row(item)
    const kind = passed ? option(c.kind, ['without', 'left', 'near']) : option(c.kind, ['with', 'without'])
    return { kind, a: count(c.a, 0, 2), b: count(c.b, 0, 2) }
  })
  const answers = solutions(clues)
  if (answers.length !== 1 || answers[0] === layout) return invalid()
  return { layout, clues }
}

function shift(value: unknown) {
  const s = row(value)
  const lead = option(s.lead, leads)
  const pick = lead === 'listen' ? option(s.pick, guestIds) : option(s.pick, dishes)
  const origin = s.source === null ? null : readShiftSource(s.source)
  const first = s.first === null ? null : option(s.first, arrangements)
  const current = board(s.board, !!first)
  // 搭子成果只认开摊时核实的那道主菜，之后的换班不能被另一张新单替代。
  if (origin) {
    const main = lead === 'cook' ? pick : dishes[Number((first ?? solutions(current.clues)[0]!)[0])]
    if (main !== origin.dish) return invalid()
  }
  return { lead, pick, source: origin, first, board: current }
}

function unique(keys: string[]) {
  if (new Set(keys).size !== keys.length) return invalid()
}

export function readShift(value: unknown, today: string) {
  if (value === undefined) return undefined
  const s = row(value)
  const offers = list(s.offers, 3).map(v => {
    const ticket = label(row(v).ticket, 19)
    return /^[0-9]+$/.test(ticket) ? { ...readShiftSource(v), ticket } : invalid()
  })
  unique(offers.map(o => o.dish))
  unique(offers.map(o => o.ticket))
  const seals = list(s.seals, 6).map(readShiftSource)
  unique(seals.map(item => item.role + '/' + item.dish))
  const pages = list(s.pages, 9).map(v => {
    const p = row(v)
    const dish = option(p.dish, dishes)
    const day = farmDay(p.day)
    const origin = p.source === null ? null : readShiftSource(p.source)
    if (day > today || (origin && (origin.dish !== dish ||
      !seals.some(item => item.role === origin.role && item.dish === dish)))) return invalid()
    return { dish, day, source: origin, lead: option(p.lead, leads), side: option(p.side, dishIds), guest: option(p.guest, guestIds) }
  })
  unique(pages.map(p => p.dish + '/' + p.side))
  return { offers, seals, pages, active: s.active === null ? null : shift(s.active) }
}

export type TownShift = NonNullable<ReturnType<typeof readShift>>
export type ActiveShift = NonNullable<TownShift['active']>
export type ShiftPage = TownShift['pages'][number]
export type ShiftOffer = TownShift['offers'][number]
