import type { TrailPage, TrailRoute, TrailSpot, TrailStory } from '@/api/v3-town-trail'
import { schoolLinks } from '@/components/pets/petNavigation'

export const routes = {
  track: { name: '沿岸追踪', skill: '探索', course: '自然观察课', school: schoolLinks.exploration, icon: 'outing' },
  ask: { name: '找人打听', skill: '表达', course: '表达练习课', school: schoolLinks.expression, icon: 'pet' },
} as const

// 坐标对应小镇夏日和夏夜共用的地标。下一站和过关判定只由池塘手记给出。
export const places: Record<TrailSpot, { name: string; x: number; y: number }> = {
  mill: { name: '水车', x: 21, y: 26 },
  bridge: { name: '北桥', x: 57, y: 34 },
  willow: { name: '柳岸', x: 39, y: 56 },
  market: { name: '茶摊', x: 80, y: 60 },
  pier: { name: '码头', x: 33, y: 83 },
  lotus: { name: '荷丛', x: 64, y: 88 },
}

type Branch = { task: string; ending: string; withPet: string }
type Story = {
  title: string; time: string; intro: string; voice: string; x: number; y: number
} & Record<TrailRoute, Branch>

export const scenes: Record<TrailStory, Story> = {
  basket: {
    title: '走丢的菜篮', time: '午后', x: 24, y: 54,
    intro: '渡船刚靠岸，船工就摸了个空。给夜班留的菜篮不见了，岸边只剩一片湿漉漉的菜叶。',
    voice: '“篮把上缠着一圈蓝线。见着了，替我捎回来吧。”',
    track: {
      task: '跟着水迹找篮子',
      ending: '你拉了拉蓝线，菜篮从船肚下浮了上来。菜汤一滴没洒，碗上还严严实实扣着半片荷叶。',
      withPet: '在荷花里发现的那根线，船工拿去给小板凳缠了道蓝边。',
    },
    ask: {
      task: '打听谁见过蓝线',
      ending: '阿禾从水车边拎出修好的菜篮。原来是篮把断了，她怕赶不上夜船，连饭都端到了田边。',
      withPet: '小徒弟认出了那声吆喝，特意在船头多摆了一张小板凳。',
    },
  },
  letter: {
    title: '追船找信', time: '入夜', x: 53, y: 32,
    intro: '夜班的小徒弟头一回独自掌舵。阿禾把一封信塞进菜篮，一阵河风来，篮里只剩半截蓝线。',
    voice: '“信上那滴红蜡还没干呢。趁船还看得见，快追！”',
    track: {
      task: '寻回吹走的信',
      ending: '信压在北桥一盏灯下。你朝船挥手，小徒弟把船摇了回来。信里画的，正是回家要数的那几盏灯。',
      withPet: '伙伴把打了结的柳枝衔到桥头，当了一回小小的引路灯。',
    },
    ask: {
      task: '赶上收信的人',
      ending: '你赶到时，小徒弟刚拾起一封湿信。纸上的字晕成一团，他却笑了。顺着信角的蓝线，闭着眼也能摸出回家的路。',
      withPet: '阿禾教伙伴认出了最后一个线结。那是给同行的朋友留的座位。',
    },
  },
  rain: {
    title: '荷叶避雨', time: '阵雨', x: 75, y: 66,
    intro: '清早下起急雨。船工在找那把给徒弟挡雨的大荷叶，岸边却多了好几双小小的泥脚印。',
    voice: '“伞丢了倒不打紧，可别让送伞的人淋湿了。”',
    track: {
      task: '沿断梗找绿伞',
      ending: '荷丛里，一把绿伞下挤着三只刚出壳的小鸭。你和小徒弟把伞撑稳，一路护送它们游回了岸边。',
      withPet: '小鸭跟着伙伴的脚步，一只接一只跳上岸。小板凳底下刚好能躲雨。',
    },
    ask: {
      task: '找借伞的街坊',
      ending: '北桥上，阿禾和徒弟正把一片片荷叶连成雨棚。蓝线绕过最后一根石柱，赶早船的人都能在这里等雨停了。',
      withPet: '伙伴带来的热茶分给了等船的人。最后一位客人在小板凳上画了朵荷花。',
    },
  },
}

export function pageKey(page: TrailPage) {
  return page.story + '/' + page.route + '/' + (page.petName ? 'pet' : 'foot')
}
