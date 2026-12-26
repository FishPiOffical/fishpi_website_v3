import type { LampColor, Pond, Spot, Wish } from '@/api/v3-town-pond'

export const tabs = {
  story: { label: '做灯', icon: 'craft' },
  trail: { label: '小路', icon: 'outing' },
  friends: { label: '来访', icon: 'pet' },
  album: { label: '手记', icon: 'course' },
  ferry: { label: '共建', icon: 'shop' },
} as const
export type PondTab = keyof typeof tabs
export type PondPage = PondTab | 'lights'

export function pondChapter(value: unknown) {
  return value === 'trail' || value === 'lights' || value === 'ferry' ? value : undefined
}

export const places: Record<Spot, string> = { willow: '柳岸', bridge: '桥头', lotus: '荷丛' }
export const lamps: Record<LampColor, string> = { moon: '夜航灯', sun: '晚霞灯' }
export const greetings: Record<Wish, string> = { wind: '一路顺风', harvest: '岁岁丰收', dream: '今夜好梦' }
export const wharf = ['旧渡口', '木栈桥', '引路灯', '摆渡小铺'] as const
export const milestones = ['修好木栈桥', '点亮引路灯', '开张摆渡小铺'] as const

export function progress(ferry: Pond['ferry']) {
  const goal = ferry.goals[ferry.stage]
  return goal ? '还差 ' + (goal - ferry.total) + ' 次就能' + milestones[ferry.stage] : '摆渡小铺已开张'
}

export function day(at: number) {
  const date = new Date(at + 8 * 3600000)
  return (date.getUTCMonth() + 1) + '月' + date.getUTCDate() + '日'
}
