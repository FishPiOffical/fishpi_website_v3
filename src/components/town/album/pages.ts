import { albumRecipes, harvestRecipe, type Album, type Arrangement } from '@/api/v3-town-album'
import { townStops, type Town } from '@/api/v3-town'
import type { Pond } from '@/api/v3-town-pond'
import { guestIds } from '@/api/v3-town-harvest'
import { guests, plate } from '../harvest/menu'
import { greetings, lamps } from '../pond/pond'
import { menu, routes } from '../town'
import { places } from '../walk/guide'

export const chapters = ['winter', 'spring', 'summer', 'autumn', 'seal'] as const
export type Chapter = typeof chapters[number]
export const seasons = ['spring', 'summer', 'autumn'] as const
export type Season = typeof seasons[number]
export const tabs = { winter: '冬景', spring: '春页', summer: '夏页', autumn: '秋页', seal: '落款' }
export const paper = {
  spring: { title: '青竹谷', subtitle: '挑一张山里的画页', place: 'valley', link: '去青竹谷', hint: '走完一条山路，就能带回画页。' },
  summer: { title: '池塘来信', subtitle: '选一盏漂过池塘的灯', place: 'pond', link: '去池塘', hint: '放一盏灯，或和朋友互送祝福。' },
  autumn: { title: '河畔夜市', subtitle: '记下一道拿手菜', place: 'harvest', link: '去丰收夜市', hint: '在夜市招待客人，就能留下菜谱。' },
} as const
export const figures = { rabbit: '围巾雪兔', cat: '橘子雪猫', bird: '松帽雪雀' }
export const seats = { pond: '池边', yard: '院中', window: '窗下' }
export const messages = { home: '总有一盏灯，等你回家。', bloom: '等春天，再一起去看花。', friends: '明年，也一起逛小镇吧。' }
export const stampName = (s: NonNullable<Album['stamp']>) => places[s.stop].name
export const chinaDay = (at: number) => new Date(at + 28800000).toISOString().slice(0, 10)
export const dateLabel = (date: string) => date.replaceAll('-', ' · ')
export const lampKey = (s: NonNullable<Album['summer']>) => s.lamp + ':' + s.at

export function pondPages(pond: Pond): NonNullable<Album['summer']>[] {
  const pages: NonNullable<Album['summer']>[] = []
  for (const l of pond.lamps) pages.push({ lamp: `${l.color}-${l.car ? 'cart' : 'foot'}`, at: l.at, wish: '' })
  for (const m of pond.memories) pages.push({ lamp: `${m.color}-${m.role}`, at: m.at, wish: m.wish })
  return pages.sort((a, b) => b.at - a.at)
}

// 图片一律使用站内素材。坐标相对 3:2 的相纸，预览、缩略图和导出共用同一份构图。
export type Picture = { src: string; preview?: string; columns: number; rows: number; index: number }
export const pic = (src: string, columns = 1, rows = 1, index = 0): Picture => ({ src: '/images/' + src + '.webp', columns, rows, index })
export const snowPic = (friend: Album['snow']): Picture => ({
  ...pic('town/album/' + friend), preview: '/images/town/album/' + friend + '-small.webp',
})
export const sealPic = (stamp: NonNullable<Album['stamp']>) => pic('town/walk/seals', 3, 2, townStops.indexOf(stamp.stop))
export function spriteStyle(p: Picture) {
  const x = (p.index % p.columns) / Math.max(1, p.columns - 1)
  const y = Math.floor(p.index / p.columns) / Math.max(1, p.rows - 1)
  return {
    backgroundImage: p.preview ? `image-set(url("${p.preview}") 1x, url("${p.src}") 2x)` : `url("${p.src}")`,
    backgroundSize: p.columns * 100 + '% ' + p.rows * 100 + '%',
    backgroundPosition: x * 100 + '% ' + y * 100 + '%',
  }
}

function piece(image: Picture, x: number, y: number, width: number, ratio = 1) {
  return { image, x, y, width, height: width * 1.5 / ratio }
}
export type Photo = {
  title: string; line: string; day: string | null; image: Picture; layers: ReturnType<typeof piece>[]
}

export function cover(a: Arrangement): Photo {
  const [x, y] = { pond: [0.375, 0.854], yard: [0.515, 0.91], window: [0.65, 0.79] }[a.seat]
  return {
    title: figures[a.snow], line: messages[a.note], day: null, image: pic('town/album/snow'),
    layers: [piece(snowPic(a.snow), x, y, 0.218)],
  }
}
function springPhoto(p: NonNullable<Album['spring']>): Photo {
  const route = routes[p.route]
  return { title: route.name, line: route.sound + '，' + route.hint + '。', day: p.day, image: pic('cultivation/page-0-' + p.route), layers: [] }
}
function summerPhoto(p: NonNullable<Album['summer']>): Photo {
  const color = p.lamp.startsWith('moon') ? 'moon' : 'sun'
  const detail = p.wish ? (p.lamp.endsWith('guest') ? '送出' : '收到') + '祝福「' + greetings[p.wish] + '」'
    : p.lamp.endsWith('cart') ? '灯船旁的驿车合影' : '手写路牌，沿溪向南，过桥便是家。'
  return {
    title: lamps[color], line: detail, day: chinaDay(p.at), image: pic('town/pond'),
    layers: [piece(pic('town/boats', 2, 2, color === 'moon' ? 2 : 3), 0.52, 0.79, 0.31)],
  }
}
function autumnPhoto(p: NonNullable<Album['autumn']>): Photo {
  const r = albumRecipes.find(item => item.id === p.recipe)!
  if (r.type === 'harvest' && p.guest) {
    const dish = plate(r.dish, r.crop)
    return {
      title: dish.name, line: guests[p.guest].name + '说，' + guests[p.guest].thanks, day: p.day,
      image: pic('town/harvest/night'), layers: [
        piece(pic('town/harvest/plates', 4, 3, dish.row * 4 + dish.col), 0.353, 0.583, 0.152),
        piece(pic('town/harvest/visitors', 3, 1, guestIds.indexOf(p.guest)), 0.743, 0.957, 0.222, 0.5),
      ],
    }
  }
  if (r.type === 'harvest') throw new Error('菜谱缺少来客')
  const image = r.dish === 'clear-cup' ? 'clear-cup-fishpi' : r.dish
  return {
    title: menu[r.dish].name, line: r.type === 'joint' ? '和搭子一起做的 ' + p.stars + ' 星联名菜' : '独自掌勺，招待' + menu[r.dish].guest,
    day: null, image: pic('partners/night-market/stall'),
    layers: [piece(pic('partners/night-market/' + image), 0.58, 0.91, 0.35)],
  }
}

export function photo(a: Arrangement, page: Chapter) {
  if (page === 'spring') return a.spring && springPhoto(a.spring)
  if (page === 'summer') return a.summer && summerPhoto(a.summer)
  if (page === 'autumn') return a.autumn && autumnPhoto(a.autumn)
  return cover(a)
}

type Choice = { id: string; title: string; detail: string; icon: Picture; change: Partial<Arrangement> }
export function choices(s: Town, page: Season, lamps: NonNullable<Album['summer']>[]): Choice[] {
  if (page === 'spring') return (s.mountain?.pages ?? []).map(p => {
    const spring = { route: p.route, day: p.completedAt ? chinaDay(p.completedAt) : null }
    return { id: p.route, title: routes[p.route].name, detail: routes[p.route].sound, icon: springPhoto(spring).image, change: { spring } }
  })
  if (page === 'summer') {
    // 同一种灯后来的祝福可能已变。原册上的那一盏仍能沿用，按编号和实际时间区分。
    const saved = s.album?.summer
    const options = saved && !lamps.some(l => lampKey(l) === lampKey(saved)) ? [saved, ...lamps] : lamps
    return options.map(summer => {
      const frame = summerPhoto(summer)
      const old = saved && lampKey(saved) === lampKey(summer)
      return { id: lampKey(summer), title: frame.title + (old ? ' · 原册' : ''), detail: frame.line,
        icon: frame.layers[0].image, change: { summer } }
    })
  }
  const dishes: NonNullable<Album['autumn']>[] = []
  for (const p of s.harvest?.pages ?? []) dishes.push({ recipe: harvestRecipe(p.dish, p.crop), stars: 0, day: p.day, guest: p.guest })
  for (const dish of s.recipes) dishes.push({ recipe: 'solo-' + dish, stars: 0, day: null, guest: '' })
  for (const r of s.market.recipes) dishes.push({ recipe: 'joint-' + r.dish, stars: r.stars, day: null, guest: '' })
  return dishes.map(autumn => {
    const frame = autumnPhoto(autumn)
    return { id: autumn.recipe, title: frame.title, detail: autumn.guest ? guests[autumn.guest].name
      : autumn.stars ? '联名 · ' + autumn.stars + ' 星' : '独自掌勺', icon: frame.layers[0].image, change: { autumn } }
  })
}

export function selected(a: Arrangement, page: Season) {
  if (page === 'spring') return a.spring?.route
  if (page === 'summer') return a.summer && lampKey(a.summer)
  return a.autumn?.recipe
}
