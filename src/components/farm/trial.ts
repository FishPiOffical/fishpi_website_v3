import type { CropId, Farm } from '@/api/v3-farm'
import { riceIds, trialIds, trialPair, type TrialId, type TrialMenu } from '@/api/v3-farm-trial'

export const heirlooms = {
  scallion: {
    name: '稻香葱', dish: '葱香饭团', guest: '船工阿渡',
    hint: '明早要撑头班船。稻田里接着种的葱，拌进饭里最香。',
    ask: '留两个饭团给我吧。过了芦苇荡，再慢慢吃。',
    thanks: '船刚离岸就吃完了。明天得多带一个，留到对岸！',
  },
  tomato: {
    name: '霞纹番茄', dish: '番茄米汤', guest: '灯匠棠姨',
    hint: '稻茬上长出的番茄带着金纹，熬进米汤里像一盏灯。',
    ask: '给桥头挂完最后一盏灯，正想喝碗热米汤。',
    thanks: '这碗汤暖到了指尖。瞧，今晚的灯也染上了番茄色。',
  },
  'scallion-lettuce': {
    name: '春露生菜', dish: '葱香菜卷', guest: '采茶人青禾',
    hint: '小葱收了就种生菜。等叶子长到手掌大，正好卷住一把葱花。',
    ask: '明早摸黑上茶山，能把菜卷包紧些吗？我想留只手提茶篓。',
    thanks: '爬到半山腰才吃，菜叶还脆着。篓底给你留了把头春茶！',
  },
  'scallion-wheat': {
    name: '青尖麦', dish: '葱油烙饼', guest: '车夫周伯',
    hint: '葱地里接一茬麦子，磨了面摊成薄饼，凉了也香。',
    ask: '得赶在城门关前送到这车布。烙饼切成四角，塞进褡裢就走。',
    thanks: '车轮颠了一路，饼居然一块没碎。最后一角让门房讨去了。',
  },
  'lettuce-radish': {
    name: '雪玉萝卜', dish: '凉拌萝卜丝', guest: '风筝师阿翎',
    hint: '生菜地里种的萝卜又白又嫩，削成细丝，像不像燕子纸鸢的尾巴？',
    ask: '摊子能借我一小碟萝卜丝吗？风停了，我陪孩子们坐会儿。',
    thanks: '吃着吃着风就起了。你瞧，最高那只燕子，尾巴是照这碟菜剪的。',
  },
  'lettuce-tomato': {
    name: '碧领番茄', dish: '翡翠番茄盏', guest: '花农芸娘',
    hint: '生菜摘完接着种番茄。挑两颗圆的，掏空了盛嫩叶。',
    ask: '今儿的花都卖完了，留一对番茄盏让我摆在空花篮里吧。',
    thanks: '一路上三个人来问这是什么花，等我到家，孙女已经吃掉一朵了。',
  },
  'radish-scallion': {
    name: '胭脂葱', dish: '萝卜丝饼', guest: '更夫钟叔',
    hint: '拔完萝卜种一丛小葱，切碎了和萝卜丝一起下锅煎。',
    ask: '刚敲完二更，给我两个热饼吧。一个给东街守门的老哥。',
    thanks: '我还没敲门，他就闻着葱香出来了。今晚这条街可真静。',
  },
  'radish-rice': {
    name: '珍珠稻', dish: '砂锅萝卜饭', guest: '陶工小满',
    hint: '萝卜收完再插秧。新米和萝卜丁焖一锅，锅巴留给我。',
    ask: '新烧的砂锅头回开火，想请你焖一锅萝卜饭试试。',
    thanks: '揭开盖子，锅底结了一整张金黄的脆壳。明天我给摊上也烧一只！',
  },
  'tomato-wheat': {
    name: '晚霞麦', dish: '番茄汤面', guest: '说书人柳先生',
    hint: '番茄架下续种小麦。手擀的面条宽一些，才挂得住番茄汤。',
    ask: '刚说到侠客夜过石桥，嗓子哑了。来碗汤面，让听众猜猜后文。',
    thanks: '面还没吃完，客人们编了三种结局。有一个比我的还精彩！',
  },
  'tomato-berry': {
    name: '朱露草莓', dish: '双红冰沙', guest: '绣娘锦秋',
    hint: '番茄摘完种草莓。两种红调在一起，是晚霞最亮的那一笔。',
    ask: '想绣一幅晚霞。给我一杯莓果和番茄打的冰沙，先别搅匀。',
    thanks: '冰化了，杯底还留着一抹红。对，就是这个色，我这就回去挑线。',
  },
  'wheat-radish': {
    name: '蜜心萝卜', dish: '萝卜酥角', guest: '药师白翁',
    hint: '麦收后种萝卜。新萝卜切成丝，包进层层起酥的面皮里。',
    ask: '药铺的小学徒第一次独自看店。要两只酥角，算我给他的贺礼。',
    thanks: '他把大的一只留给了我。收徒这么久，头一回听他喊师父。',
  },
  'wheat-goldrice': {
    name: '麦香金穗', dish: '金穗蒸糕', guest: '磨坊石嫂',
    hint: '麦田里接着种金穗稻，磨成两色粉，趁热叠着蒸。',
    ask: '石磨今天歇工。我想尝尝麦粉和金米粉蒸出的糕，有没有分层？',
    thanks: '掰开一看，一道白一道金。明早我就把试磨的两袋粉送来！',
  },
  'berry-lettuce': {
    name: '莓边生菜', dish: '莓香鲜蔬盏', guest: '画师小墨',
    hint: '草莓地里接种生菜，等菜叶泛出一圈粉，就能配鲜莓了。',
    ask: '拌一盏生菜和草莓，先别浇汁。我得赶紧画下叶子边上那圈红。',
    thanks: '画了半天，竟把盘子画成了一片荷塘。那几颗草莓就当是小红鱼。',
  },
  'berry-apple': {
    name: '绯心苹果', dish: '莓心烤苹果', guest: '果农秋婆',
    hint: '在莓地栽棵苹果树。等苹果熟透，填一勺莓酱慢慢烤。',
    ask: '给我烤一个软些的苹果吧。中间的莓酱要烫得冒小泡才好。',
    thanks: '我小时候守着炉子等的，就是这股香气。果园里的小炉子也该生火了。',
  },
  'apple-berry': {
    name: '花露草莓', dish: '苹果草莓串', guest: '驿使阿捷',
    hint: '苹果收完再种草莓。脆苹果、软草莓，串起来一口一个。',
    ask: '最后一封信终于送到了。给我两串糖果子，收信人也想尝一串。',
    thanks: '她边吃边写了回信。我明早又得跑一趟，幸好还剩一串！',
  },
  'apple-goldrice': {
    name: '果香金穗', dish: '桂香苹果粥', guest: '木匠鲁叔',
    hint: '果园里轮种金穗稻。粥里卧几片苹果，出锅撒一点桂花。',
    ask: '桥头新装了木长椅。煮一碗苹果粥吧，我去坐着等第一位客人。',
    thanks: '一碗粥还没喝完，长椅就坐满了。明天得把另一边也补上。',
  },
  'goldrice-rice': {
    name: '月白稻', dish: '双稻荷叶饭', guest: '笛师清和',
    hint: '金穗稻收好，再种一茬普通水稻。两种米各一半，荷叶包起来。',
    ask: '今晚要在湖心吹笛。想带一包荷叶饭，金米白米各占一边。',
    thanks: '展开荷叶，月亮正好照在白米上。我给今天这首曲子取名叫《双穗》。',
  },
  'goldrice-apple': {
    name: '金盏苹果', dish: '金米苹果酥', guest: '糖画师甜娘',
    hint: '金穗稻后栽的苹果，皮像糖画一样亮。把果片铺到米酥上试试。',
    ask: '想给糖兔子配一轮太阳。那只苹果酥上，果片能排成一圈吗？',
    thanks: '小客人说这是兔子抱月亮。好呀，下次我就画个月宫给它住。',
  },
} as const satisfies Record<TrialId, {
  name: string; dish: string; guest: string; hint: string; ask: string; thanks: string
}>

export function routesFor(menu: TrialMenu) {
  return menu.expanded ? trialIds : riceIds
}

// 仅预告当前搭配。旧服务没有扩展记录时，只提示原来的两种水稻后茬。
export function trialResult(previous?: CropId | null, crop?: CropId, expanded = false): TrialId | undefined {
  if (!previous || !crop) return
  return (expanded ? trialIds : riceIds).find(id => {
    const [first, next] = trialPair(id)
    return previous === first && crop === next
  })
}

// 田地、进度列表和育种手记共用当前外观。试育未收获时，不能提前展示为变种。
export function plotArt(farm: Farm, plot: number) {
  const bed = farm.beds[plot - 1]
  const crop = bed && farm.crops.find(c => c.id === bed.crop)
  if (!bed || !crop) return
  const trial = farm.trial
  const recipe = !bed.strain && trial?.plot === plot
    ? trialResult(trial.previous[plot - 1], bed.crop, trial.expanded) : undefined
  const variant = bed.strain === 'grow' || bed.strain === 'stable'
  const suffix = bed.strain === 'trial' ? ' · 试育中' : bed.strain === 'grow' ? ' · 复种中' : ''
  const name = variant && crop.line ? crop.line.variant : crop.name
  return { crop, recipe, variant, title: recipe ? heirlooms[recipe].name : name + suffix }
}

export function trialGroups(farm: Farm, trial: TrialMenu) {
  const known = new Set(trial.recipes.map(r => r.id))
  const routes = routesFor(trial)
  const crops = new Map(farm.crops.map(c => [c.id, c]))
  return farm.crops.flatMap(first => {
    const pairs = routes.filter(id => trialPair(id)[0] === first.id).map(id => {
      const next = crops.get(trialPair(id)[1])!
      const plots = Math.max(first.plots, next.plots)
      return { id, next, plots, locked: plots > farm.beds.length, known: known.has(id) }
    })
    if (!pairs.length) return []
    const learned = pairs.filter(p => p.known).length
    const required = Math.min(...pairs.map(p => p.plots))
    const label = first.name + ' · ' + (required > farm.beds.length ? required + ' 块田开放' : learned + '/' + pairs.length)
    // 每页优先提示能直接尝试且尚未学会的路线。未扩建的组合只能预览。
    const suggested = pairs.find(p => !p.known && !p.locked) ?? pairs.find(p => !p.locked) ?? pairs[0]!
    return [{ id: first.id, first, pairs, label, suggested }]
  })
}
