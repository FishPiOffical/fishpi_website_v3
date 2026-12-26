import { exhibits, exhibitCovers, type Curio, type ExhibitCover, type Riddle } from '@/api/town-catalog'

// 公共留题只认识这两项。题码不引用存档，不带展品、作者、日期或账号链接。
export type Puzzle = { cover: ExhibitCover; question: Riddle }

export const frames = {
  snow: { name: '初雪', subject: '顺着找', view: 'town/album/snow', note: '雪落在窗台上，三个位置都留了印子。' },
  lamp: { name: '灯夜', subject: '辨左右', view: 'town/walk/winter-night', note: '从桥上望去，窗里的灯影颠倒了顺序。' },
  pine: { name: '松风', subject: '推位置', view: 'town/walk/winter-day', note: '松风吹落了标签，店主只记得谁挨着谁。' },
} as const
export const curios = {
  pinwheel: { name: '纸风车', line: '四片彩纸，风一吹就转', hint: '手里握着一根细木棍' },
  basket: { name: '菜篮', line: '装着一畦刚摘下的鲜红翠绿', hint: '藤条编成的提手' },
  bamboo: { name: '竹风铃', line: '几节空竹轻轻碰，檐下有了声', hint: '挂在屋檐下的绿竹管' },
  boat: { name: '灯船', line: '一团暖光，顺着水流漂远', hint: '小小的船上有一盏灯' },
  mail: { name: '家书', line: '一滴红蜡，封住远方的问候', hint: '折好的纸上画着梅花' },
  bowl: { name: '汤碗', line: '青花边上，热气裹着葱香', hint: '配一只勺子正合适' },
} as const

const layouts: Riddle[] = []
for (const a of exhibits) for (const b of exhibits) for (const c of exhibits) {
  if (a !== b && b !== c && a !== c) layouts.push([a, b, c])
}

export function arrangement(items: readonly Curio[]): Riddle | undefined {
  const [a, b, c] = items
  if (a && b && c && items.length === 3 && new Set(items).size === 3) return [a, b, c]
}

// XZ 为第一版。三位目录序号加一位抄写校验，逐位改错都能提示重输。
function digit(serial: string) {
  return (Number(serial[0]) + Number(serial[1]) * 3 + Number(serial[2]) * 7) % 10
}

export function riddleCode({ cover, question }: Puzzle) {
  const group = exhibitCovers.indexOf(cover)
  const position = layouts.findIndex(layout => layout.every((item, i) => item === question[i]))
  if (group < 0 || position < 0 || question.length !== 3) throw new Error('这张题卡不完整')
  const serial = String(group * layouts.length + position + 1).padStart(3, '0')
  return 'XZ-' + serial + digit(serial)
}

export function readCode(input: string): Puzzle | undefined {
  if (input.length > 32) return
  const parts = /^(?:xz[- ]?)?([0-9]{3})([0-9])$/i.exec(input.trim())
  if (!parts || digit(parts[1]!) !== Number(parts[2])) return
  const index = Number(parts[1]) - 1
  const cover = exhibitCovers[Math.floor(index / layouts.length)]
  const question = layouts[index % layouts.length]
  if (cover && question) return { cover, question: [...question] }
}

export function riddlePath(puzzle: Puzzle) {
  return '/town/riddle#' + riddleCode(puzzle)
}

// 主站由 Nginx 选择新旧版。分享时给收件人始终有题页的地址，发送者所在的页面不跳转。
export function riddleLink(origin: string, puzzle: Puzzle) {
  const site = /^https?:\/\/(?:new\.)?fishpi\.cn$/.test(origin) ? 'https://new.fishpi.cn' : origin
  return site + riddlePath(puzzle)
}

export function clues({ cover, question }: Puzzle) {
  if (cover === 'snow') {
    return { rule: '按左、中、右的顺序找齐三件摆件。', letters: ['左', '中', '右'], items: [...question] }
  }
  // 按图鉴顺序说谜，避免甲乙丙在每张卡上都对应同一排法。
  const items = exhibits.filter(id => question.includes(id))
  const letters = ['甲', '乙', '丙']
  const [left, middle, right] = question.map(id => letters[items.indexOf(id)])
  const rule = cover === 'lamp' ? middle + '紧挨着' + right + '的左边，' + left + '在' + middle + '左边。'
    : left + '和' + right + '不能挨着，' + middle + '在' + right + '左边。'
  return { rule, letters, items }
}
