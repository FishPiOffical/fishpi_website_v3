import { dishIds, guestIds, type Dish, type Guest } from '@/api/v3-town-harvest'
import { hostRules, type HostDish, type HostGroup, type HostPage, type Taste } from '@/api/v3-town-host'
import { guests, plate } from '../harvest/menu'
import { menu } from '../town'

export const invitations = {
  street: {
    name: '街坊小聚', host: '街坊',
    story: '柿子红了，三位街坊在河边搭了一桌，想请你当一回东家。',
    hurry: '婆婆赶着去摇橹，邮差还在写信。婆婆要比邮差先吃上。',
    ending: {
      boat: '婆婆顺着水声摇回来了。船篷里还留着三个柿子，说好一人一个。',
      post: '邮差把刚写好的信折成了船。船上写着，下回还在这棵树下见。',
      herb: '阿桂在摊前停下，把一枝桂花插进了空茶壶。秋天就留在了桌上。',
    },
  },
  boat: {
    name: '渡口赶潮', host: '摆渡婆婆',
    story: '潮水快涨了。婆婆约好在船出渡口前，请两位老邻居吃顿饭。',
    hurry: '阿桂要等药包晾干。婆婆得先开船，比阿桂早一点吃。',
    ending: {
      boat: '船刚靠岸，婆婆就循着香味来了。晚潮退得慢，她把凳子往里挪了挪。',
      post: '邮差跟着最后一班船回来，捎了一封对岸的信。信里问，明晚还开席吗？',
      herb: '阿桂从渡船上跳下来，递给你一串晒干的橘皮。她说下次煮茶时添一片。',
    },
  },
  post: {
    name: '驿站歇脚', host: '小邮差',
    story: '连着跑了三趟山路，小邮差想在换马的工夫请大伙儿坐坐。',
    hurry: '邮差要赶在封袋前回驿站。婆婆愿意等他吃完，邮差先于婆婆。',
    ending: {
      boat: '婆婆替邮差认出了信上的旧地名。她又坐回桌边，给你讲那条巷子的往事。',
      post: '小邮差跑回来，掏出一张没寄的明信片。画上正是这晚热气腾腾的小摊。',
      herb: '阿桂放下药篓，等一封山外来的信。刚动筷子，就听见了驿站的铃响。',
    },
  },
  herb: {
    name: '山路晚归', host: '采药人阿桂',
    story: '阿桂从山里带回一篓晚桂。趁月色好，大家围着餐车摆一桌。',
    hurry: '阿桂还要赶去山口收药。邮差替她看着篓子，阿桂要比邮差先吃。',
    ending: {
      boat: '婆婆把晚桂收进香囊，又回头来要一份。明早的渡船上也会有桂花香。',
      post: '邮差替阿桂捎完花，又折回摊前。信袋的扣眼里还藏着一朵小小的金桂。',
      herb: '阿桂披着月光回来，把山里最后一把桂花撒进茶里，给你斟了第一杯。',
    },
  },
} satisfies Record<HostGroup, {
  name: string; host: string; story: string; hurry: string; ending: Record<Guest, string>
}>

export const requests = {
  hot: {
    name: '热汤暖胃', boat: '江风吹得透，给我来点有热汤的吧。',
    post: '赶了一天路，正想喝点热汤暖暖胃。', herb: '山上凉得早，想捧碗热汤暖暖手。',
  },
  dry: {
    name: '拿着走', boat: '一手得扶橹，来样不用端碗的干食。',
    post: '还要赶去送信，想要拿着就能吃的干食。', herb: '好走山路的干食最好，边走边吃。',
  },
  light: {
    name: '清淡小份', boat: '船上吃过饭了，想来个小份，口味淡些。',
    post: '只歇一小会儿，给我一份清淡的小点就好。', herb: '刚喝完药，来个小份，清清淡淡的。',
  },
} satisfies Record<Taste, Record<Guest, string> & { name: string }>
export function snack(id: HostDish): id is Dish {
  return dishIds.some(d => d === id)
}
export function dishName(id: HostDish) {
  return snack(id) ? plate(id).name : menu[id].name
}

export function tasteFor(group: HostGroup, guest: Guest) {
  return requests[hostRules[group].tastes[guest]]
}

export function dishFor(page: HostPage, guest: Guest) {
  return page.menu[guestIds.indexOf(guest)]!
}

export function nameOrder(order: readonly Guest[]) {
  return order.map(g => guests[g].short).join(' → ')
}
