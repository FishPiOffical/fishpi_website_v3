import type { Crop } from '@/api/v3-farm'
import { starterIds, type SeedCounts, type SupperMenu, type SupperRoute } from '@/api/v3-farm-mix'
import { total } from './mix'

export const stalls = {
  takeout: { name: '外带小摊', guest: '赶船的客人', note: '先种一小时内能长好的菜，给早班船备两篮早点。' },
  table: { name: '河边长桌', guest: '夜渡的船工', note: '留两块田种稻。等夜班船靠岸，大家坐下吃碗热饭。' },
}

export function request(route: SupperRoute, round: number) {
  const quick = route === 'takeout'
  if (round === 1) return quick
    ? '早班船要开了。选三种菜，原生长时间都在一小时内，饼料、汤菜各至少两块。'
    : '船工想吃米做的甜点。选三种作物，饼料、汤菜、水稻各至少两块。'
  if (round === 2) return quick
    ? '请分成两篮。每篮一份小葱、一份生菜，再配一份萝卜或番茄。'
    : '两位船工各想喝一种汤。留两块水稻、两块饼料，再种两种不同的汤菜。'
  return '老客人这次不吃葱，想加番茄。比上一茬换 1 到 4 块，水稻照旧，饼料恰好两块。'
}

export function difference(previous: SeedCounts, next: SeedCounts) {
  return starterIds.reduce((sum, id) => sum + Math.max(0, (next[id] ?? 0) - (previous[id] ?? 0)), 0)
}

// 试排和手调共用一套即时提示。最终是否能播种由服务端根据当前农场和上茬记录决定。
export function conditions(route: SupperRoute, completed: SeedCounts[], counts: SeedCounts, crops: Crop[]) {
  const { scallion = 0, lettuce = 0, radish = 0, tomato = 0, wheat = 0, rice = 0 } = counts
  const pastry = scallion + wheat
  const soup = lettuce + radish + tomato
  const quick = route === 'takeout'
  if (completed.length === 0) {
    const fast = crops.every(c => !counts[c.id] || c.minutes <= 60)
    return [
      { label: '刚好 3 种', met: Object.keys(counts).length === 3 },
      { label: '饼料 ≥ 2', met: pastry >= 2 }, { label: '汤菜 ≥ 2', met: soup >= 2 },
      quick ? { label: '每种 ≤ 1 小时', met: total(counts) > 0 && fast } : { label: '水稻 ≥ 2', met: rice >= 2 },
    ]
  }
  if (completed.length === 1) return quick ? [
    { label: '小葱 2 块', met: scallion === 2 }, { label: '生菜 2 块', met: lettuce === 2 },
    { label: '萝卜和番茄共 2 块', met: radish + tomato === 2 },
  ] : [
    { label: '水稻 2 块', met: rice === 2 }, { label: '饼料 2 块', met: pastry === 2 },
    { label: '两种汤菜各 1 块', met: soup === 2 && Math.max(lettuce, radish, tomato) === 1 },
  ]
  const previous = completed[1]!
  const change = difference(previous, counts)
  return [
    { label: '换 1–4 块' + (total(counts) === 6 ? '（已换 ' + change + '）' : ''), met: total(counts) === 6 && change >= 1 && change <= 4 },
    { label: '水稻 ' + (previous.rice ?? 0) + ' 块', met: rice === (previous.rice ?? 0) },
    { label: '无葱', met: scallion === 0 }, { label: '饼料 2 块', met: pastry === 2 }, { label: '有番茄', met: tomato > 0 },
  ]
}

function combinations() {
  const result: SeedCounts[] = []
  function fill(index: number, left: number, next: SeedCounts) {
    const id = starterIds[index]!
    if (index === starterIds.length - 1) {
      result.push(left ? { ...next, [id]: left } : next)
      return
    }
    for (let n = 0; n <= left; n++) fill(index + 1, left - n, n ? { ...next, [id]: n } : next)
  }
  fill(0, 6, {})
  return result
}

// 六块田的 462 种配比，优先推荐手边有种子、且接近故事示例的搭配。
export function suggestions(route: SupperRoute, completed: SeedCounts[], crops: Crop[]) {
  const sample: SeedCounts[] = route === 'takeout' ? [
    { scallion: 2, lettuce: 2, radish: 2 }, { scallion: 2, lettuce: 2, radish: 1, tomato: 1 },
    { lettuce: 2, radish: 1, tomato: 1, wheat: 2 },
  ] : [
    { radish: 2, wheat: 2, rice: 2 }, { scallion: 1, lettuce: 1, radish: 1, wheat: 1, rice: 2 },
    { lettuce: 1, tomato: 1, wheat: 2, rice: 2 },
  ]
  const target = sample[completed.length]
  if (!target) return []
  const cost = (counts: SeedCounts) => crops.reduce((sum, c) =>
    sum + c.buy * Math.max(0, (counts[c.id] ?? 0) - c.seeds), 0)
  return combinations().filter(counts => conditions(route, completed, counts, crops).every(c => c.met))
    .sort((a, b) => cost(a) - cost(b) || difference(target, a) - difference(target, b))
}

export function reply(route: SupperRoute, menu: SupperMenu) {
  const c = menu.counts
  if (route === 'takeout') {
    if (c.wheat) return '你记住了我不吃葱。船都到对岸了，麦饼掰开来还冒着热气。明早，给我再留一份吧。'
    if (c.tomato) return '两篮早点刚好分给两班人。小徒弟抢到了番茄，靠在船头笑了一路。'
    return '那口脆萝卜让我想起家里的早饭。船过了三座桥，袖口还沾着葱香。'
  }
  if (menu.round === 3) return '收了最后一趟船，桌上还亮着灯。番茄汤拌着米饭，我慢慢吃了两碗。'
  if (menu.round === 2) return '两碗汤，老伙计和我尝着尝着就换了座。明晚的船靠岸，咱们还坐老地方。'
  return c.scallion ? '你留的葱饼和米糕都吃完了。回去的船上，大家还在说岸边那张长桌。'
    : '划了一夜的船，最惦记的就是你蒸的米糕。下回我捎一壶新茶来，配你的麦饼。'
}
