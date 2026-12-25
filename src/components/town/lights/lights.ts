import { lightColors, lightPatterns, type LightPage } from '@/api/v3-pond-lights'

export type Choice = Pick<LightPage, 'color' | 'pattern'>
export const colors = { sun: '晚霞', moon: '月光', mix: '日月' }
export const patterns = { snake: '游龙', ring: '团圆', grid: '花窗' }
export const hints = {
  snake: '最右边的两盏灯，牵起了上下两排。',
  ring: '左右两端都系了绳，八盏灯连成一圈。',
  grid: '每列都有竖绳，留心中间的四盏灯。',
}

const stories = {
  snake: {
    sun: ['一线渔火', '摆渡人把最后一盏灯推远。八点渔火沿着水流，给归船画出一条路。'],
    moon: ['银鳞过桥', '一尾小鱼追着青光游过桥洞。等它跃出水面，鳞片上又多了一轮月亮。'],
    mix: ['双桨迎春', '两条船一前一后回来了。船头各挑着一色灯，船尾各拖着一道春光。'],
  },
  ring: {
    sun: ['围炉夜话', '茶铺添了把炭，赶船的人都坐了下来。今晚的末班船，等故事讲完再开。'],
    moon: ['月满一塘', '风停了，灯船围住水里的月亮。小徒弟轻轻收起桨，怕惊散了一塘圆月。'],
    mix: ['隔岸同席', '两岸的人隔水举杯。红灯照着热茶，青灯照着碗边的一朵小梅花。'],
  },
  grid: {
    sun: ['雪里红窗', '谁把窗花剪到了河上？阿禾笑着伸手一捞，捞起几瓣落在船里的红梅。'],
    moon: ['冰花入梦', '窗纸映出细细的冰纹。小邮差趴在桌边睡着了，梦里走过一座透亮的桥。'],
    mix: ['万家灯火', '末班船靠了岸，家家都来接人。日月两色映在窗上，雪地里多了好多脚印。'],
  },
} as const

export function story({ pattern, color }: Choice) {
  const [title, text] = stories[pattern][color]
  return { title, text }
}

export const scenes = lightPatterns.flatMap(pattern => lightColors.map(color => ({ color, pattern })))
export const sameScene = (a: Choice, b: Choice) => a.pattern === b.pattern && a.color === b.color
export function nextScene(pages: LightPage[]) {
  return scenes.find(scene => !pages.some(page => sameScene(scene, page))) ?? scenes[0]!
}
