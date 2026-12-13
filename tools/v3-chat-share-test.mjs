import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { parseChatShare, reservationCard, shareMessage, yearbookCard } from '../src/utils/chatShare.ts'
import { parseChatCard } from '../src/utils/chatCard.ts'

const invitation = shareMessage(reservationCard)
assert.equal(invitation, '我已预约 2026 摸鱼年报\n\n[领取年度船票](https://new.fishpi.cn/yearbook/2026)')
assert.deepEqual(parseChatShare(invitation), reservationCard)
assert.equal(reservationCard.path, '/yearbook/2026')
await access('public' + reservationCard.image)
await access('public' + reservationCard.icon)
console.log('PASS 预约消息只有固定邀请和本人页面入口，插画和来源使用本地资源')

const words = '#初见 #笔耕不辍 #留白'
const phrase = '我的年度口头禅「今天吃什么？」，说了 1,234 次。'
for (const facts of ['', '活跃 16 天', '发帖 8 篇 · 签到领奖 32 天 · 活跃 76 天']) {
  for (const saying of ['', phrase]) {
    const card = yearbookCard(words, facts, saying)
    const content = shareMessage(card)
    assert.deepEqual(parseChatShare(content), card)
    assert.equal(content.includes('口头禅'), !!saying)
    assert.equal(content.includes('活跃'), !!facts)
    await access('public' + card.image)
  }
}
console.log('PASS 原年度名片正文、关键词、可选数字、可选口头禅均可往返且不增加字段')

const message = shareMessage(yearbookCard(words, '活跃 16 天', phrase))
for (const content of [
  invitation.replace('new.fishpi.cn', 'new.fishpi.cn.example.org'),
  invitation.replace('2026)', '2026?user=11)'),
  invitation + '\n附言',
  '> ' + invitation,
  'https://new.fishpi.cn/yearbook/2026',
  message.replace('https:', 'javascript:'),
  message.replace('活跃 16 天', '<img src=x>'),
  message.replace('初见', '初见 #记录'),
  message.replace('今天吃什么？', '[跳转](https://example.org)'),
  message.replace(phrase, phrase + '\n\n隐藏内容'),
  message + ' ',
  JSON.stringify(reservationCard),
])
  assert.equal(parseChatShare(content), undefined)
assert.equal(parseChatCard(JSON.stringify(reservationCard)), undefined)
console.log('PASS 引用、附言、伪造链接、额外段落和 JSON 不会生成分享卡片')
