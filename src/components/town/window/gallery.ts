import type { Town } from '@/api/v3-town'
import { tableGuests } from '@/api/v3-harvest-tables'
import { guestIds, type Guest } from '@/api/v3-town-harvest'
import type { TrailPage } from '@/api/v3-town-trail'
import { windowPiece, type Memory, type WindowLetter, type WindowPiece, type WindowState } from '@/api/v3-town-window'
import { pic } from '../album/pages'
import { guests } from '../harvest/menu'
import { stories } from '../harvest/tables'
import { routes, scenes } from '../pond/trail'
import { places } from '../walk/guide'

export const ribbons = {
  wheat: { name: '麦穗', color: '#aa6412', line: '一缕麦香飘过田埂。' },
  wave: { name: '浪花', color: '#186576', line: '水面上还留着一圈涟漪。' },
  lantern: { name: '灯火', color: '#aa3826', line: '街边的灯笼一盏盏亮了。' },
}
export const sources = { stamp: '散步印章', supper: '渡口开饭', trail: '荷塘小路', tables: '丰收换桌' }
export const notes = { thanks: '谢谢你，陪我走过这一程。', invite: '等雪停了，来我窗前看画吧。' }
export const recipients = {
  pond: { guest: 'boat', thanks: '我把画贴在了船篷里。明早第一趟船，就能把这段好光景捎给过河的人。',
    invite: '我会来的。你听见三声橹响，就给我留一盏窗边的灯吧。' },
  delivery: { guest: 'post', thanks: '送了一冬天的信，今天才轮到我拆一封。信袋空了，心里却满满的。',
    invite: '等我送完最后一封就去。带上沿途捡的红叶，给你的画镶一道边。' },
  valley: { guest: 'herb', thanks: '我把画夹在了草药本里。下次翻到这一页，就能想起山下的烟火气。',
    invite: '说好了。我带一包晒好的桂花下山，到你窗前，正好煮两杯茶。' },
} as const

export function memories(town: Town, show: WindowState, pages: TrailPage[]): Memory[] {
  const stamps = (town.stamps ?? []).map(s => ({ piece: windowPiece('stamp-' + s.stop), fromDay: s.day }))
  const suppers = show.suppers.map(piece => ({ piece, fromDay: '' }))
  const trails = pages.map(p => ({
    piece: windowPiece('trail-' + p.story + '-' + p.route + (p.petName ? '-pet' : '-walk')),
    fromDay: new Date(p.at + 8 * 3600000).toISOString().slice(0, 10),
  }))
  const seats = (town.harvest?.tables?.memories ?? []).map(m => ({
    piece: windowPiece('tables-' + m.story + '-' + m.orders[0]!.guest), fromDay: m.day,
  }))
  return [...stamps.reverse(), ...suppers, ...trails.reverse(), ...seats.reverse()]
}
export function caption(p: WindowPiece) {
  switch (p.source) {
    case 'stamp': return { title: places[p.stop].name, detail: '散步纪念章' }
    case 'supper': return { title: p.route === 'takeout' ? '外带小摊' : '河边长桌', detail: '第 ' + p.round + ' 茬菜单' }
    case 'trail': return { title: scenes[p.story].title, detail: routes[p.route].name + (p.pet ? ' · 伙伴同行' : ' · 步行') }
    case 'tables': return { title: stories[p.story].title, detail: '先招待' + guests[p.guest].short }
  }
}
// 手机上的原生选择器也要能区分步行、同行和首桌，完整名称放在下方。
export function shortTitle(p: WindowPiece) {
  if (p.source === 'trail') {
    const title = { basket: '菜篮', letter: '书信', rain: '避雨' }[p.story]
    return [title, p.route === 'ask' ? '打听' : '追踪', p.pet ? '同行' : '步行'].join('·')
  }
  if (p.source === 'tables') return stories[p.story].title + '·' + guests[p.guest].short
  return caption(p).title
}

export const author = (letter: WindowLetter) => guests[recipients[letter.end].guest].name
export const letterPath = (letter: WindowLetter, separator = ' → ') => letter.steps.map(stop => places[stop].name).join(separator)
export const reply = (letter: WindowLetter) => recipients[letter.end][letter.note]
export const visitor = (guest: Guest) => pic('town/harvest/visitors', 3, 1, guestIds.indexOf(guest))
export function tablePair(p: Extract<WindowPiece, { source: 'tables' }>) {
  return [visitor(p.guest), visitor(tableGuests[p.story].find(g => g !== p.guest)!)]
}
