import { cultivationImage } from '../src/utils/cultivationImages.ts'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<dialog open><main id="app"></main><div id="item-hints"></div></dialog>', { pretendToBeVisual: true })
for (const name of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'MutationObserver', 'AbortController', 'innerWidth', 'innerHeight']) {
  globalThis[name] = window[name]
}
const { createApp, defineComponent, h, nextTick, ref } = await import('vue')
let motionAllowed = true
const listeners = new Set()
window.matchMedia = () => ({
  get matches() { return motionAllowed },
  addEventListener: (_, callback) => listeners.add(callback),
  removeEventListener: (_, callback) => listeners.delete(callback),
})
const animations = []
window.HTMLElement.prototype.animate = function (frames, options) {
  const animation = { frames, options, cancel() { this.cancelled = true } }
  animations.push(animation)
  return animation
}

const source = file => new URL('../src/components/cultivation/' + file, import.meta.url).pathname
const Avatar = defineComponent({
  props: ['direction', 'walking', 'look', 'dye', 'size', 'relic', 'variant'],
  setup(props) { return () => h('i', {
    'data-direction': props.direction, 'data-walking': props.walking, 'data-dye': props.dye, 'data-hair': props.look?.face?.hair, 'data-avatar': '',
    'data-fisher': props.look.robe && props.look.hat && props.look.basket ? 'true' : 'false', 'data-outfit': props.look.outfit, 'data-relic': props.relic, 'data-variant': props.variant,
  }) },
})
globalThis.mapAvatarStub = Avatar
const art = {
  './CultivationAvatar.vue': moduleUrl('export default globalThis.mapAvatarStub'),
  './paperDoll': await moduleFrom(source('paperDoll.ts')),
  './itemArt': await moduleFrom(source('itemArt.ts')),
}
art['./CultivationRelic.vue'] = await moduleFrom(source('CultivationRelic.vue'), { './itemArt': art['./itemArt'] })
const look = await moduleFrom(source('CultivationLook.vue'), art)
const visitorDetails = await moduleFrom(source('CultivationVisitorDetails.vue'), { './CultivationLook.vue': look })
const terrain = await moduleFrom(source('CultivationTerrain.vue'), { ...art, './CultivationLook.vue': look })
const petLabels = await moduleFrom(source('../pets/petActivityStatus.ts'), { './usePetClock': moduleUrl('export function petDuration() {}') })
const material = {
  './MaterialIcon.vue': await moduleFrom(source('MaterialIcon.vue')),
  './materialDescription': await moduleFrom(source('materialDescription.ts')),
  './monsterDrops': await moduleFrom(source('monsterDrops.ts'), { './materialDescription': await moduleFrom(source('materialDescription.ts')) }),
}
const rewards = { ...material, './RegionLoot.vue': await moduleFrom(source('RegionLoot.vue'), material) }
const WorldPanel = (await import(await moduleFrom(source('WorldPanel.vue'), {
  ...art, ...rewards, './CultivationLook.vue': look, './CultivationTerrain.vue': terrain, './CultivationVisitorDetails.vue': visitorDetails,
  './gearDetails': await moduleFrom(source('gearDetails.ts'), material),
  './RegionDrops.vue': await moduleFrom(source('RegionDrops.vue'), rewards),
  './PetBattleHelp.vue': await moduleFrom(source('PetBattleHelp.vue'), material),
  './PetHomeGrowth.vue': await moduleFrom(source('PetHomeGrowth.vue'), { '@/components/pets/petActivityStatus': petLabels }),
  './RegionExplore.vue': await moduleFrom(source('RegionExplore.vue'), material),
  '@/utils/time': await moduleFrom(new URL('../src/utils/time.ts', import.meta.url).pathname),
}))).default
const ItemHint = (await import(await moduleFrom(source('CultivationItemHint.vue')))).default
const regions = ['青竹谷', '云栖山', '赤霞岭', '碧落泽', '流光原', '太虚境', '星罗海', '九霄台', '天门墟'].map((name, id) => ({ id, name, width: 5, height: 5 }))
const normalLoot = { herb: 0, beast: 4, catalysts: [1, 0, 0, 0], stones: 100, food: 0, reagents: { marrow: 1 } }
const eliteLoot = { herb: 4, beast: 12, catalysts: [3, 0, 0, 0], stones: 300, food: 1 }
Object.assign(regions[0], { ordinaryName: '竹影狼', eliteName: '碧鬃狼王', ordinaryLoot: normalLoot, eliteLoot })
Object.assign(regions[1], { ordinaryName: '云纹鹿', eliteName: '云顶金猿', ordinaryLoot: { ...normalLoot, stones: 200 }, eliteLoot: { ...eliteLoot, stones: 600 } })
const exploration = [
  { event: '遇见灵草药脉', chance: 45, herb: 8, beast: 0, common: 1, stoneUnits: 0, food: 0 },
  { event: '发现灵石矿脉', chance: 35, herb: 2, beast: 0, common: 0, stoneUnits: 2, food: 0 },
  { event: '帮助山间药师', chance: 20, herb: 4, beast: 2, common: 1, stoneUnits: 1, food: 1 },
]
const catalog = {
  world: { regions, themes: [], exploration, normalFoodChance: 20, treasureBeast: 3, eliteCatalystOdds: [70, 20, 10, 0], limits: { normal: 6, elite: 2, explore: 3 } },
  catalysts: ['普通药引', '精制药引', '珍稀药引', '极品药引'],
  grades: ['下品', '中品', '上品', '极品'], odds: [[80, 18, 2, 0], [0, 82, 16, 2], [0, 0, 85, 15], [0, 0, 0, 100]],
  pills: [], hunt: { dewHours: 2, gritHours: 4 },
  realms: [{ id: 0, herbName: '青节竹髓', beastName: '青狼牙', stoneRate: 100, reagents: { dew: '青竹露', grit: '溪石砂', marrow: '竹影狼髓' } },
    { id: 1, herbName: '卧云芝', beastName: '云纹灵骨', stoneRate: 200, reagents: { dew: '云露', grit: '云砂', marrow: '云纹鹿髓' } }],
  gear: { items: [{ id: 'fisher', name: '烟波钓客' }] },
  journey: { seeds: [{ region: 8, dye: 'map-red', swatch: '#ae5544' }, { region: 7, dye: 'map-blue', swatch: '#5577aa' }] },
}
const trip = ref(undefined), hunting = ref(false), realm = ref(0)
const practiceVisit = ref(), initialSection = ref()
const actor = ref('A'), mounted = ref(true), locked = ref(false), writes = []
const readings = []
const world = ref({ region: 0, x: 2, y: 2, monsters: [], nearby: [], daily: {}, fusion: {}, collection: [], recent: [] })
const gear = ref({ robe: true, hat: true, basket: true, sword: true })
const dye = ref('map-red')
const app = createApp({ render: () => mounted.value ? h(WorldPanel, {
  key: actor.value, catalog, variant: 'female', mode: '大地图', locked: locked.value, practiceVisit: practiceVisit.value, initialSection: initialSection.value,
  player: { realm: realm.value, hp: 1000, serverNow: 1000, food: 1, expedition: trip.value, hunting: hunting.value, journey: { seeds: [], plot: null }, world: world.value, gear: { owned: [], paperDoll: gear.value, equipped: { outfit: '', dye: dye.value, relic: 'wood-seal' } } },
  onCommand(input) { locked.value = true; writes.push(input) },
  onReadEncounter(region, path, trigger, source = 'explore') { readings.push({ region, path, trigger, source }) },
}) : null })
app.component('RouterLink', { setup(_, { slots }) { return () => h('a', {}, slots.default?.()) } })
app.mount('#app')
const hintApp = createApp(() => h(ItemHint, { host: document.getElementById('app') }))
hintApp.mount('#item-hints')
const tile = (x,y) => document.querySelectorAll('.cult-map button')[y*5+x]
const avatar = () => document.querySelector('.terrain-player i')
const marker = () => document.querySelector('.terrain-player')
const walking = () => avatar().dataset.walking === 'true'
const modeButton = name => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === name)
const tileCard = () => document.querySelector('[aria-label="地块道友"]')
function update(x, y) { world.value = { ...world.value, x, y }; locked.value = false; return nextTick() }
async function choose(id) {
  const picker = document.querySelector('.region-picker select')
  picker.value = String(id)
  picker.dispatchEvent(new window.Event('change'))
  await nextTick()
}
const tooltip = () => document.querySelector('[role="tooltip"]')
async function showMonsterHint(element, keyboard = false) {
  assert.ok(element, '首屏提供魔兽掉落提示点')
  // jsdom 不做排版，只为实际挂载的触发点提供坐标。
  element.getClientRects = () => element.isConnected ? [element.getBoundingClientRect()] : []
  if (keyboard) {
    element.focus()
    assert.equal(document.activeElement, element, '可用键盘聚焦魔兽')
  } else {
    element.dispatchEvent(new window.PointerEvent('pointerover', { pointerType: 'mouse', bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 220))
  }
  await nextTick()
  assert.notEqual(tooltip().style.display, 'none')
  return tooltip().textContent
}

try {
  assert.equal(walking(), false)
  assert.equal(avatar().dataset.dye, '#ae5544')
  assert.equal(avatar().dataset.relic, 'wood-seal')
  assert.equal(avatar().dataset.variant, 'female')
  assert.equal(avatar().dataset.direction, 'se')
  assert.equal(tile(2,2).disabled, true)
  assert.equal(document.querySelectorAll('.terrain-player').length, 1)

  const publicLook = { robe: true, hat: false, basket: true, sword: false, face: { shape: 'heart', skin: 'rose', hair: 'twin', eyes: 'smile' } }
  const nearby = [
    { x: 1, y: 1, name: '望舒', outfit: 'future-cloud', dye: '', paperDoll: null },
    { x: 1, y: 1, name: '小葵', outfit: '', dye: 'map-blue', relic: 'mist-bell', paperDoll: publicLook },
    { x: 1, y: 1, name: '听雪', outfit: 'fisher', dye: 'leaf-dye', relic: 'tide-seal', paperDoll: null, face: { ...publicLook.face, hair: 'pony' }, portraitVariant: 'female' },
    { x: 1, y: 1, name: '晚晴', outfit: '', dye: '', paperDoll: null },
    { x: 2, y: 2, name: '秋白', outfit: 'future-cloud', dye: '', paperDoll: null },
    { x: 2, y: 2, name: '归舟', outfit: '', dye: '', paperDoll: publicLook },
    { x: 2, y: 2, name: '见山', outfit: 'fisher', dye: '', paperDoll: null },
    { x: 0, y: 1, name: '青禾', outfit: 'unknown-outfit', dye: '', paperDoll: null },
    { x: 0, y: 1, name: '轻帆', outfit: 'future-cloud', dye: '', paperDoll: null },
  ]
  world.value = { ...world.value, nearby, monsters: [{ x: 2, y: 2, name: '碧鬃狼王', target: 'elite', hp: 48, maxHp: 480 },
    { x: 4, y: 4, name: '竹影狼', target: 'normal', hp: 10, maxHp: 10 }] }
  await nextTick()
  const painted = (x,y) => tile(x,y).querySelectorAll('[data-avatar]')
  assert.equal(painted(1,1).length, 2, '普通格最多画两位，人数仍包含其余道友')
  assert.equal(painted(2,2).length, 1, '自己与魔兽同格时仍给一位道友留出位置')
  assert.ok(tile(2,2).querySelector('img.terrain-marker'))
  assert.equal(tile(4,4).querySelector('img.terrain-marker'), null, '旧响应中的普通怪也不会作为固定目标')
  assert.match(tile(1,1).textContent, /4\s*人/)
  assert.match(tile(2,2).textContent, /3\s*人/)
  assert.match(tile(0,1).textContent, /2\s*人/)
  const drawn = tile(1,1).querySelector('i[data-hair]')
  assert.equal(drawn.dataset.hair, 'twin')
  assert.equal(drawn.dataset.fisher, 'true', '旧存档单独背鱼篓的道友在地图上也穿整套钓客服')
  assert.equal(drawn.dataset.dye, '#5577aa', '同格道友只采用各自公开的面容与染方')
  assert.equal(tile(1,1).querySelector('[data-avatar]').dataset.relic, 'mist-bell')
  assert.equal(drawn.dataset.variant, 'male', '旧道友没有款式字段时不能套用观看者的女款')
  const fixed = tile(1,1).querySelector('[data-relic=tide-seal]')
  assert.equal(fixed.dataset.fisher, 'true', '旧固定钓客服也走统一人物立绘')
  assert.equal(fixed.dataset.hair, 'knot', '固定装扮只使用默认面容，不取私有捏脸')
  assert.equal(fixed.dataset.variant, 'female')
  assert.equal(fixed.dataset.dye, '#588260')
  assert.equal(painted(0,1).length, 0, '未知服装不借用其他人的画稿')
  assert.match(tile(0,1).getAttribute('aria-label'), /青禾/)

  assert.equal(tooltip().style.display, 'none')
  assert.equal(document.querySelector('.drop-guide'), null, '打开大地图不会直接铺开物产表')
  const normalHint = name => document.querySelector('[data-item-name="' + name + '"]')
  const wolfHint = await showMonsterHint(normalHint('竹影狼'))
  assert.match(wolfHint, /青狼牙\s*[×x]\s*4/)
  assert.match(wolfHint, /100/)
  assert.match(wolfHint, /20%/, '普通怪的额外掉落机会来自目录')
  assert.equal(tile(2,2).getAttribute('aria-disabled'), 'true', '首领与本人同格时仍可聚焦查掉落')
  const kingHint = await showMonsterHint(tile(2,2), true)
  assert.match(kingHint, /碧鬃狼王/)
  assert.match(kingHint, /青狼牙\s*[×x]\s*12/)
  assert.match(kingHint, /全队|公共/)
  tile(2,2).click()
  assert.deepEqual(writes, [], '查看首领资料、点击不能移动的本人格均不触发参战或移动')

  await choose(1)
  assert.ok(document.querySelector('.map-preview'))
  assert.equal(document.querySelector('.terrain-player,.cult-map .terrain-marker'), null, '预览未进入的地图不会搬用当前人物和首领的位置')
  assert.equal(document.querySelector('.boss-profile progress'), null, '预览图鉴不展示实际地图的首领血量')
  assert.equal(normalHint('碧鬃狼王'), null)
  assert.equal(tooltip().textContent, '', '切换目的地收起已离开区域的提示')
  assert.equal(modeButton('准备迎战'), undefined)
  const localPreview = await showMonsterHint(normalHint('云纹鹿'), true)
  assert.match(localPreview, /云纹灵骨\s*[×x]\s*4/)
  assert.doesNotMatch(localPreview, /青狼牙/)
  assert.ok(modeButton('进入区域').disabled, '仅预览时未解锁区域仍不能进入')
  await choose(0)
  assert.deepEqual(writes, [], '浏览其他地图的魔兽图鉴不改变玩家实际位置')

  modeButton('查看道友').click()
  await nextTick()
  assert.equal(tile(2,2).disabled, false, '查看时允许选自己的格子')
  assert.equal(tile(4,4).disabled, true)
  tile(2,2).click()
  await nextTick()
  assert.equal(tile(2,2).getAttribute('aria-pressed'), 'true')
  const listedPeople = () => [...tileCard().querySelectorAll('li strong')].map(el => el.textContent)
  assert.deepEqual(listedPeople(), ['秋白', '归舟', '见山'], '共格人数、名片和顺序包含未知装扮')
  assert.equal(tile(2,2).querySelector('[data-avatar]').dataset.hair, 'twin', '绘制名额优先给可见装扮')
  tile(0,1).click()
  await nextTick()
  assert.deepEqual(listedPeople(), ['青禾', '轻帆'])
  assert.equal(tileCard().querySelector('[data-avatar], img'), null, '所有装扮未知时名片仍可查看，不借用默认立绘')
  tile(1,1).click()
  await nextTick()
  assert.deepEqual(listedPeople(), ['望舒', '小葵', '听雪', '晚晴'])
  const rosterEntry = [...document.querySelectorAll('.cult-list details')].find(node => node.querySelector('summary')?.textContent.startsWith('听雪'))
  assert.ok(rosterEntry)
  assert.equal(rosterEntry.querySelector('[data-avatar]'), null, '折叠的道友名片不挂载人物图层')
  rosterEntry.open = true
  rosterEntry.dispatchEvent(new window.Event('toggle'))
  await nextTick()
  assert.equal(rosterEntry.querySelector('[data-avatar]').dataset.variant, 'female')
  assert.equal(tileCard().textContent.includes('归舟'), false)
  world.value = { ...world.value, nearby: nearby.map(p => p.name === '小葵'
    ? { ...p, portraitVariant: 'female', outfit: 'bamboo-traveler', paperDoll: { ...publicLook, basket: false, face: { ...publicLook.face, hair: 'braid' } } }
    : p) }
  await nextTick()
  for (const view of [tile(1,1), tileCard()]) {
    assert.ok(view.querySelector('[data-hair=braid]'), '现有道友换装后，地块与打开的名片都随快照更新')
    assert.ok(view.querySelector('[data-outfit=bamboo-traveler][data-hair=braid][data-variant=female]'), '从穿戴槽恢复整套青篁行者并跟随道友自己的最新脸型及款式')
    assert.equal(view.querySelector('[data-hair=twin]'), null)
  }
  world.value = { ...world.value, nearby: nearby.filter(p => p.y !== 1) }
  await nextTick()
  assert.match(tileCard().textContent, /这块地上暂时没有其他道友/)
  assert.equal(tileCard().textContent.includes('小葵'), false, '刷新后不留已走道友的资料')
  assert.equal(tile(1,1).disabled, true)
  assert.deepEqual(writes, [], '切换查看、选格和刷新均不发移动命令')

  tile(2,2).click()
  await nextTick()
  world.value = { ...world.value, region: 1 }
  await nextTick()
  assert.equal(modeButton('地块移动').getAttribute('aria-pressed'), 'true')
  assert.equal(tileCard(), null, '换图清理选格，即使新图的相同坐标也有道友')
  modeButton('查看道友').click(); await nextTick()
  tile(2,2).click(); await nextTick()
  modeButton('地块移动').click(); await nextTick()
  assert.equal(tileCard(), null)
  assert.equal(tile(2,2).getAttribute('aria-disabled'), 'true', '回到移动后，同格首领可以继续查看但不能原地移动')
  world.value = { ...world.value, region: 0, nearby: [], monsters: [] }
  await nextTick()
  await choose(2)
  world.value = { ...world.value, region: 1 }
  await nextTick()
  assert.equal(document.querySelector('.region-picker select').value, '2', '另一窗口换图后，当前正在预览的目的地仍是玩家手选的区域')
  assert.match(document.querySelector('.map-preview').textContent, /赤霞岭/)
  await choose(1)
  world.value = { ...world.value, region: 0 }
  await nextTick()
  assert.equal(document.querySelector('.region-picker select').value, '0', '查看角色所在图时仍跟随新的实际位置')
  assert.deepEqual(writes, [], '换图刷新仅更新显示')

  for (const [x,y,direction] of [[2,1,'n'], [3,1,'ne'], [3,2,'e'], [3,3,'se'], [2,3,'s'], [1,3,'sw'], [1,2,'w'], [1,1,'nw']]) {
    const count = writes.length
    tile(x,y).click()
    tile(4,4).click()
    await nextTick()
    assert.equal(writes.length, count+1, '同一轮更新中的重复点击只发一次移动')
    assert.deepEqual(writes.at(-1), { action: 'travel', region: 0, x, y })
    assert.equal(walking(), false, '等待确认时留在原格')
    assert.equal(marker().style.transform, 'translate(200%, 200%)')
    await update(x,y)
    const motion = animations.at(-1)
    assert.equal(avatar().dataset.direction, direction)
    assert.equal(walking(), true)
    assert.equal(motion.frames[0].transform, 'translate(200%, 200%)')
    assert.equal(motion.frames[1].transform, marker().style.transform)
    motion.onfinish()
    await nextTick()
    assert.equal(walking(), false)
    const previousCount = animations.length
    await update(2,2)
    assert.equal(animations.length, previousCount, '外部刷新坐标直接同步')
  }

  tile(2,1).click()
  await nextTick(); await update(2,2)
  assert.equal(walking(), false, '拒绝移动后不动')
  const before = writes.length
  tile(2,1).click()
  await nextTick()
  assert.equal(writes.length, before+1, '失败后允许再次移动')
  await update(2,1)
  const old = animations.at(-1)
  marker().getBoundingClientRect = () => ({ width: 50, height: 50 })
  globalThis.getComputedStyle = () => ({ transform: 'matrix(1,0,0,1,100,75)' })
  globalThis.DOMMatrixReadOnly = class { m41=100; m42=75 }
  tile(4,2).click()
  await nextTick(); await update(4,2)
  assert.equal(old.cancelled, true)
  assert.equal(animations.at(-1).frames[0].transform, 'translate(200%, 150%)', '连续转向从显示坐标开始')
  old.onfinish()
  await nextTick()
  assert.equal(walking(), true, '旧动画回调不能结束新动画')

  motionAllowed=false
  for (const listener of listeners) listener()
  await nextTick()
  assert.equal(walking(), false)
  const count = animations.length
  tile(1,1).click(); await nextTick(); await update(1,1)
  assert.equal(animations.length,count)
  assert.equal(marker().style.transform,'translate(100%, 100%)', '减少动态仍到达实际格子')

  motionAllowed=true
  tile(0,0).click(); await nextTick(); await update(0,0)
  const hiddenMotion = animations.at(-1)
  Object.defineProperty(document, 'hidden', { value:true, configurable:true })
  document.dispatchEvent(new window.Event('visibilitychange'))
  await nextTick()
  assert.equal(hiddenMotion.cancelled, true)
  assert.equal(walking(),false)

  Object.defineProperty(document, 'hidden', { value:false, configurable:true })
  tile(3,3).click(); await nextTick(); await update(3,3)
  const previousAccount = animations.at(-1)
  actor.value='B'; dye.value='map-blue'; await update(4,4)
  assert.equal(previousAccount.cancelled, true)
  assert.equal(avatar().dataset.dye, '#5577aa')
  assert.equal(avatar().dataset.direction,'se')
  assert.equal(walking(),false)
  const beforeRegion = animations.length
  world.value={...world.value,region:1}; await update(2,2)
  assert.equal(animations.length,beforeRegion)
  assert.equal(listeners.size,1)

  assert.equal(modeButton('地形').getAttribute('aria-pressed'), 'true')
  assert.equal(modeButton('前往迎战'), undefined)
  const beforeRoute = writes.length
  modeButton('选择路线').click(); await new Promise(resolve => setImmediate(resolve))
  assert.equal(modeButton('历练').getAttribute('aria-pressed'), 'true')
  assert.equal(document.activeElement, document.querySelector('.cult-choices legend'), '从地图打开路线后，焦点落在当前地区的历练选项')
  assert.equal(writes.length, beforeRoute, '选择路线只显示选项，确认出发才开始后台历练')
  const depart = () => document.querySelector('.cult-choices').closest('form').querySelector('[type=submit]')
  assert.equal(depart().disabled, true, '旧服务无历练能力时不可发新命令')
  const readButtons = () => [...document.querySelectorAll('.explore-route button')]
  assert.equal(readButtons().length, 0, '未知收录状态不能打开画页')
  const guidePage = { region: 1, path: 'scent', title: '松烟里的干草香', story: '旧宠领着你穿过山雾。', at: 1,
    companion: { id: '12', name: '旧宠', species: 'momota' } }
  world.value.encounterJournal = [guidePage]
  await nextTick()
  const [guideButton] = readButtons()
  assert.equal(readButtons().length, 1)
  assert.ok(document.querySelector('input[value=scent]').disabled)
  assert.equal(guideButton.type, 'button')
  guideButton.click()
  assert.deepEqual(readings.pop(), { region: 1, path: 'scent', trigger: guideButton, source: 'explore' }, '手边没有灵宠也可翻阅旧宠的画页')
  assert.ok(document.querySelector('input[value=footprints]').checked, '看携宠画页不切换独行选项')
  await choose(8)
  assert.equal(readButtons().length, 0, '切换预览不沿用上一张地图的收录')
  await choose(1)
  const pet = { id: '65', name: '阿团', species: 'yubingmiao' }
  const boss = { target: 'elite', name: '云顶金猿', generation: 14, hp: 960, maxHp: 960,
    x: 3, y: 1, autoBattle: false, hits: 0, counters: 0, charge: 0 }
  trip.value = { region: 1, path: 'footprints', companion: null, feed: false, startedAt: 0,
    battles: 0, encounters: 0, elapsedMs: 0, recent: [] }
  world.value = { ...world.value, companion: pet, monsters: [boss] }
  realm.value = 1
  const supplies = () => [...document.querySelectorAll('.cult-check')].find(label => label.textContent.includes('普通怪有奖时才用补给'))
  await nextTick()
  assert.equal(supplies(), undefined, '旧服务未提供补给保护时不展示未生效的选项')
  document.querySelector('input[value=footprints]').click(); await nextTick()
  world.value.encounterJournal.push({ region: 1, path: 'footprints', title: '雾梯上的鹿蹄', story: '你独自上山。', at: 2, companion: null })
  await nextTick()
  const both = readButtons()
  assert.deepEqual(both.map(b => b.getAttribute('aria-label')), ['翻开雾梯上的鹿蹄画页', '翻开松烟里的干草香画页'])
  for (const button of both) button.click()
  assert.deepEqual(readings.map(({ region, path }) => [region, path]), [[1, 'footprints'], [1, 'scent']])
  assert.ok(document.querySelector('input[value=footprints]').checked)
  assert.equal(writes.length, beforeRoute, '换宠后翻两张画页均不提交表单或移动')
  depart().click(); await nextTick()
  assert.deepEqual(writes.at(-1), { action: 'hunt', active: true, region: 1, path: 'footprints' }, '旧服务沿用原命令')
  locked.value = false
  trip.value.suppliesOnlyWhenRewarded = true
  await choose(8)
  assert.equal(depart().disabled, true, '未解锁目的地只可浏览')
  realm.value = 8
  await nextTick()
  for (const area of regions) {
    await choose(area.id)
    const solo = document.querySelector('input[value=footprints]')
    solo.click(); await nextTick()
    assert.equal(supplies().control.checked, true, area.name + '默认保护补给')
    depart().click(); await nextTick()
    assert.deepEqual(writes.at(-1), { action: 'hunt', active: true, region: area.id, path: 'footprints', suppliesOnlyWhenRewarded: true })
    locked.value = false; await nextTick()
  }
  document.querySelector('input[value=scent]').click(); await nextTick()
  depart().click(); await nextTick()
  assert.deepEqual(writes.at(-1), { action: 'hunt', active: true, region: 8, path: 'scent', petId: '65', feed: false, suppliesOnlyWhenRewarded: true })
  locked.value = false; hunting.value = true
  for (const path of ['footprints', 'scent']) {
    trip.value = { ...trip.value, region: 8, path, companion: path === 'scent' ? pet : null, startedAt: 100, suppliesOnlyWhenRewarded: true }
    await nextTick()
    assert.equal(depart().disabled, true, '当前路线沿用已保存的补给选项')
    supplies().click(); await nextTick()
    assert.equal(depart().disabled, false, '同路线只改补给也可确认')
    assert.equal(supplies().control.checked, false)
    depart().click(); await nextTick()
    assert.deepEqual(writes.at(-1), { action: 'hunt', active: true, region: 8, path, suppliesOnlyWhenRewarded: false,
      ...(path === 'scent' ? { petId: pet.id, feed: false } : {}) })
    trip.value.suppliesOnlyWhenRewarded = false; locked.value = false
    mounted.value = false; await nextTick()
    mounted.value = true; await nextTick()
    await choose(8)
    modeButton('历练').click(); await nextTick()
    assert.equal(supplies().control.checked, false, '重新打开读取已保存的关闭状态')
    assert.equal(depart().disabled, true)
  }
  await nextTick()
  modeButton('暂停历练').click(); await nextTick()
  assert.deepEqual(writes.at(-1), { action: 'hunt', active: false })
  locked.value=false; await choose(1)
  const beforeBoss = writes.length
  modeButton('地形').click(); await nextTick()
  world.value = { ...world.value, monsters: [{ ...boss, hp: 0, respawnAt: 40000 }] }
  await nextTick()
  assert.equal(document.querySelector('.cult-map .terrain-marker'), null, '已击败的首领不占地图格')
  assert.equal(modeButton('准备迎战'), undefined, '等待刷新期间不能发起挑战')
  world.value = { ...world.value, monsters: [boss] }
  await nextTick()
  modeButton('准备迎战').click(); await new Promise(resolve => setImmediate(resolve))
  assert.equal(document.activeElement.id, 'cultivation-boss', '首屏入口进入首领备战，尚未确认不会直接参战')
  assert.equal(writes.length, beforeBoss)
  modeButton('地形').click(); await nextTick()
  initialSection.value = 'boss'; await new Promise(resolve => setImmediate(resolve))
  assert.equal(document.activeElement.id, 'cultivation-boss', '洞府首领入口直接打开迎战面板')
  assert.ok(tile(boss.x, boss.y).getAttribute('aria-label').includes(boss.name))
  assert.equal(writes.length, beforeBoss, '首领出现在地图上或预览地点不能替玩家参战')
  world.value = { ...world.value, nextAttackAt: 601000 }
  await nextTick()
  assert.equal(modeButton('前往迎战').disabled, true, '调息尚未结束不能再次迎战')
  assert.match(document.body.textContent, /正在调息/)
  world.value = { ...world.value, nextAttackAt: 0 }
  await nextTick()
  const bossFood = () => [...document.querySelectorAll('.cult-check')].find(label => label.textContent.includes('首次被反击时喂一份兽粮'))?.control
  const savedTrip = trip.value
  trip.value = { ...savedTrip, startedAt: 0, path: 'footprints', companion: null }
  await nextTick()
  assert.ok(bossFood(), '已有家园灵宠但从未设置历练路线时，首领战也可选择兽粮护主')
  assert.equal(bossFood().checked, false)
  bossFood().click(); await nextTick()
  modeButton('前往迎战').click(); await nextTick()
  assert.deepEqual(writes.at(-1), { action: 'boss-join', region: 1, generation: 14, mode: 'reward', feed: true })
  trip.value = { ...savedTrip, startedAt: 100, path: 'footprints', companion: null }
  locked.value = false; await nextTick()
  assert.equal(bossFood(), undefined, '首次确认独行路线后，不能再给首领战使用兽粮')
  modeButton('前往迎战').click(); await nextTick()
  assert.deepEqual(writes.at(-1), { action: 'boss-join', region: 1, generation: 14, mode: 'reward', feed: false })
  trip.value = savedTrip
  locked.value = false; await nextTick()
  assert.equal(bossFood().checked, false, '重新携宠出战时不能沿用上次手动勾选的兽粮')
  world.value = { ...world.value, companion: { ...pet, id: 'new-pet' } }; await nextTick()
  assert.equal(bossFood(), undefined, '旧路线中的灵宠已经替换时不可使用首领兽粮')
  world.value = { ...world.value, companion: pet }
  world.value = { ...world.value, monsters: [{ ...boss, autoBattle: true, mode: 'reward' }] }
  locked.value = false; await nextTick()
  modeButton('撤离首领战').click(); await nextTick()
  assert.deepEqual(writes.at(-1), { action: 'boss-leave' })
  const homeGrowth = { petId: 'old-pet', petName: '阿团', experience: 1, skillExperience: 0, archived: false }
  trip.value.recent = [
    { kind: 'battle', region: 0, at: 1, rewarded: true, message: '击退竹影狼', homeGrowth, markDamage: 2, markBlocked: 3, reward: {
      herb: 0, beast: 4, catalysts: [1, 0, 0, 0], stones: 100, food: 0, reagents: { marrow: 1 },
    } },
    { kind: 'encounter', region: 1, at: 2, rewarded: false, message: '旧日见闻' },
    { kind: 'encounter', region: 0, at: 3, rewarded: true, message: '采到灵植',
      homeGrowth: { ...homeGrowth, skillId: 'knowledge', neededHomeExperience: 4 } },
    { kind: 'battle', region: 0, at: 7, rewarded: true, message: '独行出剑', markDamage: 2, affixDamage: 12 },
    { kind: 'battle', region: 0, at: 8, rewarded: true, message: '独行护体', markBlocked: 3 },
    { kind: 'battle', region: 0, at: 9, rewarded: true, message: '无词缀飞剑', powerDamage: 12, powerBlocked: 0 },
    { kind: 'battle', region: 0, at: 10, rewarded: true, message: '低于图纸的法衣', powerDamage: 0, powerBlocked: -3, affixBlocked: 2 },
  ]
  world.value.bossReports = [{ region: 0, generation: 14, at: 4, outcome: 'victory', rewarded: true, wardBlocked: 6,
    homeGrowth: { ...homeGrowth, archived: true, experience: 3, skillId: 'vitality', skillExperience: 1 } },
  { region: 0, generation: 15, at: 5, outcome: 'victory', rewarded: true,
    homeGrowth: { ...homeGrowth, archived: true, experience: 3, skillId: 'vitality', neededHomeExperience: 8 } },
  { region: 0, generation: 16, at: 6, outcome: 'exhausted', rewarded: false, markDamage: 8, markBlocked: 36 },
  { region: 0, generation: 17, at: 7, outcome: 'exhausted', rewarded: false,
    remainingHp: 0, maxHp: 1000, monsterRemainingHp: 192, monsterMaxHp: 480 },
  { region: 0, generation: 18, at: 8, outcome: 'victory', rewarded: true, markBlocked: 6, powerDamage: 0, powerBlocked: 2, affixBlocked: 4,
    remainingHp: 74, maxHp: 1000, monsterRemainingHp: 0, monsterMaxHp: 480 }]
  world.value.recent = [{ event: '较早的奇遇', realm: 0, at: 0, herb: 4, forageHerb: 2, beast: 0, legacyMain: 0, food: 0, catalysts: [0, 0, 0, 0], stones: 0,
    homeGrowth: { ...homeGrowth, skillId: 'knowledge', skillExperience: 1 } }]
  await nextTick()
  modeButton('战报').click(); await nextTick()
  const log = [...document.querySelectorAll('details')].find(el => el.querySelector('summary')?.textContent.includes('历练见闻'))
  const materials = within => [...within.querySelectorAll('.material-icon')].map(img => img.getAttribute('src'))
  const materialImages = names => names.map(name => cultivationImage('materials/' + name))
  assert.deepEqual(materials(log), materialImages(['beast-0.webp', 'marrow.webp', 'catalyst-0.webp', 'stones.webp']), '按战报产地取正数物品的图')
  assert.match(log.textContent, /竹影狼髓\s*×\s*1/)
  assert.match(document.body.textContent, /金甲丹抵挡 6 点反击伤害/)
  assert.match(log.textContent, /青狼牙\s*×\s*4/)
  assert.match(log.textContent, /灵石\s*×\s*100/)
  assert.ok(!log.textContent.includes('云纹灵骨'), '查看另一地区时仍然按事件产地显示掉落')
  assert.ok(log.textContent.includes('旧日见闻'))
  const row = text => [...log.querySelectorAll('li')].find(li => li.textContent.includes(text)).textContent
  assert.match(row('击退竹影狼'), /破锋多打 2 点，守元少挨 3 点/)
  assert.match(row('独行出剑'), /破锋多打 2 点/)
  assert.match(row('独行出剑'), /主属性与词缀合计（旧战报）多打 12 点/)
  assert.match(row('无词缀飞剑'), /主属性浮动（相对图纸）多打 12 点/)
  assert.doesNotMatch(row('无词缀飞剑'), /词缀多打/)
  assert.match(row('低于图纸的法衣'), /主属性浮动（相对图纸）多挨 3 点.*词缀少挨 2 点/s)
  assert.doesNotMatch(row('独行出剑'), /守元|少挨/)
  assert.match(row('独行护体'), /守元少挨 3 点/)
  assert.doesNotMatch(row('独行护体'), /破锋|多打/)
  const bossHistory = [...document.querySelectorAll('details')].find(el => el.querySelector('summary')?.textContent === '近期首领战报')
  const [victory, soloDefeat, engraved] = bossHistory.querySelectorAll('li')
  assert.match(victory.textContent, /首领已击败.*人物气血 74 \/ 1,000.*首领气血 0 \/ 480/s)
  assert.match(victory.textContent, /守元少挨 6 点/)
  assert.match(victory.textContent, /词缀少挨 4 点/)
  assert.match(victory.textContent, /主属性浮动（相对图纸）少挨 2 点/)
  assert.doesNotMatch(victory.textContent, /破锋|多打/)
  assert.match(soloDefeat.textContent, /力竭退场.*人物气血 0 \/ 1,000.*首领气血 192 \/ 480/s)
  assert.doesNotMatch(soloDefeat.textContent, /破锋|守元/)
  assert.match(engraved.textContent, /破锋多打 8 点，守元少挨 36 点/)
  assert.match(engraved.textContent, /当场气血未记录/)
  assert.equal(engraved.querySelector('.boss-report-health'), null, '旧战报不借用当前角色或新一代首领的气血')
  assert.match(row('击退竹影狼'), /阿团 · 家园经验 \+1。/)
  assert.match(row('采到灵植'), /知识经验 \+0。\s*在家园再学 4 点知识经验/)
  assert.doesNotMatch(row('旧日见闻'), /家园经验/)
  assert.match(document.body.textContent, /阿团（已归入旧宠档案） · 家园经验 \+3，体能经验 \+1。/)
  assert.doesNotMatch(document.body.textContent, /在家园再学 8 点/, '旧宠的历史记录不提示回家补学')
  const lootHistory = [...document.querySelectorAll('details')].find(el => el.querySelector('summary')?.textContent.includes('近期历练收获'))
  assert.match(lootHistory.textContent, /阿团 · 家园经验 \+1，知识经验 \+1。/)

  assert.deepEqual(materials(lootHistory), materialImages(['herb-0.webp']))
  assert.match(lootHistory.textContent, /青节竹髓\s*×\s*4/, '采芝丹的额外收益已含在服务端总数中')
  assert.match(lootHistory.querySelector('[data-item-name="青节竹髓"]').getAttribute('aria-description'), /其中 2 份由采芝丹/)
  const beforeReading = writes.length
  const firstAt = 1810000000042
  const grove = { region: 0, path: 'footprints', title: '竹泥里的足印', at: firstAt, story: '你踩着脚印找到了药脉。', companion: null }
  const guided = { ...guidePage, at: firstAt }
  const solo = { ...grove, region: 1, title: '雾梯上的鹿蹄', story: '雾梯上留下了两行鹿蹄。' }
  world.value.encounterJournal = [grove, guided, solo]
  const event = (page, overrides = {}) => ({ kind: 'encounter', region: page.region, at: page.at, message: page.story, rewarded: true, ...overrides })
  const noReward = event(guided, { rewarded: false, message: guided.story + ' 今日奇遇奖励已领满，本次只记见闻，未领取物资。' })
  trip.value.recent = [
    event(grove), event(solo), noReward, event(guided, { at: firstAt + 1 }),
    event(guided, { kind: 'battle' }), event(guided, { region: 3 }),
    event(solo, { message: solo.story + '另一篇见闻' }),
  ]
  await nextTick()
  log.open = true
  const reportRows = () => [...log.querySelectorAll('ol > li')].reverse()
  const reportEntries = reportRows()
  assert.equal(reportEntries.length, trip.value.recent.length)
  for (const [i, page] of [grove, solo, guided].entries()) {
    const entry = reportEntries[i]
    assert.match(entry.textContent, /新收录/)
    const button = entry.querySelector('button')
    assert.equal(button?.type, 'button', '首遇战报用原生按钮翻页')
    button.click()
    assert.deepEqual(readings.pop(), { region: page.region, path: page.path, trigger: button, source: 'reports' })
  }
  assert.match(reportEntries[2].textContent, /未领取/, '无奖奇遇也能首次入册')
  for (const entry of reportEntries.slice(3)) {
    assert.doesNotMatch(entry.textContent, /新收录/)
    assert.equal(entry.querySelector('button'), null, '重游、普通战斗、缺少首篇或正文不匹配时只显示战报')
  }
  assert.notEqual(world.value.companion.id, guided.companion.id)
  assert.deepEqual(world.value.encounterJournal, [grove, guided, solo], '读战报不能覆盖首次故事、时间或原同行宠')
  world.value.encounterJournal = [{ ...guided, story: solo.story }, solo]
  await nextTick()
  assert.equal(reportRows()[1].querySelector('button'), null, '同图同时同文的首篇有歧义时不能猜是哪条路线')
  world.value.encounterJournal = undefined
  const { region: groveRegion, ...legacyGrove } = grove
  world.value.groveJournal = [legacyGrove]
  await nextTick()
  assert.match(reportRows()[0].textContent, /新收录/, '旧青竹谷首篇也能从战报翻阅')
  assert.equal(reportRows().filter(entry => entry.querySelector('button')).length, 1)
  world.value.groveJournal = [{ ...legacyGrove, at: 0 }]
  trip.value.recent = [event(grove, { at: 0 })]
  await nextTick()
  assert.equal(reportRows()[0].querySelector('button'), null, '缺少首次时间的旧战报不能只按相同故事认作首遇')
  assert.equal(writes.length, beforeReading, '查看首遇和重游战报不提交命令')
  const beforeResources = writes.length
  await choose(0)
  modeButton('物产').click(); await nextTick()
  const sourceGroup = document.querySelector('[role="group"][aria-label="掉落来源"]')
  assert.deepEqual([...sourceGroup.querySelectorAll('button')].map(button => button.textContent.trim()), ['普通魔兽', '区域首领', '奇遇'])
  assert.equal(modeButton('普通魔兽').getAttribute('aria-pressed'), 'true')
  const lootList = (root = document) => root.querySelector('[role="list"][aria-label="物品"]')
  assert.equal(lootList().closest('details:not([open])'), null, '进入物产就能看到普通魔兽的掉落')
  assert.deepEqual(materials(lootList()), materialImages(['beast-0.webp', 'marrow.webp', 'catalyst-0.webp', 'stones.webp']))
  assert.match(lootList().textContent, /竹影狼髓\s*×\s*1/)
  assert.match(document.querySelector('[data-item-name="溪石砂"]').getAttribute('aria-description'), /青竹谷.*4 个有效巡猎小时/)
  assert.match(lootList().textContent, /青狼牙\s*×\s*4/)
  const beastDetail = lootList().querySelector('[data-item-name="青狼牙"]')
  assert.equal(beastDetail.tabIndex, 0)
  assert.match(beastDetail.getAttribute('aria-description'), /竹影狼.*基础掉落[\s\S]*同阶炼丹/)

  modeButton('区域首领').click(); await nextTick()
  assert.match(document.body.textContent, /全队|公共/)
  assert.deepEqual(materials(lootList()), materialImages(['herb-0.webp', 'beast-0.webp', 'catalyst-0.webp', 'stones.webp', 'food.webp']))
  assert.match(lootList().textContent, /普通药引\s*×\s*3/, '基础奖池和额外药引分别展示')
  assert.match(lootList().querySelector('[data-item-name="普通药引"]').getAttribute('aria-description'), /全队奖池[\s\S]*下品/)
  const odds = [...document.querySelectorAll('details')].find(el => el.textContent.includes('无额外药引'))
  assert.equal(odds.open, false)
  odds.querySelector('summary').click()
  assert.equal(odds.open, true)
  assert.match(odds.textContent, /无额外药引\s*70%/)
  assert.match(odds.textContent, /极品药引\s*0%/, '零概率仍有明示')

  modeButton('奇遇').click(); await nextTick()
  const eventDetails = event => [...document.querySelectorAll('details')].find(d => d.querySelector('summary')?.textContent.includes(event))
  for (const event of exploration) {
    const detail = eventDetails(event.event)
    assert.ok(detail, event.event + ' 具有独立明细')
    assert.ok(detail.textContent.includes(event.chance + '%'), '使用目录中的独行基础占比')
  }
  const ore = eventDetails('发现灵石矿脉')
  ore.open = true
  assert.deepEqual(materials(lootList(ore)), materialImages(['herb-0.webp', 'stones.webp']))
  assert.match(lootList(ore).textContent, /灵石\s*×\s*200/)
  await choose(1)
  assert.equal(modeButton('奇遇').getAttribute('aria-pressed'), 'true', '换图继续看同一来源')
  assert.ok([...document.querySelectorAll('h2, h3')].some(heading => heading.textContent.includes('云栖山物产')))
  const cloudOre = lootList(eventDetails('发现灵石矿脉'))
  assert.deepEqual(materials(cloudOre), materialImages(['herb-1.webp', 'stones.webp']))
  assert.match(cloudOre.textContent, /卧云芝\s*×\s*2/)
  assert.match(cloudOre.querySelector('[data-item-name="卧云芝"]').getAttribute('aria-description'), /云栖山.*发现灵石矿脉.*35%/)
  assert.match(cloudOre.textContent, /灵石\s*×\s*400/, '同一次矿脉按所查看地图的灵石基数计算')
  assert.equal(writes.length, beforeResources, '查看物产、展开说明和切换地图不能自动移动或领奖')
  const beforeVisit = writes.length
  world.value = { ...world.value, monsters: [boss] }
  trip.value = { ...trip.value, path: 'footprints', companion: null, startedAt: 1 }
  practiceVisit.value = { petId: pet.id, source: 'encounter' }
  await nextTick()
  locked.value = false
  await new Promise(resolve => setImmediate(resolve))
  const scent = document.querySelector('input[value=scent]')
  assert.equal(modeButton('历练').getAttribute('aria-pressed'), 'true')
  assert.equal(document.activeElement, scent)
  assert.equal(scent.checked, true)

  practiceVisit.value = { petId: pet.id, source: 'boss' }
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(document.activeElement.id, 'cultivation-boss')
  assert.equal(modeButton('前往迎战').disabled, true, '独行路线需要先确认携宠')
  modeButton('设置携宠历练').click(); await new Promise(resolve => setImmediate(resolve))
  assert.equal(modeButton('历练').getAttribute('aria-pressed'), 'true')
  assert.equal(document.activeElement, scent)
  modeButton('查看' + boss.name).click(); await new Promise(resolve => setImmediate(resolve))
  assert.equal(document.activeElement.id, 'cultivation-boss')
  world.value.daily.elite = catalog.world.limits.elite
  await nextTick()
  assert.equal(modeButton('前往迎战').disabled, false, '今日奖励已满时仍可正常参战')
  practiceVisit.value = { petId: 'previous-pet', source: 'boss' }
  await new Promise(resolve => setImmediate(resolve))
  assert.match(document.activeElement.textContent, /当前同行灵宠已变更/)
  assert.equal(writes.length, beforeVisit, '从家园定位首领、奇遇或查看过期链接都不自动出发')
} finally {
  hintApp.unmount()
  app.unmount()
  window.close()
}
assert.equal(listeners.size,0)
console.log('PASS 九境出行、战报首遇与重游识别、预览隔离、悬停与键盘查看掉落、同格首领、同图道友、八方向移动与换号')
