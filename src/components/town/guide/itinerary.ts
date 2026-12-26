import { townStops } from '@/api/town-catalog'
import type { TownStop, ValleyRoute } from '@/api/v3-town'
import type { GuideStops, GuideTone } from '@/api/v3-town-guide'
import { doors, pathTo, square, type Point } from '../walk/paths'
import { landmark } from '../walk/guide'

export const walks = ['同岸散步', '上游石桥', '下游石桥', '走遍双桥'] as const
export const names = { home: '小院', farm: '农场', valley: '青竹谷', pond: '渡口', delivery: '驿站', market: '夜市' }
export const signs = {
  home: '去桃树下找找，那扇木门后有个小院。',
  farm: '大轮子一圈一圈，把溪水捧过头顶。',
  valley: '山门后面有一片竹林，风先从那里来。',
  pond: '划桨声停了，小船还系在荷花旁。',
  delivery: '哪儿能听到车轮响，还能替我捎封信？',
  market: '跟着鱼丸的香味，去找挂红灯笼的摊子。',
}
export const tones = {
  W: { name: '溪水', route: 'foot', icon: 'water' },
  L: { name: '竹叶', route: 'pet', icon: 'growth' },
  B: { name: '车铃', route: 'cart', icon: 'outing' },
} as const
export const rules = ['照着风铃的顺序敲。', '听听回声，把两声倒过来敲。', '从中间开始，敲完右边再敲左边。']
export function echo(signal: readonly GuideTone[], step: number) {
  return (step === 0 ? signal : step === 1 ? [...signal].reverse() : [...signal.slice(1), signal[0]]).join('')
}

// 每张画页上的三个细节。坐标按原画的宽高百分比标注，图像不可用时也能按名字找画签。
export const details = {
  foot: [
    { name: '竹筒', x: 29, y: 50, clue: '肚子空空，替山泉接了一段路。' },
    { name: '水纹', x: 32, y: 84, clue: '一滴落下，水面便开出一圈又一圈。' },
    { name: '石阶', x: 85, y: 70, clue: '一块一块叠上山，雨后走时慢一点。' },
  ],
  pet: [
    { name: '狼崽', x: 49, y: 62, clue: '四只小爪悬在水面，过溪时脚都没湿。' },
    { name: '粉花', x: 8, y: 67, clue: '竹影里藏着一簇粉红，蜜蜂最爱去那里。' },
    { name: '飞瀑', x: 78, y: 46, clue: '山腰垂下一条白练，到了溪里才停下。' },
  ],
  cart: [
    { name: '马车', x: 47, y: 62, clue: '红篷下藏着行李，两只木轮跟着蹄声走。' },
    { name: '吊桥', x: 73, y: 43, clue: '有绳子牵着，一头翘起，给船让路。' },
    { name: '竹架', x: 19, y: 61, clue: '棚前齐齐排着，晒满了空心的竹管。' },
  ],
} as const satisfies Record<ValleyRoute, readonly { name: string; x: number; y: number; clue: string }[]>

// 一次只算广场和六站间的 36 段路。推荐路线和预览都沿用漫游的桥和弯道。
const legs = new Map<Point, Map<Point, Point[]>>()
export function trace(stops: readonly TownStop[]) {
  const points = [square]
  let start = square
  for (const stop of stops) {
    const end = doors[stop]
    const destinations = legs.get(start) ?? new Map<Point, Point[]>()
    const path = destinations.get(end) ?? pathTo(start, end)
    destinations.set(end, path)
    legs.set(start, destinations)
    points.push(...path)
    start = end
  }
  return points
}

export function walkType(stops: readonly TownStop[]) {
  const views = new Set(trace(stops).map(landmark))
  return Number(views.has('上游石桥')) + Number(views.has('下游石桥')) * 2
}

const plans = walks.map(() => [] as GuideStops[])
for (const a of townStops) for (const b of townStops) for (const c of townStops) {
  if (a !== b && b !== c && a !== c) plans[walkType([a, b, c])]!.push([a, b, c])
}

export function suggestions(done: readonly GuideStops[]) {
  const seen = new Set(done.map(path => path.join('/')))
  return plans.map((group, index) => {
    const fresh = group.filter(path => !seen.has(path.join('/')))
    return { label: walks[index]!, count: group.length - fresh.length, total: group.length,
      options: fresh.length ? fresh : group }
  })
}
