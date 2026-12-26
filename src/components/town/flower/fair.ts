import type { FairPage, FlowerFair } from '@/api/v3-town-fair'
import type { CropId } from '@/api/v3-farm'
import { pic } from '../album/pages'

export const guests = {
  gardener: '花匠青禾', herb: '采药人阿桂', painter: '小画师', boat: '摆渡婆婆', post: '小邮差',
}
export const routes = { walk: '步行看告示', exploration: '伙伴找种袋', expression: '伙伴问花色' }
export const flags = { sample: '街坊花样', foot: '古道', pet: '灵宠', cart: '驿车' }
export const spots = { bridge: '石桥头', market: '河畔夜市' }
export const arrangements = { box: '花形餐盒', stall: '摊前花饰' }
export const steps = ['选招牌', '送物资', '做花饰', '挂摊旗']
export const visitLines = {
  herb: ['阿桂把小样放进药箱，想送给隔壁新来的郎中。', '阿桂摆好晒药的竹匾，在摊前留了一片香气。'],
  painter: ['画师要带它沿河写生，画一张新明信片。', '画师拿起画笔，把这一抹颜色添在摊檐上。'],
  boat: ['婆婆把它装上小船，说过河的孩子最喜欢这个。', '婆婆系上水蓝绸带，远远就能认出这处摊头。'],
  post: ['小邮差把它塞进车筐，下一站就送到村口。', '小邮差给它盖了花戳，集市里的人都来排队。'],
} as const
export function keepsake(fair: FlowerFair, id: CropId | '') {
  return fair.choices.find(c => c.crop === id)
}
export function souvenir(page: FairPage) {
  return (page.byCar ? '驿车' : '步行') + ' · ' + spots[page.destination!] + '邮戳'
}
export function illustration(spot?: FairPage['destination']) {
  return pic(spot === 'market' ? 'town/walk/spring-night' : 'town/walk/spring-day')
}
export function customer(guest: FairPage['guest']) {
  if (guest === 'gardener' || guest === 'painter') return pic('town/album/' + (guest === 'painter' ? 'cat' : 'rabbit'))
  return pic('town/harvest/visitors', 3, 1, ['boat', 'post', 'herb'].indexOf(guest))
}

export function returnNote(fair: FlowerFair) {
  const active = fair.active
  if (active) return '接着' + steps[active.decoration ? 3 : active.destination ? 2 : 1]
  const last = fair.visits.at(-1)
  if (last?.week === fair.week) return guests[last.guest] + '来过了'
  if (fair.choices.some(c => c.fresh)) return '回头客在等你'
  return fair.choices.length ? '收一茬留种，等客来' : '借花开摊'
}
