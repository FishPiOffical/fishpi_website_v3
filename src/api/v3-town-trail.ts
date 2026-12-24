import { count, flag, invalid, label, list, option, row } from './town-game'

export const trailStories = ['basket', 'letter', 'rain'] as const
export const trailRoutes = ['track', 'ask'] as const
export const trailSpots = ['mill', 'bridge', 'willow', 'market', 'pier', 'lotus'] as const
export type TrailStory = typeof trailStories[number]
export type TrailRoute = typeof trailRoutes[number]
export type TrailSpot = typeof trailSpots[number]

function petId(value: unknown) {
  const id = label(value, 19)
  return /^[1-9][0-9]{0,18}$/.test(id) ? id : invalid()
}

function companion(value: unknown) {
  if (value === null) return null
  const pet = row(value)
  return {
    id: petId(pet.id), name: label(pet.name), species: label(pet.species, 32),
    busy: flag(pet.busy), exploration: flag(pet.exploration), expression: flag(pet.expression), seat: flag(pet.seat),
  }
}
export type TrailPet = NonNullable<ReturnType<typeof companion>>

export function canJoin(pet: TrailPet | null, route: TrailRoute) {
  return !!pet && !pet.busy && (route === 'track' ? pet.exploration : pet.expression)
}

function journey(data: Record<string, unknown>, finished: boolean) {
  const steps = list(data.steps, finished ? 3 : 2, finished ? 3 : 0).map(s => option(s, trailSpots))
  if (new Set(steps).size !== steps.length) return invalid()
  return { story: option(data.story, trailStories), route: option(data.route, trailRoutes), steps }
}

function current(value: unknown, pet: TrailPet | null) {
  if (value === null) return null
  const run = row(value)
  const path = journey(run, false)
  const id = run.petId === '' ? '' : petId(run.petId)
  const miss = option(run.miss, ['', ...trailSpots])
  const clue = run.clue === null ? null : label(run.clue)
  const hint = run.hint === '' ? '' : label(run.hint)
  const available = !id || (pet?.id === id && canJoin(pet, path.route))
  if (available !== !!clue || !!hint !== (!!miss && available) || (miss && path.steps.includes(miss))) return invalid()
  return { ...path, petId: id, miss, clue, hint }
}

export function decodeTrail(value: unknown) {
  const trail = row(value)
  const pet = companion(trail.pet)
  const active = current(trail.active, pet)
  const pages = list(trail.pages, 12).map(value => {
    const page = row(value)
    return { ...journey(page, true), at: count(page.at, 1), petName: page.petName === '' ? '' : label(page.petName) }
  })
  const keys = pages.map(p => p.story + '/' + p.route + '/' + !!p.petName)
  if (new Set(keys).size !== pages.length || (pet?.seat && !pages.some(p => p.petName))) return invalid()
  // 页按最近一次完成排序，重走第一段后它也可能在最后。只检查前置故事是否实际存在。
  const done = new Set(pages.map(p => p.story))
  for (const story of trailStories) {
    const previous = trailStories[trailStories.indexOf(story) - 1]
    if ((story === active?.story || done.has(story)) && previous && !done.has(previous)) return invalid()
  }
  return { pet, active, pages }
}

export type Trail = ReturnType<typeof decodeTrail>
export type TrailPage = Trail['pages'][number]
