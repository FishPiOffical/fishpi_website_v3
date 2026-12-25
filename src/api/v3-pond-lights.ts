import { count, flag, invalid, label, list, option, row } from './town-game'

export const lightColors = ['sun', 'moon', 'mix'] as const
export const lightPatterns = ['snake', 'ring', 'grid'] as const
export type LightColor = typeof lightColors[number]
export type LightPattern = typeof lightPatterns[number]
export const lightSteps = { snake: 2, ring: 3, grid: 4 } as const

// 字符串与屏幕同序。按一次只影响自己和绳子另一头，共用同一份连线来画图、试按和给提示。
const horizontal = [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7]] as const
export const cords = {
  snake: [...horizontal, [3, 7]],
  ring: [...horizontal, [0, 4], [3, 7]],
  grid: [...horizontal, [0, 4], [1, 5], [2, 6], [3, 7]],
} as const
export const allLit = '11111111'

export function affected(pattern: LightPattern, lamp: number) {
  const near = [lamp]
  for (const [a, b] of cords[pattern]) {
    if (lamp === a) near.push(b)
    if (lamp === b) near.push(a)
  }
  return near
}

export function pressLight(pattern: LightPattern, layout: string, lamp: number) {
  const next = layout.split('')
  for (const n of affected(pattern, lamp)) next[n] = next[n] === '1' ? '0' : '1'
  return next.join('')
}

// 每盏灯按两次会抵消。由全亮倒推，按步数从少到多找出所有可达的灯面。
const solutions = new Map<LightPattern, Map<string, number[]>>()
export function lightSolution(pattern: LightPattern, layout: string) {
  let found = solutions.get(pattern)
  if (!found) {
    found = new Map([[allLit, [] as number[]]])
    for (const [current, steps] of found) {
      for (let n = 0; n < 8; n++) {
        const next = pressLight(pattern, current, n)
        if (!found.has(next)) found.set(next, [...steps, n])
      }
    }
    solutions.set(pattern, found)
  }
  return found.get(layout)
}

function choice(item: Record<string, unknown>) {
  return { color: option(item.color, lightColors), pattern: option(item.pattern, lightPatterns) }
}

function active(value: unknown) {
  if (value === null) return null
  const item = row(value)
  const { color, pattern } = choice(item)
  const initial = label(item.initial, 8)
  if (!initial.includes('1') || lightSolution(pattern, initial)?.length !== lightSteps[pattern]) invalid()
  return { color, pattern, initial }
}

// 灯册标题和导出文件名使用北京时间的四位年份，在显示前拦住超出日期范围的时间戳。
const lastPageTime = Date.parse('9999-12-31T23:59:59.999+08:00')

export function decodeLights(value: unknown) {
  const data = row(value)
  const pages = list(data.pages, 9).map(entry => {
    const page = row(entry)
    return { ...choice(page), at: count(page.at, 1, lastPageTime), contributed: flag(page.contributed) }
  })
  if (new Set(pages.map(page => page.color + page.pattern)).size !== pages.length) invalid()
  return { active: active(data.active), pages }
}

export type PondLights = ReturnType<typeof decodeLights>
export type LightPage = PondLights['pages'][number]
export type LightRun = NonNullable<PondLights['active']>
