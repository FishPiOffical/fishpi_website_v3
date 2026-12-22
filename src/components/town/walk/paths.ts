import type { TownStop } from '@/api/v3-town'

export type Point = Readonly<{ x: number; y: number }>
type Lane = { a: Point; b: Point; radius: number }
export const point = (x: number, y: number): Point => ({ x, y })
export const width = 1536
export const height = 1024
export const square = point(528, 486)
export const doors: Record<TownStop, Point> = {
  home: point(345, 805), farm: point(384, 339), valley: point(608, 275),
  pond: point(607, 851), delivery: point(1165, 295), market: point(1157, 692),
}
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const along = (a: Point, b: Point, fraction: number) =>
  point(a.x + (b.x - a.x) * fraction, a.y + (b.y - a.y) * fraction)

// 脚底位置用原画坐标。只画一次道路中心线，半径内都能自由走。交叉口共用同一个点。
const lanes: Lane[] = []
function lane(radius: number, ...points: Point[]) {
  for (let i = 1; i < points.length; i++) lanes.push({ a: points[i - 1]!, b: points[i]!, radius })
}
const north = point(488, 373), south = point(556, 737)
const farm = point(419, 375), valley = point(600, 331), post = point(1155, 340)
const home = point(358, 825), pier = point(528, 779), market = point(1164, 753)
lane(22, point(80, 480), point(119, 439), point(186, 411), point(276, 392), farm, north)
lane(18, farm, doors.farm)
const upper = point(764, 333), east = point(980, 332)
lane(26, north, valley, upper)
lane(19, valley, doors.valley, point(607, 246))
// 两座拱桥按桥面起伏走，不能沿水岸直接过河。
lane(16, upper, point(815, 317), point(873, 311), point(920, 314), east)
// 东侧弯道紧贴画面边缘，留出人物侧身的宽度。
lane(22, east, post, point(1220, 373), point(1330, 390), point(1404, 410),
  point(1456, 447), point(1470, 499), point(1473, 588), point(1473, 641),
  point(1464, 691), point(1448, 738), point(1384, 773), point(1301, 795), point(1248, 788), market)
lane(19, post, doors.delivery)
lane(23, market, doors.market)
lane(27, north, point(505, 419), square, point(519, 563),
  point(508, 614), point(516, 665), point(540, 709), south)
lane(54, point(486, 486), square, point(571, 485))
lane(20, doors.home, home)
lane(24, point(131, 827), point(222, 846), point(286, 843), home, point(436, 802), pier, south)
lane(19, pier, point(557, 809), doors.pond, point(639, 850))
const westBank = point(774, 747), eastBank = point(1021, 750)
lane(24, south, point(668, 748), westBank)
lane(18, westBank, point(835, 726), point(892, 721), point(954, 726), eastBank)
lane(26, eastBank, market)

/** 返回最近的道路和脚下的中心线位置。广场、弯道与岔口取各段的并集。 */
function closest(p: Point) {
  let best = Infinity
  let lane = lanes[0]!, center = lane.a
  for (const edge of lanes) {
    const { a, b, radius } = edge
    const dx = b.x - a.x, dy = b.y - a.y
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)
    const candidate = along(a, b, Math.min(1, Math.max(0, t)))
    const gap = distance(p, candidate) - radius
    if (gap < best) {
      best = gap
      lane = edge
      center = candidate
    }
  }
  const position = best <= 0 ? p : along(center, p, lane.radius / (lane.radius + best))
  return { position, lane, center }
}

export const onPath = (p: Point) => closest(p).position

// 把起终点分别接到最近的道路上。图里只有几十个路口，直接按最短距离搜索。
export function pathTo(start: Point, target: Point): Point[] {
  const from = closest(start), to = closest(target)
  if (from.lane === to.lane) return [to.position]
  const costs = new Map<Point, number>()
  const previous = new Map<Point, Point>()
  const waiting = new Set<Point>()
  function relax(a: Point, b: Point) {
    const cost = costs.get(a)! + distance(a, b)
    if (cost >= (costs.get(b) ?? Infinity)) return
    costs.set(b, cost)
    previous.set(b, a)
    waiting.add(b)
  }
  costs.set(from.center, 0)
  relax(from.center, from.lane.a)
  relax(from.center, from.lane.b)
  while (waiting.size) {
    let next: Point | undefined
    for (const p of waiting) if (!next || costs.get(p)! < costs.get(next)!) next = p
    const here = next!
    if (here === to.center) break
    waiting.delete(here)
    for (const { a, b } of lanes) {
      if (a === here) relax(here, b)
      if (b === here) relax(here, a)
    }
    if (here === to.lane.a || here === to.lane.b) relax(here, to.center)
  }
  if (!previous.has(to.center)) return []
  const steps = [to.position]
  let cursor: Point | undefined = to.center
  while (cursor) {
    steps.unshift(cursor)
    cursor = previous.get(cursor)
  }
  // 从脚下直接沿同一段走向路口，省去先横移到路中央的折返。
  steps.shift()
  steps.splice(-2, 1)
  return steps.filter((p, i) => distance(p, steps[i - 1] ?? start) > 0.01)
}
