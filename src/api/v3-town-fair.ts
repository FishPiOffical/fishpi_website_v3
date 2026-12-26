import { flag, invalid, label, list, option, row } from './town-game'
import { allCropIds, type CropId } from './v3-farm-mix'
import { farmDay } from './v3-farm-trial'
import { monday } from './v3-farm-nursery'
import { readShiftSource } from './v3-town-shift'
import { valleyRoutes } from './town-catalog'

const skills = ['exploration', 'expression'] as const
const guests = ['herb', 'painter', 'boat', 'post'] as const

function run(v: unknown, stable: CropId[]) {
  const r = row(v)
  const crop = option(r.crop, ['', ...stable])
  const guest = option(r.guest, ['gardener', ...guests])
  const fresh = flag(r.fresh)
  const route = option(r.route, ['walk', ...skills])
  const destination = r.destination === undefined ? null : option(r.destination, ['bridge', 'market'])
  const decoration = r.decoration === undefined ? null : option(r.decoration, ['box', 'stall'])
  if ((!!crop === (guest === 'gardener')) || (!crop && fresh) || (decoration && !destination)
      || !!destination !== ('byCar' in r) || !!decoration !== ('source' in r)) return invalid()
  return { crop, guest, fresh, route, destination, decoration,
    byCar: destination ? flag(r.byCar) : null,
    source: decoration && r.source !== null ? readShiftSource(r.source) : null }
}

export function readFair(value: unknown, goods: CropId[], today: string) {
  const f = row(value)
  const week = monday(f.week)
  const choices = list(f.choices, allCropIds.length).map(item => {
    const c = row(item)
    return { crop: option(c.crop, goods), variant: label(c.variant), use: label(c.use), fresh: flag(c.fresh) }
  })
  const stable = choices.map(s => s.crop)
  const routes = list(f.skills, 2).map(skill => option(skill, skills))
  if (new Set(stable).size !== stable.length || new Set(routes).size !== routes.length
      || today < week || Date.parse(today) - Date.parse(week) >= 7 * 86400000) return invalid()
  const pages = list(f.pages, 12).map(item => {
    const p = row(item)
    const values = run(p, stable)
    const day = farmDay(p.day)
    if (!values.destination || !values.decoration || day > today) return invalid()
    return { ...values, day, motif: option(p.motif, ['sample', ...valleyRoutes]), dye: flag(p.dye) }
  })
  const visits = list(f.visits, 12).map(item => {
    const v = row(item)
    const day = farmDay(v.day)
    const start = monday(v.week)
    if (start > day || day > today || Date.parse(day) - Date.parse(start) >= 7 * 86400000) return invalid()
    return { week: start, day, crop: option(v.crop, stable), style: option(v.style, ['display', 'carry']), guest: option(v.guest, guests) }
  })
  if (visits.some((v, i) => i && v.week <= visits[i - 1]!.week)) return invalid()
  return { active: f.active === null ? null : run(f.active, stable), week, pages, visits, choices, skills: routes }
}

export type FlowerFair = ReturnType<typeof readFair>
export type FairPage = FlowerFair['pages'][number]
export type FairChoice = FlowerFair['choices'][number]
