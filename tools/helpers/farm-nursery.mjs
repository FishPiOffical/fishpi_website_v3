import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// 独立列出八组和前茬/共边配方，确保更换顺序或图标时不会串种。
const families = [
  'scallion/rice/前/玉白葱 lettuce/scallion/前/奶油生菜 bokchoy/radish/邻/红心白菜 spinach/wheat/前/翡翠菠菜 cabbage/grape/邻/霞纹甘蓝 iceplant/cress/邻/琉璃冰菜',
  'radish/scallion/邻/玫心萝卜 potato/wheat/前/金皮土豆 sweetpotato/soy/前/蜜瓤红薯 taro/cress/邻/雪点芋头 yam/corn/前/白玉山药 lily/mint/邻/露心百合',
  'tomato/lettuce/邻/灯笼番茄 cucumber/scallion/前/月牙黄瓜 pepper/tomato/邻/朝霞椒 pumpkin/potato/前/星斑南瓜 eggplant/perilla/邻/墨玉茄 melon/soy/前/金丝甜瓜',
  'wheat/radish/前/云絮麦 rice/wheat/前/月光稻 soy/wheat/邻/翠珠豆 corn/pumpkin/邻/彩穗玉米 buckwheat/soy/前/霜花荞麦 goldrice/sunflower/邻/日轮金稻',
  'cherry/daisy/邻/双子樱桃 grape/wheat/前/琥珀葡萄 berry/mint/邻/初雪草莓 apple/sunflower/邻/蜜心苹果 peach/rapeseed/前/晚霞桃 pear/lily/邻/霜雪梨',
  'daisy/lettuce/前/铃铛雏菊 sunflower/rice/邻/夕照葵 rapeseed/wheat/前/春金菜花 lavender/mint/邻/晚星薰衣草 rose/bokchoy/前/晨露玫瑰 peony/daisy/邻/雪顶牡丹',
  'mint/lettuce/前/霜尖薄荷 basil/tomato/邻/紫梢罗勒 rosemary/potato/前/银叶迷迭香 perilla/cucumber/邻/赤脉紫苏 lemongrass/rice/前/柚香柠檬草 vanilla/lavender/邻/星点香荚兰',
  'cress/rice/前/碧梗水芹 chestnut/cress/邻/冰糖荸荠 caltrop/cress/前/燕尾菱 cane/caltrop/邻/青玉茭白 lotus/chestnut/邻/花窗莲藕 gorgon/lotus/前/珠光芡实',
]
const map = [17,13,14,15,16,21, 18,1,2,3,10,22, 19,4,5,6,11,23, 20,7,8,9,12,24]
function neighbors(id) {
  const a = map.indexOf(id)
  return map.filter((_, b) => Math.abs(Math.floor(a / 6) - Math.floor(b / 6)) + Math.abs(a % 6 - b % 6) === 1)
}

function sample(farm, crops, names) {
  const lines = families.flatMap((group, i) => group.split(' ').map((entry, n) => {
    const [crop, partner, condition, variant] = entry.split('/')
    const grade = Math.max(1, n)
    const found = crop === 'lettuce'
    return { crop, grade, partner, family: names[i], variant, adjacent: condition === '邻', season: '春', use: '花市',
      unlocked: grade < 5 || crop === 'goldrice' || i === 0, soil: Math.ceil(grade / 2),
      found, tries: +found, grown: found ? 2 : 0, fresh: found }
  }))
  const items = ids => ids.map(id => {
    const { grade } = lines.find(c => c.crop === id)
    return { ...farm.crops[0], id, name: id, stock: id === 'lettuce' ? 3 : 0,
      plots: id === 'goldrice' ? 24 : [0, 6, 9, 12, 16, 20][grade] }
  })
  const beds = Array(24).fill(null)
  beds[13] = { ...farm.beds[0], crop: 'radish' }
  const soil = beds.map((_, i) => ({ rank: i === 1 ? 3 : 1, cost: i === 1 ? 0 : 6, neighbors: neighbors(i + 1),
    days: 18, kinds: 6, previous: 'scallion', sign: i === 1 ? 'lettuce' : '', need: '' }))
  const workshop = { made: [], placed: {}, windmill: 'lettuce' }
  return { ...farm, beds, level: 50, nextXp: null, crops: items(crops.cropIds),
    nursery: { version: 1, week: '2026-12-21', extraCrops: items(crops.extraCropIds), slots: 2, lines, soil, workshop } }
}

export async function checkNursery({ farm, home, pondState, decodeFarm, decodePond, decodeTown, ApiError, crops, labels, utils }) {
  const data = sample(farm, crops, labels.families)
  const value = decodeFarm(data)
  assert.equal(value.crops.length, 48)
  assert.equal(value.crops.filter(c => c.unlocked).length, 42)
  assert.equal(value.used, 3)
  assert.equal(value.nursery.soil[1].sign, 'lettuce')
  const bok = value.crops.find(c => c.id === 'bokchoy').line
  assert.deepEqual(utils.openSpots(value, bok), [2,13,15])
  assert.equal(utils.choosePlot(value, 'bokchoy', 0), 2)
  assert.equal(utils.choosePlot(value, 'bokchoy', 15), 15)
  assert.equal(utils.matches(value, bok, 3), false)
  assert.equal(utils.matches(value, { ...bok, tries: 1 }, 3), true)
  assert.equal(utils.openSpots(value, value.crops.find(c => c.id === 'lettuce').line).length, 23)
  const active = structuredClone(data)
  active.beds[1] = { ...active.beds[13], crop: 'bokchoy', strain: 'trial' }
  active.beds[13] = null
  const growing = decodeFarm(active)
  assert.deepEqual(growing.nursery.growing, ['bokchoy'])
  assert.match(utils.busy(growing.nursery, bok), /正在培育/)
  const art = await readFile(new URL('../../src/components/farm/nursery/plants.svg', import.meta.url), 'utf8')
  const ids = [...art.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(ids).size, ids.length)
  for (const id of [...crops.extraCropIds, ...crops.allCropIds.map(id => id + '-v')]) assert.ok(ids.includes(id), id)
  for (const [, ref] of art.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) assert.ok(ids.includes(ref), ref)
  assert.equal(decodeFarm(farm).nursery, undefined)
  for (const edit of [
    n => n.version++, n => n.slots--, n => n.lines.pop(), n => n.extraCrops.pop(),
    n => n.extraCrops[0].stock = -1, n => n.extraCrops[0].id = 'lettuce',
    n => n.lines[0].unlocked = false, n => n.lines.find(l => l.crop === 'goldrice').unlocked = false,
    n => n.lines[0].tries = 4, n => n.lines[0].grown = 2, n => n.lines[0].fresh = true,
    n => n.lines[1].tries = 2, n => n.lines[3].grade = 1, n => n.lines[2].partner = 'bokchoy',
    n => n.soil[1].rank = 2, n => n.soil[0].days = 19, n => n.soil[0].sign = 'lettuce',
    n => n.soil[0].neighbors.pop(), n => n.soil[0].cost = 12, n => n.soil[1].sign = 'bokchoy',
    n => n.workshop.made.push('sunflower'), n => n.workshop.placed.yard = 'lettuce',
    n => n.workshop.windmill = 'sunflower', n => n.week = '2026-12-22',
    (n, f) => f.beds[9] = f.beds[1], (n, f) => f.beds[1].strain = 'grow',
  ]) {
    const broken = structuredClone(active)
    edit(broken.nursery, broken)
    assert.throws(() => decodeFarm(broken), ApiError, String(edit))
  }
  const week = '2026-12-21'
  const pick = { crop: 'lettuce', variant: '奶油生菜', use: '奶香菜卷', fresh: true }
  const source = { dish: 'clear-cup', role: 'cook', stars: 3, ticket: '私有', userId: '2' }
  const run = { crop: 'lettuce', guest: 'herb', fresh: true, route: 'expression' }
  const page = { ...run, destination: 'bridge', byCar: false, decoration: 'box', source, motif: 'foot', dye: true, day: week }
  const visit = { week, day: week, crop: 'lettuce', style: 'carry', guest: 'herb' }
  const fair = { skills: ['expression'], choices: [pick], week, active: run, pages: [page], visits: [visit] }
  const town = { ...home, fair, farm: { ...home.farm, workshop: { made: ['lettuce'], placed: { yard: 'lettuce' }, windmill: '' },
    extraGoods: [{ id: 'potato', name: '土豆', stock: 0, total: 15 }] } }
  const result = decodeTown(town)
  assert.equal(result.farm.goods.at(-1).id, 'potato')
  assert.equal(result.farm.workshop.placed.yard, 'lettuce')
  assert.deepEqual(result.fair.pages[0].source, { dish: 'clear-cup', role: 'cook', stars: 3 })
  assert.equal(result.fair.visits[0].crop, 'lettuce')
  assert.equal(decodeTown(home).fair, undefined)
  for (const patch of [
    { week: '2026-12-14' }, { visits: [visit, visit] }, { visits: [{ ...visit, week: '2026-11-30' }] },
    { choices: [] }, { choices: [pick, pick] }, { choices: [{ ...pick, crop: 'not-yet' }] },
    { active: { ...run, source } }, { pages: [{ ...page, source: { ...source, stars: 0 } }] },
    { active: { ...run, destination: 'night' } }, { pages: Array(13).fill(page) },
    { skills: ['expression', 'expression'] }, { skills: ['retired'] },
  ]) assert.throws(() => decodeTown({ ...town, fair: { ...fair, ...patch } }), ApiError)
  const month = { month: '2026-12', flowers: 1, lanterns: 2 }
  const scene = { month: '2026-12', week, choice: 'flowers', months: [month] }
  function pond(data = {}, voted = true) {
    return decodePond({ ...pondState, craft: 'lettuce', ferry: { ...pondState.ferry, contributed: voted, scenery: { ...scene, ...data } } })
  }
  assert.equal(pond().craft, 'lettuce')
  assert.equal(pond().ferry.scenery.choice, 'flowers')
  assert.equal(pond({ month: '2027-01' }).ferry.scenery.months[0].month, '2026-12')
  assert.throws(() => pond({}, false), ApiError)
  for (const bad of [{ month: '2026-00' }, { month: '2026-11' }, { months: [month, month] },
    { months: [{ ...month, flowers: 0, lanterns: 0 }] }, { choice: 'votes' }]) assert.throws(() => pond(bad), ApiError)
  console.log('48 条育种配方、87 个图标、旧目录、邻作跨片、花市匿名来源、渡口月景校验通过')
  return { data, town }
}

export async function checkNurseryCommands({ data, town, auth, store, game, ApiError }) {
  const writes = []
  auth.accessToken = 'farm-fixture'
  let offline = true
  const original = globalThis.farmTransport
  globalThis.farmTransport = (path, init) => {
    if (init.method !== 'POST') return { code: 0, data: path.endsWith('/farm') ? data : town }
    writes.push({ path, body: init.body, key: init.headers['Idempotency-Key'] })
    if (offline) throw new ApiError('未确认', 0)
    return { code: 0, data: { action: path.split('/').at(-1), message: '已完成' } }
  }
  try {
    await store.enter()
    await game.enter()
    assert.equal(store.state.crops.length, 48)
    await store.submit('craft', { crop: 'lettuce', count: 3 })
    const command = store.pending
    assert.equal(game.crossPending, true)
    const visit = { crop: 'lettuce', style: 'carry', farmRevision: data.revision, day: town.day }
    assert.equal(await game.submit('fair-visit', visit), false)
    assert.equal(writes.length, 1)
    store.leave()
    auth.accessToken = 'token-rotated'
    await store.enter()
    assert.equal(store.pending.key, command.key)
    offline = false
    await store.recover()
    assert.deepEqual(writes[1], writes[0])
    assert.deepEqual(JSON.parse(writes[1].body), { crop: 'lettuce', count: 3, revision: data.revision })
    assert.equal(game.crossPending, false)
    for (const action of ['water', 'fertilize', 'harvest']) {
      assert.ok(await store.submit(action, { plot: 0 }))
      assert.deepEqual(JSON.parse(writes.at(-1).body), { plot: 0, nurseryVersion: 1, revision: data.revision })
    }
    offline = true
    await game.submit('fair-visit', visit)
    assert.equal(store.blocked, true)
    assert.equal(await store.submit('breed', { crop: 'lettuce', plot: 1, mode: 'stable' }), false)
    assert.equal(writes.at(-1).path, '/api/v3/me/town/fair-visit')
    auth.revision++
    auth.accessToken = null
    assert.equal(game.pending, null)
    assert.equal(game.state, null)
    assert.equal(store.state, null)
    assert.equal(store.crossPending, false)
  } finally {
    game.leave()
    store.leave()
    globalThis.farmTransport = original
  }
  console.log('育种版本声明、工坊原键恢复、跨页待核对和换号清理通过')
}
