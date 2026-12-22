import { townStops, type Town, type TownStop } from '@/api/v3-town'
import { guestReady } from '@/api/v3-town-harvest'
import { farmNote, petNote, tripNote } from '../town'
import { distance, doors, square, type Point } from './paths'

export const seasons = { 春: 'spring', 夏: 'summer', 秋: 'autumn', 冬: 'winter' } as const
export function landscape(season: Town['season'], night: boolean) {
  return '/images/town/walk/' + seasons[season] + (night ? '-night.webp' : '-day.webp')
}

// 路牌标在屋顶或树梢，走到的落脚点在门前。每个入口都能独立使用。
export const places = {
  home: { name: '桃花小院', x: 244, y: 544, line: '推开木门，桃树下的小桌正好够两个人坐。', enter: '进小院', extra: '宠物家园', path: '/pets' },
  farm: { name: '溪畔农场', x: 222, y: 199, line: '水车数着圈，地里的小葱又长高了一截。', enter: '进农场', extra: '去仓库', path: '/farm' },
  valley: { name: '青竹谷', x: 609, y: 117, line: '走过这道山门，就能听见竹叶沙沙响。', enter: '进山谷', extra: '灵宠修仙', path: '/cultivation' },
  pond: { name: '荷花渡口', x: 763, y: 939, line: '岸边系着一条小船，等一封顺流而来的信。', enter: '池塘来信', extra: '渡口共建', path: '' },
  delivery: { name: '溪畔驿站', x: 1185, y: 128, line: '伙计在给车轮上油，下一趟正好捎上你的菜。', enter: '进驿站', extra: '我的车库', path: '/parking' },
  market: { name: '河畔夜市', x: 1271, y: 529, line: '揭开蒸笼，热气裹着鱼丸的鲜味飘过整条街。', enter: '逛夜市', extra: '搭子街', path: '/partners' },
} as const

export function stopAt(p: Point) {
  return townStops.find(stop => distance(doors[stop], p) <= 62)
}

// 点屋顶、车棚或船也能带路。路口、桥面和岸边保留自由落脚。
const buildings: Record<TownStop, [number, number, number, number]> = {
  home: [106, 495, 415, 771], farm: [100, 58, 435, 307], valley: [477, 85, 736, 244],
  pond: [539, 810, 838, 883], delivery: [1018, 52, 1323, 273], market: [1050, 493, 1446, 671],
}
export function buildingAt(p: Point) {
  return townStops.find(stop => {
    const [x, y, right, bottom] = buildings[stop]
    return p.x >= x && p.y >= y && p.x <= right && p.y <= bottom
  })
}
export function landmark(p: Point) {
  if (distance(square, p) < 81) return '桥头广场'
  if (p.x > 775 && p.x < 978 && p.y < 370) return '上游石桥'
  if (p.x > 775 && p.x < 1017 && p.y > 683) return '下游石桥'
  return '溪边小路'
}

export function nearbyNote(stop: TownStop, s: Town, now: number) {
  switch (stop) {
    case 'home': return petNote(s.pet, now)
    case 'farm': return farmNote(s.farm, now)
    case 'valley': return s.mountain?.plot && s.mountain.plot.readyAt <= now ? '灵圃可收获'
      : s.mountain ? '已收 ' + s.mountain.pages.length + ' 张画页' : '初入仙途'
    case 'pond': return '放灯船 · 访好友'
    case 'delivery': return tripNote(s, now)
    case 'market':
      if (s.market.order) return '有搭子客单'
      return guestReady(s.harvest, now) ? '餐车有客人' : '已学 ' + s.recipes.length + ' 道练习菜'
  }
}

export function walkLink(stop: TownStop, warehouse = false) {
  return {
    path: places[stop].path,
    query: { from: 'town', back: 'walk', stop, tab: warehouse ? 'warehouse' : undefined },
  }
}
