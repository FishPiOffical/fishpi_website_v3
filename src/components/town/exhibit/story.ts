import type { Piece, Memory } from '@/api/v3-town-exhibit'
import type { TownStop } from '@/api/v3-town'
import type { Curio } from '@/api/town-catalog'

export const stops: Record<TownStop, string> = {
  home: '桃花小院', valley: '青竹谷', pond: '荷花渡口', delivery: '溪畔驿站', farm: '溪畔农场', market: '河畔夜市',
}
const signs: Record<TownStop, Curio> = {
  home: 'pinwheel', valley: 'bamboo', pond: 'boat', delivery: 'mail', farm: 'basket', market: 'bowl',
}
type Scene = {
  name: string
  season: string
  text: string
  steps: readonly [string, string, string]
  phrases: readonly [string, string, string]
  ending: string
}
const stories = {
  stamp: {
    name: '散步印章', season: '漫游', text: '路上那家小店还在。掌柜拿出一盒朱泥，请你翻到当年的那一页。',
    steps: ['walk', 'arrive', 'stamp'], phrases: ['沿溪出发', '找到路牌', '盖上印章'],
    ending: '朱泥干了，走过的小路还在。',
  },
  supper: {
    name: '渡口开饭', season: '一年春', text: '渡口那顿饭，街坊一直记得。第一笼白汽升起来之前，田里还发生了什么？',
    steps: ['sow', 'reap', 'open'], phrases: ['播下种子', '收齐菜篮', '渡口开饭'],
    ending: '船到岸时，第一锅饭也熟了。',
  },
  trail: {
    name: '荷塘小路', season: '一年夏', text: '船工说，那年夏天有人沿荷塘跑了一圈。还记得怎么帮他找回失物吗？',
    steps: ['ask', 'search', 'return'], phrases: ['打听失物', '沿路寻找', '交还船工'],
    ending: '荷叶还在滴水，失物回到了主人手里。',
  },
  tables: {
    name: '丰收换桌', season: '一年秋', text: '旧桌布晒过太阳，又铺上了。两桌人分六份菜，那一晚是怎么忙过来的？',
    steps: ['reap', 'seat', 'serve'], phrases: ['收齐六份菜', '请两桌入座', '分菜上桌'],
    ending: '两桌人交换了各自最爱的一口。',
  },
  window: {
    name: '窗前小展', season: '一年冬', text: '窗子上还贴着去年的回信。写信的街坊问，那幅画是怎么寄到他家的？',
    steps: ['show', 'listen', 'send'], phrases: ['把画挂好', '听风辨路', '雪夜寄画'],
    ending: '回信的纸角沾着一点梅花香。',
  },
  seeds: {
    name: '邻里种子会', season: '二年春', text: '两块田换了位置，种子钱也省下了。摊主请你把这份试验笔记理一理。',
    steps: ['pick', 'rotate', 'save'], phrases: ['挑一张种法', '改两格轮作', '算下省的钱'],
    ending: '小小两格，给春天留了更多种法。',
  },
  post: {
    name: '两岸通邮', season: '二年夏', text: '小邮差在旧邮袋里找到了那封回信。要把一句口信从这岸捎去对岸，得怎么走？',
    steps: ['collect', 'cross', 'deliver'], phrases: ['接下口信', '赶往对岸', '找到收信人'],
    ending: '隔着两岸，一声问候也能送到。',
  },
  shift: {
    name: '换班掌勺', season: '二年秋', text: '摊前重新挂起两条围裙。接班的人要把上一班的客单接好，才好端菜。',
    steps: ['choose', 'pass', 'serve'], phrases: ['商量分工', '交接客单', '端出招牌'],
    ending: '两把勺子，一起敲响了收摊的小钟。',
  },
  lights: {
    name: '渡口点灯', season: '二年冬', text: '河面又结了薄冰，街坊把灯罩擦亮了。还记得那晚两岸是怎么亮起来的吗？',
    steps: ['color', 'arrange', 'light'], phrases: ['挑自家灯色', '排好灯阵', '点亮两岸'],
    ending: '一盏灯，照见了对岸更多的灯。',
  },
  shop: {
    name: '老铺新传', season: '三年春', text: '老掌柜把六块田画在算盘旁，题目还留着两种答案。先做的那一步是什么？',
    steps: ['order', 'solve', 'change'], phrases: ['给老铺出题', '试排第一解', '换种法再解'],
    ending: '算盘珠子一响，老店有了新办法。',
  },
  guide: {
    name: '小镇导游', season: '三年夏', text: '街坊带回三张画签。那年夏天，你带他走过三站，最后才找到了画里的风景。',
    steps: ['plan', 'ring', 'find'], phrases: ['选好三站', '敲铃收画签', '按画寻访'],
    ending: '风铃停了，画里还有一条回家的路。',
  },
  host: {
    name: '一日东家', season: '三年秋', text: '客人又来敲门了，还想尝一口你亲手选的菜。翻翻掌柜的账本，想想那天的先后。',
    steps: ['invite', 'menu', 'welcome'], phrases: ['发请帖', '拟定菜单', '招待回头客'],
    ending: '新菜换了一道，老客还坐在原位。',
  },
  album: {
    name: '冬日画册', season: '画册', text: '桌上留着一截装订线。挑好画页，再把最后一朵雪花放回那年冬天吧。',
    steps: ['select', 'decorate', 'bind'], phrases: ['挑选画页', '布置冬景', '装订成册'],
    ending: '翻开一页，春风和夏雨都在。',
  },
} as const satisfies Record<Exclude<Piece, `stamp-${TownStop}`> | 'stamp', Scene>

export function story(piece: Piece): Scene {
  return piece in stories ? stories[piece as keyof typeof stories] : stories.stamp
}

export function labelFor(item: Memory) {
  return item.piece.startsWith('stamp-') ? stops[item.stop] + '章' : story(item.piece).name
}

export function signFor(item: Memory) {
  return signs[item.stop]
}
