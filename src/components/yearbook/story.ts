import type { ReadyYearbook, YearbookReport } from '@/api/v3-yearbook'
import { DISPLAY_TIME_ZONE } from '@/utils/time'
import type { Scene } from './illustrations'

const date = (time: number) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(time)
const day = (ms: number) => Math.floor((ms + 8 * 3600_000) / 86_400_000)
const num = (value: number) => value.toLocaleString('zh-CN')
export const scheduleTime = (ms: number) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: DISPLAY_TIME_ZONE,
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ms)
type Metric = keyof Omit<YearbookReport, 'chatPhrases' | 'chatEmoji'> | 'age'
type Rule = [Metric, string, number[], string[], (n: string) => string]

// 用各自维度的档位比较，发言几千条不会挤掉只有几十天的游园记录。
export const rules: Rule[] = [
  [
    'chatDays',
    '聊天',
    [1, 7, 30, 120],
    ['冒泡', '闲聊', '健谈', '畅谈'],
    (n) => '有 ' + n + ' 天，你在聊天室和大家说过话。',
  ],
  [
    'reads',
    '阅读',
    [1, 3, 10, 30],
    ['开卷', '翻页', '书香', '博览'],
    (n) => '这一年，你翻开了 ' + n + ' 篇长文。',
  ],
  [
    'repliesReceived',
    '互动',
    [1, 5, 20, 50],
    ['回音', '往来', '共鸣', '四海相逢'],
    (n) => '你的公开帖子收到了 ' + n + ' 条来自派友的评论。',
  ],
  [
    'articles',
    '创作',
    [1, 4, 12, 50],
    ['落笔', '记录', '笔耕', '笔耕不辍'],
    (n) => '这一年，你把想法写进了 ' + n + ' 篇公开帖子。',
  ],
  [
    'cultivationDays',
    '游园',
    [1, 7, 20, 45],
    ['探路', '寻奇', '云游', '山海尽览'],
    (n) => '你有 ' + n + ' 天在修仙历练中领到了奖励。',
  ],
  [
    'packetsSent',
    '红包',
    [1, 5, 20, 50],
    ['送福', '分享', '慷慨', '福气满堂'],
    (n) => '新版红包记录里，你发出了 ' + n + ' 个红包。',
  ],
  [
    'activeDays',
    '足迹',
    [1, 30, 100, 200],
    ['足迹', '常来', '相伴', '长情'],
    (n) => '这一年，有 ' + n + ' 天留下了你的足迹。',
  ],
  [
    'reactions',
    '互动',
    [1, 10, 50, 200],
    ['会心', '喝彩', '捧场', '掌声不断'],
    (n) => '你留下了 ' + n + ' 次表态，给喜欢的内容一个回应。',
  ],
  [
    'comments',
    '互动',
    [1, 5, 30, 150],
    ['发声', '接话', '回应', '热议'],
    (n) => '你在派友的文章下留下了 ' + n + ' 条公开评论。',
  ],
  [
    'petTrips',
    '游园',
    [1, 7, 30, 90],
    ['同行', '照料', '陪伴', '形影不离'],
    (n) => '你的宠物完成了 ' + n + ' 次外出。',
  ],
  [
    'parkingTrips',
    '游园',
    [1, 10, 30, 100],
    ['出发', '兜风', '巡游', '车轮不停'],
    (n) => '你在抢车位里停了 ' + n + ' 次车。',
  ],
  [
    'partnerTrades',
    '游园',
    [1, 5, 20, 50],
    ['结伴', '默契', '人缘', '人气搭子'],
    (n) => '有 ' + n + ' 次，派友选你做了搭子。',
  ],
  [
    'breezemoons',
    '创作',
    [1, 7, 30, 100],
    ['微风', '随笔', '轻语', '清风徐来'],
    (n) => '你和大家分享了 ' + n + ' 条清风明月。',
  ],
  [
    'checkins',
    '签到',
    [1, 30, 100, 300],
    ['报到', '守时', '坚持', '风雨无阻'],
    (n) => '这一年有 ' + n + ' 天，你领到了签到积分。',
  ],
  [
    'age',
    '足迹',
    [1, 8, 31, 365],
    ['初见', '相识', '结缘', '经年'],
    (n) => '到统计截止时，我们已经认识 ' + n + ' 天了。',
  ],
]

export function keywords(data: YearbookReport, asOf: number) {
  const metrics = { ...data, age: data.joinedAt ? day(asOf - 1) - day(data.joinedAt) + 1 : undefined }
  const hits = rules
    .flatMap(([key, group, bounds, words, reason]) => {
      const value = metrics[key]
      if (!value) return []
      const level = bounds.filter((min) => value >= min).length - 1
      const score = key === 'age' ? (value <= 30 ? 4 : -1) : level
      return [{ term: words[level]!, reason: reason(num(value)), score, group }]
    })
    .sort((a, b) => b.score - a.score)
  const selected = hits.filter((hit, i) => hits.findIndex((x) => x.group === hit.group) === i).slice(0, 5)
  if (!selected.length)
    selected.push({ term: '留白', reason: '今年还没有可展示的足迹。下一页，等你来写。', score: 0, group: '足迹' })
  return selected
}

export interface Chapter {
  scene: Scene
  label: string
  title: string
  line: string
  facts: string[]
  detail?: number
}
export function story(book: ReadyYearbook) {
  const d = book.report
  const pages: Chapter[] = []
  const facts = (values: [number | undefined, string, string][]) =>
    values.flatMap(([v, label, unit]) => (v ? [label + ' ' + num(v) + ' ' + unit] : []))
  pages.push({
    scene: 'welcome',
    label: '初次相遇',
    title: d.joinedAt && d.joinedAt < Date.parse('2026-01-01T00:00:00+08:00') ? '还记得初见吗' : '这一年，遇见你',
    line: d.joinedAt ? date(d.joinedAt) + '，你来到了摸鱼派。' : '翻开这一年的日历，看看留在摸鱼派的故事。',
    facts: [],
  })
  if (d.activeDays || d.checkins)
    pages.push({
      scene: 'days',
      label: '活跃足迹',
      title: d.activeDays ? '有你的 ' + d.activeDays + ' 天' : '签到的日子',
      line:
        d.longestStreak > 1
          ? '最长的一次，你连续活跃了 ' + d.longestStreak + ' 天。'
          : '日历上又添了一个有你的日子。',
      facts: facts([[d.checkins, '领取签到积分', '天']]),
      detail: d.activeDays || d.checkins,
    })
  if (d.messages && d.chatHour !== undefined) {
    const peak =
      d.chatHour === 23
        ? '23 点到午夜'
        : String(d.chatHour).padStart(2, '0') + ' 点到 ' + String(d.chatHour + 1).padStart(2, '0') + ' 点'
    const highlights = d.chatPhrases || d.chatEmoji || d.chatLateAt
    pages.push({
      scene: 'talk',
      label: '聊天室',
      title: num(d.messages) + ' 条消息',
      line: highlights ? '最常出没在 ' + peak : '你最常在北京时间 ' + peak + ' 之间发言。',
      facts: facts([[d.chatDays, '发言', '天']]),
    })
  }
  if (d.articles || d.breezemoons || d.reads)
    pages.push({
      scene: d.articles || d.breezemoons ? 'posts' : 'read',
      label: '书桌一角',
      title: d.articles || d.breezemoons ? '写下的光阴' : '翻过的书页',
      line: d.articles
        ? '有 ' + num(d.articles) + ' 篇公开帖子，写着你这一年的想法。'
        : d.breezemoons
          ? '你把日常写进了 ' + num(d.breezemoons) + ' 条清风明月。'
          : '这一年，你翻开了 ' + num(d.reads) + ' 篇长文。',
      facts: facts([
        [d.articles ? d.breezemoons : 0, '清风明月', '条'],
        [d.articles || d.breezemoons ? d.reads : 0, '翻开长文', '篇'],
      ]),
    })
  if (d.repliesReceived || d.comments || d.reactions)
    pages.push({
      scene: d.comments || d.repliesReceived || d.messages ? 'echoes' : 'react',
      label: '派友回声',
      title: '写给彼此的回音',
      line: d.repliesReceived
        ? '派友在你的公开帖子下，写了 ' + num(d.repliesReceived) + ' 条评论。'
        : d.comments
          ? '你为派友写下了 ' + num(d.comments) + ' 条公开评论。'
          : '你用 ' + num(d.reactions) + ' 次表态，回应了喜欢的内容。',
      facts: facts([
        [d.repliesReceived ? d.comments : 0, '发出评论', '条'],
        [d.repliesReceived || d.comments ? d.reactions : 0, '留下表态', '次'],
      ]),
    })
  if (d.packetsSent)
    pages.push({
      scene: 'luck',
      label: '红包送福',
      title: '好运分给大家',
      line: '新版红包上线后，你在聊天室发出了 ' + num(d.packetsSent) + ' 个红包。',
      facts: [],
    })
  const games = facts([
    [d.cultivationDays, '历练领奖', '天'],
    [d.petTrips, '宠物外出', '次'],
    [d.parkingTrips, '停车', '次'],
    [d.partnerTrades, '成为搭子', '次'],
  ])
  if (games.length)
    pages.push({
      scene: 'park',
      label: '游园故事',
      title: '山海也留下了脚印',
      line: '在摸鱼派的另一边，你还有这些冒险。',
      facts: games,
      detail: d.cultivationDays ? 0 : d.petTrips ? 1 : d.parkingTrips ? 2 : 3,
    })
  pages.push({ scene: 'portrait', label: '年度名片', title: '年度关键词', line: '', facts: [] })
  return pages
}
