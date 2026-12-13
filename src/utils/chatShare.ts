/** 来源、图片和跳转路径都由站内模板提供，不解析聊天正文里的任意 URL 或 HTML。 */
export interface ChatShareCard {
  msgType: 'share'
  source: string
  icon: string
  image: string
  title: string
  description?: string
  path: string
  action: string
}

const yearbook = {
  msgType: 'share',
  source: '摸鱼派 · 年度回顾',
  icon: '/logo.png',
  path: '/yearbook/2026',
} as const

export const reservationCard: ChatShareCard = {
  ...yearbook,
  title: '我已预约 2026 摸鱼年报',
  image: '/images/yearbook/harbor.webp',
  action: '领取年度船票',
}

const portrait = {
  ...yearbook,
  image: '/images/yearbook/portrait.webp',
  action: '翻开你的摸鱼年报',
}
const keywords = '我的 2026 摸鱼关键词 '

export function yearbookCard(tags: string, facts: string, phrase: string): ChatShareCard {
  return { ...portrait, title: keywords + tags, description: [facts, phrase].filter(Boolean).join('\n\n') }
}

function link(card: Omit<ChatShareCard, 'title'>) {
  return `[${card.action}](https://new.fishpi.cn${card.path})`
}

/** 仍是普通 Markdown 消息，其他客户端可以直接阅读和打开。 */
export function shareMessage(card: ChatShareCard) {
  return [card.title, card.description, link(card)].filter(Boolean).join('\n\n')
}

const reservationText = shareMessage(reservationCard)
const portraitLink = link(portrait)

// 仅整条消息完全符合分享模板时增强显示。引用、附言、未知格式仍由原富文本组件展示。
export function parseChatShare(content: string): ChatShareCard | undefined {
  if (content === reservationText) return reservationCard
  if (content.length > 512 || !content.startsWith(keywords) || !content.endsWith(portraitLink)) return
  const parts = content.slice(keywords.length).split('\n\n')
  if (parts.pop() !== portraitLink) return
  const tags = parts.shift()
  if (!tags || !/^#[\p{Script=Han}]{1,12}(?: #[\p{Script=Han}]{1,12}){0,2}$/u.test(tags)) return
  const facts = parts[0]?.startsWith('我的年度口头禅') ? '' : (parts.shift() ?? '')
  const phrase = parts.shift() ?? ''
  if (facts) {
    const fields = facts.split(' · ')
    if (
      fields.length > 3 ||
      fields.some((text) => !/^(?:(?:活跃|签到领奖) \d{1,3} 天|发帖 \d{1,16} 篇)$/.test(text))
    )
      return
  }
  if (
    phrase &&
    !/^我的年度口头禅「[\p{L}\p{M}\p{N} ，。！？、；：…～~,.!?‘’“”「」（）()]{1,40}」，说了 [\d,]{1,21} 次。$/u.test(
      phrase,
    )
  )
    return
  const card = yearbookCard(tags, facts, phrase)
  return shareMessage(card) === content ? card : undefined
}
