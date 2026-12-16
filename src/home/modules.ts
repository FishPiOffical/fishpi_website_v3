import { SIDEBAR_WIDGET_META, type ChatSidebarModuleId } from '@/chat/sidebar/meta'

export type HomeCoreModuleId = 'recentA' | 'recentB' | 'rank' | 'long' | 'chat' | 'hotQna' | 'community' | 'checkin' | 'contests' | 'download' | 'onlineRank'

/** 聊天室侧边栏模块复用到首页时的 id */
export type HomeSideModuleId = `side:${ChatSidebarModuleId}`

export type HomeModuleId = HomeCoreModuleId | HomeSideModuleId

/** narrow：侧栏类模块，两列布局时所在列略窄；三列统一等宽。 */
export type HomeModuleWidth = 'wide' | 'narrow'

export interface HomeModuleMeta {
  id: HomeModuleId
  title: string
  width: HomeModuleWidth
  defaultHidden?: boolean
  /** 来自聊天室侧边栏的模块 id */
  sidebarId?: ChatSidebarModuleId
}

const SIDE_MODULES: HomeModuleMeta[] = SIDEBAR_WIDGET_META.filter((m) => m.portable).map((m) => ({
  id: `side:${m.id}` as HomeSideModuleId,
  title: m.title,
  width: 'narrow',
  defaultHidden: !m.homeDefaultOn,
  sidebarId: m.id,
}))

export const HOME_MODULES: HomeModuleMeta[] = [
  { id: 'recentA', title: '最新一', width: 'wide' },
  { id: 'recentB', title: '最新二', width: 'wide' },
  { id: 'rank', title: '排行', width: 'narrow' },
  { id: 'long', title: '长篇专区', width: 'wide' },
  { id: 'chat', title: '聊天室', width: 'wide' },
  { id: 'hotQna', title: '热议问答', width: 'wide' },
  { id: 'community', title: '社区', width: 'narrow' },
  { id: 'checkin', title: '活跃与签到', width: 'narrow' },
  { id: 'contests', title: '鱼派评选', width: 'narrow' },
  { id: 'download', title: '客户端下载', width: 'narrow' },
  { id: 'onlineRank', title: '在线时间排行', width: 'narrow' },
  ...SIDE_MODULES,
]

export const HOME_MODULE_IDS = new Set<string>(HOME_MODULES.map((m) => m.id))

/** 一列内自上而下堆叠的模块 */
export type HomeCell = HomeModuleId[]
/** 一行内自左向右的列 */
export type HomeRow = HomeCell[]

export const HOME_MAX_CELLS_PER_ROW = 4

export const HOME_LAYOUT_STORAGE = 'fishpi.home.layout.v2'
export const HOME_LAYOUT_STORAGE_V1 = 'fishpi.home.modules.v1'

export type HomeVariant = 'compact' | 'classic'
export const HOME_VARIANTS_STORAGE = 'fishpi.home.variants.v1'

export interface HomeLayoutState {
  hidden: Record<string, boolean>
  rows: HomeRow[]
  /** 每组占用首张卡片的位置，其余卡片在 rows 中保留独立位置。 */
  groups: HomeModuleId[][]
}

export function normalizeHomeGroups(input: unknown): HomeModuleId[][] {
  const groups: HomeModuleId[][] = []
  const used = new Set<HomeModuleId>()
  if (!Array.isArray(input)) return groups
  for (const group of input) {
    if (!Array.isArray(group)) continue
    const ids = [...new Set(group.filter((id): id is HomeModuleId => HOME_MODULE_IDS.has(id) && !used.has(id)))]
    if (ids.length < 2) continue
    groups.push(ids)
    ids.forEach(id => used.add(id))
  }
  return groups
}

/** 首页默认三列独立堆叠，最新与聊天优先进入首屏。 */
export function defaultHomeRows(variant: HomeVariant = 'classic'): HomeRow[] {
  if (variant === 'classic') return [
    [['recentA'], ['recentB'], ['contests', 'download', 'rank', 'onlineRank']],
    [['side:profile'], ['side:income'], ['checkin']],
    [['long']],
    [['chat'], ['hotQna'], ['community']],
    [...SIDE_MODULES.filter(m => !['side:income', 'side:profile'].includes(m.id)).map(m => [m.id])],
  ]
  return [[
    ['checkin', 'rank', 'onlineRank', 'download', ...SIDE_MODULES.map(m => m.id)],
    ['recentA', 'long', 'recentB', 'hotQna'],
    ['chat', 'contests', 'community'],
  ]]
}

const previousClassicRows = [[['recentA'], ['recentB'], [...SIDE_MODULES.map(m => m.id), 'rank']], [['long']], [['chat'], ['hotQna'], ['community']]]

/** 只升级原默认布局；移动、显隐等自定义偏好不重置。 */
export function isPreviousDefaultLayout(rows: HomeRow[], hidden: Record<string, boolean>): boolean {
  if (JSON.stringify(rows) !== JSON.stringify(previousClassicRows)) return false
  return HOME_MODULES.every(m => !!hidden[m.id] === (!!m.sidebarId && m.id !== 'side:income'))
}

export function defaultHomeLayout(variant: HomeVariant = 'classic'): HomeLayoutState {
  return {
    hidden: Object.fromEntries(HOME_MODULES.filter((m) => m.defaultHidden && !(variant === 'classic' && ['side:income', 'side:profile'].includes(m.id))).map((m) => [m.id, true])),
    rows: defaultHomeRows(variant),
    groups: variant === 'classic' ? [['contests', 'download']] : [],
  }
}

/** 去掉未知/重复 id 与空列空行；新增模块按默认位置补回 */
export function normalizeRows(input: unknown, variant: HomeVariant = 'classic'): HomeRow[] {
  const seen = new Set<string>()
  const rows: HomeRow[] = []
  if (Array.isArray(input)) {
    for (const row of input) {
      if (!Array.isArray(row)) continue
      const cells: HomeRow = []
      for (const cell of row) {
        if (!Array.isArray(cell)) continue
        const ids = cell.filter(
          (id): id is HomeModuleId => typeof id === 'string' && HOME_MODULE_IDS.has(id) && !seen.has(id),
        )
        ids.forEach((id) => seen.add(id))
        if (ids.length) cells.push(ids)
      }
      if (cells.length) rows.push(cells)
    }
  }
  if (!rows.length) return defaultHomeRows(variant)

  const defaults = defaultHomeRows(variant)
  for (const m of HOME_MODULES) {
    if (seen.has(m.id)) continue
    const neighbours = defaults.flat().find((cell) => cell.includes(m.id))?.filter((id) => id !== m.id) || []
    const host = rows.flat().find((cell) => cell.some((id) => neighbours.includes(id)))
    if (host && m.id === 'contests' && variant === 'compact') host.splice(host.indexOf('chat') + 1, 0, m.id)
    else if (host) host.unshift(m.id)
    else rows.push([[m.id]])
    seen.add(m.id)
  }
  return rows
}

/** 只迁移完整的旧经典默认排序，用户拖动后的布局保持原样。 */
export function migrateHomeLayout(input: Omit<HomeLayoutState, 'groups'> & { groups?: unknown }, variant: HomeVariant): HomeLayoutState {
  const hidden = { ...input.hidden }
  function withGroups(rows: HomeRow[]): HomeLayoutState {
    // 旧布局只在默认位置已有相邻入口时合并，显式拆分的空数组也要保留。
    const pair = variant === 'classic' && rows[0]?.[2]?.[0] === 'contests' && rows[0][2][1] === 'download'
    const groups = input.groups === undefined && pair && !hidden.contests && !hidden.download
      ? defaultHomeLayout(variant).groups : normalizeHomeGroups(input.groups)
    return { rows, hidden, groups }
  }
  if (variant === 'classic' && JSON.stringify(input.rows) === JSON.stringify(previousClassicRows)) {
    if (!isPreviousDefaultLayout(input.rows, hidden)) hidden.contests ??= true
    return withGroups(defaultHomeRows('classic'))
  }
  const rows = input.rows.map(row => row.map(cell => [...cell]))
  const present = new Set(rows.flat(2))
  // 旧自定义布局只在设置中补入口，不让新卡片挤动原来的模块。
  if (!present.has('contests') && hidden.contests == null) {
    const defaults = defaultHomeLayout(variant)
    const oldRows = defaults.rows.map(row => row.map(cell => cell.filter(id => id !== 'contests')))
    const moved = rows.length > 0 && JSON.stringify(rows) !== JSON.stringify(oldRows)
    if (moved || HOME_MODULES.some(m => !!hidden[m.id] !== !!defaults.hidden[m.id])) hidden.contests = true
  }
  const rankCell = rows.flat().find(cell => cell.includes('rank'))
  if (rankCell) {
    for (const id of ['checkin', 'download', 'onlineRank'] as const) {
      if (!present.has(id)) rankCell.push(id)
    }
  }
  return withGroups(normalizeRows(rows, variant))
}
