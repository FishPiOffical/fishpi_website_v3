import type { ContestFormat, ContestPhase, ContestSummary } from '@/api/v3-contests'
import textArt from './art/text.svg'
import imageArt from './art/image.svg'
import mixedArt from './art/mixed.svg'
import optionArt from './art/option.svg'

export const formatArt: Record<ContestFormat, string> = { TEXT: textArt, IMAGE: imageArt, MIXED: mixedArt, OPTION: optionArt }
export const formatName = { TEXT: '文字', IMAGE: '图片', MIXED: '图文', OPTION: '选项' }
export const phases = { ALL: '全部', SUBMIT: '征集中', REVIEW: '待开票', VOTING: '投票中', VERIFY: '复核中', PUBLISHED: '已揭榜' }
export type Filter = ContestPhase | 'ALL'

export function time(ms: number, year = false) {
  return new Date(ms).toLocaleString('zh-CN', {
    ...(year && { year: 'numeric' }), month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Shanghai',
  })
}

export function schedule(c: ContestSummary) {
  if (c.phase === 'SUBMIT') return time(c.submitUntil) + ' 截稿'
  if (c.phase === 'REVIEW') return time(c.voteFrom) + ' 开票'
  if (c.phase === 'VOTING') return time(c.voteUntil) + ' 截止'
  return time(c.voteUntil, true) + ' 投票结束'
}

export function hallQuery(phase: Filter, page: number, list: boolean) {
  return {
    phase: phase === 'ALL' ? undefined : phase,
    p: page === 1 ? undefined : String(page),
    view: list ? 'list' : undefined,
  }
}
