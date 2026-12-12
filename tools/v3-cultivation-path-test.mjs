import assert from 'node:assert/strict'
import { cultivationImage } from '../src/utils/cultivationImages.ts'
import { mock } from 'node:test'
import { JSDOM } from 'jsdom'
import { equipmentPanelModule, installWorkspaceDialog, inventoryPanelModule, moduleFrom, moduleUrl, trialPanelModule } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>', { pretendToBeVisual: true })
installWorkspaceDialog(window)
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, nextTick, reactive, ref } = await import('vue')
const { routeLocationKey } = await import('vue-router')
const time = new URL('../src/utils/time.ts', import.meta.url).href
const features = 'src/components/cultivation/'
const load = (name, aliases) => moduleFrom(features + name + '.vue', aliases)
const art = new URL('../src/components/cultivation/itemArt.ts', import.meta.url).href
const formationLevel = new URL('../src/components/cultivation/formationArt.ts', import.meta.url).href
const stone = await load('FormationStone', { './formationArt': formationLevel, './FormationRim.vue': await load('FormationRim') })
const paperDoll = await moduleFrom(features + 'paperDoll.ts')
const avatar = await load('CultivationAvatar', {
  './paperDoll': paperDoll,
  './LayeredCultivationPortrait.vue': moduleUrl(`import {h} from '${import.meta.resolve('vue')}'
    export default {props:['variant','outfit','face','pose','dye'], setup: p=>()=>h('span',{'data-portrait':JSON.stringify(p)})}`),
})
const meditationDais = await load('MeditationDais', {
  './CultivationAvatar.vue': avatar, './paperDoll': paperDoll, './itemArt': art,
  './FormationStone.vue': stone, './formationArt': formationLevel,
})
const pillIcon = await load('PillIcon', { './itemArt': art })
const materialDescription = new URL('../src/components/cultivation/materialDescription.ts', import.meta.url).href
const guild = await load('GuildPanel', {
  './materialDescription': materialDescription, './WorkshopTabs.vue': await load('WorkshopTabs'),
  './GuildStudy.vue': await load('GuildStudy', {
    './materialDescription': materialDescription,
    './MaterialCost.vue': await load('MaterialCost', { './materialDescription': materialDescription }),
  }),
  './GuildAtlas.vue': await load('GuildAtlas'),
})
const worldPanel = await load('WorldPanel', {
  './RegionExplore.vue': await load('RegionExplore'),
  './GuildPanel.vue': guild, './paperDoll': paperDoll, './itemArt': art, '@/utils/time': time,
  './materialDescription': materialDescription, './gearDetails': await moduleFrom(features + 'gearDetails.ts', { './materialDescription': materialDescription }),
  './monsterDrops': await moduleFrom(features + 'monsterDrops.ts', { './materialDescription': materialDescription }),
})
const alchemy = await load('AlchemyPanel', {
  './materialDescription': materialDescription,
  './inventoryPill': await moduleFrom(features + 'inventoryPill.ts'),
  './AlchemyKiln.vue': await load('AlchemyKiln', { './PillIcon.vue': pillIcon }),
  './MaterialCost.vue': await load('MaterialCost', { './materialDescription': materialDescription }),
  './PillIcon.vue': pillIcon,
})
const petArt = {
  '@/components/pets/animations': await moduleFrom('src/components/pets/animations.ts'),
  '@/components/pets/species': await moduleFrom('src/components/pets/species.ts'),
}
const pageDisplay = await moduleFrom(features + 'journeyPageDisplay.ts', { ...petArt, '@/utils/time': time })
const { sourceForJourney } = await import(pageDisplay)
const legacyPage = { region: 0, route: 'foot', completedAt: 123 }
const secondPage = { ...legacyPage, sourceId: 'second-trip' }
const sources = [{ id: 'first-trip', page: legacyPage }, { id: 'second-trip', page: secondPage }]
assert.equal(sourceForJourney(secondPage, sources)?.id, 'second-trip')
assert.equal(sourceForJourney(legacyPage, sources)?.id, 'first-trip')
assert.equal(sourceForJourney({ ...secondPage, sourceId: 'missing' }, sources), undefined)
const journeyPage = await load('JourneyPage', {
  ...petArt, './journeyPageDisplay': pageDisplay, '@/utils/time': time, '@/utils/mounts': await moduleFrom('src/utils/mounts.ts'),
})
const atlas = await load('CultivationAtlas', {
  ...petArt,
  './StationRouteIcon.vue': await load('StationRouteIcon'), './journeyPageDisplay': pageDisplay, '@/utils/time': time,
})
const abode = await load('AbodeAffairsPanel', {
  ...petArt, '@/utils/time': time,
  './AbodeGallery.vue': await load('AbodeGallery', { './JourneyPage.vue': journeyPage, './journeyPageDisplay': pageDisplay }),
  './AbodeGardenPlot.vue': await load('AbodeGardenPlot', { '@/utils/time': time }),
})
const names = ['炼气','筑基','结丹','元婴','化神','炼虚','合体','大乘','渡劫','飞升']
const entryNames = ['筑基丹','结金丹','凝婴丹','化神丹','炼虚丹','合体丹','大乘丹','渡劫丹','飞升丹']
const realms = entryNames.map((entryName, id) => ({ id, name: names[id], entryName, stoneRate: 100, daily: 100, threshold: 4000, stages: 12, base: 85 }))
const recipe = { id: 'entry', name: '引境丹', description: '', effectLabels: ['开关','+2','+4','+6'], herb: 16, beast: 8, feeUnits: 8 }
const catalog = {
  realms, pills: [recipe], grades: ['下品','中品','上品','极品'], catalysts: ['普通','精制','珍稀','极品'],
  offlineHours: 24, synthesisRatio: 4, odds: [[80,18,2,0],[0,82,16,2],[0,0,85,15],[0,0,0,100]],
  hunt: { herb: 4, beast: 2, common: 1 }, world: { regions: realms.map(r => ({ id: r.id, name: '区域' + r.id })),
    themes: [{ id: 0, name: '百草堂', recipe: '青叶留香丹', costHerb: 48, costBeast: 24, feeUnits: 24 },
      { id: 1, name: '听涛阁', recipe: '沧浪凝珠丹', costHerb: 48, costBeast: 24, feeUnits: 24 }] },
  gear: { items: [] }, journey: { seeds: [], routes: ['foot', 'pet', 'cart'].map(id => ({ id, name: id })) },
}
const start = Date.now()
function player() {
  return {
    realm: 0, stageName: '炼气一层', threshold: 4000, xp: 0, stones: 600, hp: 100, maxHp: 100,
    daily: 2000, bonusUsed: 0, bonusLimit: 120, food: 0, ascended: false, hunting: false, serverNow: start,
    inventory: [], previews: [], materials: [{ realm: 0, herb: 12, beast: 6, legacyMain: 0, catalysts: [4,0,0,0] }],
    world: { region: 0, monsters: [], fusion: { pet: false, garage: false }, guild: null, guilds: [], collection: [] }, gear: { equipped: {}, owned: [], points: 1024 },
    journey: { pages: [], incoming: [], seeds: [], partners: [], plot: null },
    trial: { opened: false, options: [], readyAt: 0, base: 100, entryBonus: 0, failBonus: 0, failures: 0, guaranteed: true, chance: 100 },
    autoheal: { grade: 0, threshold: 0 },
    buffs: { spiritMs: 0, treasureMs: 0 }, recent: [],
  }
}
const writes = []
const sparRequests = []
let sparReply
const kilnPlans = reactive(new Map())
const game = globalThis.pathTest = reactive({
  owner: 'testA', state: player(), catalog, receivedAt: start, load() {}, submit(input) { writes.push(input) },
  get kilnPlan() { return kilnPlans.get(this.owner) },
  setKilnPlan(choice) { if (choice) kilnPlans.set(this.owner, choice); else kilnPlans.delete(this.owner) },
  sparRequest(path, init) {
    sparRequests.push({ url: new URL(path, 'http://localhost'), method: init.method || 'GET', signal: init.signal })
    assert.ok(sparReply, '玩家点免费试打后才能请求战报')
    return sparReply.promise
  },
})
const sparApi = await moduleFrom('src/api/v3-cultivation.ts', {
  './http': moduleUrl('export class ApiError extends Error {}; export const request = (path, init) => globalThis.pathTest.sparRequest(path, init)'),
})
const stores = moduleUrl(`export const useCultivationStore=()=>globalThis.pathTest;
  export const useAuthStore=()=>({isLoggedIn:true,initialized:true});export const usePageSeo=()=>{};`)
const View = (await import(await moduleFrom('src/views/CultivationView.vue', {
  '@/composables/useCultivationPortraitVariant': moduleUrl(`import {ref} from '${import.meta.resolve('vue')}'; export const provideCultivationPortraitVariant=()=>({variant:ref('female')})`),
  '@/components/cultivation/paperDoll': paperDoll,
  '@/components/cultivation/MeditationDais.vue': meditationDais,
  '@/composables/useDialog': new URL('../src/composables/useDialog.ts', import.meta.url).href,
  '@/components/cultivation/CultivationFeedback.vue': await moduleFrom('src/components/cultivation/CultivationFeedback.vue', { '@/stores/cultivation': stores }),
  '@/stores/cultivation': stores, '@/stores/auth': stores, '@/composables/usePageSeo': stores,
  '@/components/cultivation/RealmHistory.vue': await load('RealmHistory', { '@/utils/time': time }),
  '@/components/cultivation/CultivationAtlas.vue': atlas,
  '@/components/cultivation/CultivationJournal.vue': await load('CultivationJournal', { '@/utils/time': time }),
  '@/components/cultivation/WorldPanel.vue': moduleUrl(`
    import { h } from '${import.meta.resolve('vue')}'
    import WorldPanel from '${worldPanel}'
    export default { inheritAttrs: false, props: ['mode', 'initialRegion', 'initialSection', 'initialPath'],
      render() {
        return this.mode === '宗门' || this.initialSection === 'resources' ? h(WorldPanel, { ...this.$attrs, ...this.$props })
          : h('output', { id: 'map-destination' }, [this.initialRegion, this.initialSection, this.initialPath].join('/'))
      } }
  `),
  '@/components/cultivation/AbodeAffairsPanel.vue': abode,
  '@/components/cultivation/FormationPanel.vue': await load('FormationPanel', { './MeditationDais.vue': meditationDais, './FormationStone.vue': stone,
    './WorkshopTabs.vue': await load('WorkshopTabs') }),
  '@/components/cultivation/GroveCompanion.vue': await load('GroveCompanion', { ...petArt, '@/utils/time': time }),
  '@/components/cultivation/JourneyPanel.vue': await load('JourneyPanel', { '@/utils/time': time, './JourneyPage.vue': journeyPage, './journeyPageDisplay': pageDisplay }),
  '@/components/cultivation/TrialPanel.vue': await trialPanelModule(),
  '@/components/cultivation/AlchemyPanel.vue': alchemy,
  '@/components/cultivation/InventoryPanel.vue': await inventoryPanelModule(),
  '@/components/cultivation/EquipmentPanel.vue': await equipmentPanelModule(sparApi),
  '@/components/cultivation/ArtifactPanel.vue': await load('ArtifactPanel', { './itemArt': art, '@/utils/time': time }),
}))).default
const app = createApp(View)
const { siteDialogCountKey } = await import('../src/composables/useDialog.ts')
const overlays = ref(0)
app.provide(siteDialogCountKey, overlays)
const route = reactive({ fullPath: '/cultivation', query: {} })
app.provide(routeLocationKey, route)
app.component('RouterLink', { render: () => null })
const homeButton = name => [...document.querySelectorAll('.abode-links button, .abode-home button')].find(b => b.textContent.trim() === name)
const enterTrial = () => click(homeButton('渡劫调息'))
const row = (pill, grade = 0, realm = 0, quantity = 1) => ({ pill, grade, realm, quantity })
const historyRows = () => [...document.querySelectorAll('#cultivation-history li')]
async function click(button) {
  assert.ok(button)
  button.click()
  await nextTick()
  await nextTick()
}
async function openHome() {
  if (document.querySelector('dialog').open) await click(document.querySelector('.workspace-head button'))
}
app.mount('#app')
try {
  await nextTick()
  assert.doesNotMatch(document.querySelector('.cultivation').textContent, /下一步修行|修行指引/)
  assert.equal(document.querySelector('[aria-label*="修行指引"]'), null)
  assert.equal(writes.length, 0)
  const homeNav = [...document.querySelectorAll('.cult-nav button')]
  assert.deepEqual(homeNav.map(button => button.textContent.trim()).sort(),
    ['丹房', '大地图', '宗门', '山海驿站', '炼器坊', '行囊'].sort())
  for (const button of homeNav) {
    await click(button)
    assert.equal(document.querySelector('dialog[open] #cult-workspace-title').textContent.trim(), button.textContent.trim())
    await openHome()
  }
  assert.equal(writes.length, 0, '从洞府打开各处玩法只导航')
  const item = { slot: 'weapon', source: 'craft', minRealm: 0, requires: '', description: '有效出招增伤。', technique: '', price: 0, revision: 1 }
  game.catalog.gear = { herb: 12, beast: 8, feeUnits: 4, items: [
    { ...item, id: 'bamboo-sword', name: '青竹飞剑' },
    { ...item, id: 'linen-robe', slot: 'robe', name: '素纹法衣' },
    { ...item, id: 'tide-sword', name: '潮生剑', source: 'points', price: 512 },
    { ...item, id: 'bamboo-traveler', slot: 'outfit', name: '青篁行者', source: 'draw' },
    { ...item, id: 'mist-bell', slot: 'relic', name: '听澜铃', source: 'draw' },
  ] }
  game.state.gear.owned = [{ id: 'linen-robe', realm: 0 }]
  const inWorkspace = name => [...document.querySelectorAll('dialog button')].find(el => el.textContent.trim() === name)
  const title = () => document.querySelector('dialog[open] #cult-workspace-title')?.textContent.trim()
  const sceneButton = label => document.querySelector('.abode-scene button[aria-label="' + label + '"]')
  for (const [label, destination] of [['人物换装', '衣橱'], ['丹炉炼丹', '丹房']]) {
    const trigger = sceneButton(label)
    assert.ok(trigger, '洞府场景内有可操作的' + label + '入口')
    assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog')
    await click(trigger)
    assert.equal(title(), destination)
    await openHome()
    assert.equal(title(), undefined)
  }
  assert.equal(writes.length, 0, '点人物只打开衣橱，点丹炉只打开丹房')
  await click(homeButton('人物装备'))
  assert.equal(title(), '人物装备')
  await click(inWorkspace('进入衣橱'))
  assert.equal(title(), '衣橱')
  await click(inWorkspace('返回人物装备'))
  assert.equal(title(), '人物装备')
  await openHome()
  game.state.realm = 1
  await click(homeButton('炼器坊'))
  await click(document.querySelector('.item-rack [data-item-name="青竹飞剑"]'))
  const forgeRealm = document.querySelector('.bench-controls select')
  forgeRealm.value = '0'
  forgeRealm.dispatchEvent(new window.Event('change'))
  await nextTick()
  inWorkspace('去试剑台试打').focus()
  await click(inWorkspace('去试剑台试打'))
  const originalLoad = game.load
  let focusReads = 0
  game.load = () => { focusReads++ }
  window.dispatchEvent(new window.Event('blur'))
  window.dispatchEvent(new window.Event('focus'))
  assert.equal(focusReads, 1, '两窗都可见时，回到试剑台仍会核对人物状态')
  document.dispatchEvent(new window.Event('visibilitychange'))
  window.dispatchEvent(new window.Event('focus'))
  assert.equal(focusReads, 1, '同一次回到窗口合并 visibility 与 focus')
  game.loading = true
  await nextTick()
  window.dispatchEvent(new window.Event('blur'))
  window.dispatchEvent(new window.Event('focus'))
  assert.equal(focusReads, 1)
  game.loading = false
  await nextTick()
  assert.equal(focusReads, 2, '回到窗口前开始的旧读取完成后，补查一次最新状态')
  game.load = originalLoad
  await click(inWorkspace('返回炼器坊'))
  assert.ok(inWorkspace('打造炼气阶青竹飞剑'), '试打返回后保留该张图纸的打造境阶和费用')
  assert.equal(inWorkspace('全部').getAttribute('aria-pressed'), 'true', '返回后保持原图纸筛选')
  assert.equal(document.activeElement, inWorkspace('去试剑台试打'))
  await openHome()
  game.state.realm = 0
  const shop = homeButton('积分坊市')
  shop.focus()
  await click(shop)
  assert.equal(title(), '积分坊市')
  await click(document.querySelector('.item-rack [data-item-name="潮生剑"]'))
  await click(inWorkspace('去试剑台试打'))
  assert.equal(title(), '试剑台')
  assert.equal(document.querySelector('select[name=item]').value, 'tide-sword')
  await click(inWorkspace('返回积分坊市'))
  assert.equal(title(), '积分坊市')
  assert.equal(document.querySelector('.item-rack [aria-pressed=true]').dataset.itemName, '潮生剑')
  const modal = document.querySelector('dialog')
  modal.dispatchEvent(new window.Event('cancel', { cancelable: true }))
  await nextTick()
  assert.equal(modal.open, false)

  game.catalog.artifacts = { drawPrice: 256, oddsDenominator: 400, weeklyLimit: 5,
    items: [{ id: 'bottle', name: '凝霞丹瓶', description: '点化' }],
    gearTargets: game.catalog.gear.items.filter(i => i.source === 'draw').map(i => ({ ...i, kind: i.slot })) }
  game.state.artifacts = { owned: [], weeklyUsed: 0, weekResetsAt: 0, nextBottleChargeAt: 0 }
  await nextTick()
  for (const [target, preview, heading] of [['mist-bell', '去试剑台试打', '试剑台'], ['bamboo-traveler', '上身试穿', '衣橱']]) {
    await click(homeButton('洞府神器'))
    await click(document.querySelector('input[name=cult-artifact][value=' + target + ']'))
    await click(inWorkspace(preview))
    assert.equal(title(), heading)
    await click(inWorkspace('返回洞府神器'))
    assert.equal(title(), '洞府神器')
    assert.ok(document.querySelector('input[name=cult-artifact][value=' + target + ']').checked, '回到正在查看的定向宝物')
    await openHome()
  }
  delete game.catalog.artifacts
  delete game.state.artifacts
  assert.equal(writes.length, 0, '洞府、人物、衣橱、坊市、试剑和神器间导航均不消费')
  game.state.world.monsters = [{ target: 'elite', name: '竹影狼王', hp: 100, autoBattle: false }]
  game.state.hunting = true
  game.state.expedition = { region: 0, elapsedMs: 60000 }
  await nextTick()
  const dispatchButton = text => [...document.querySelectorAll('.abode-dispatch button')].find(b => b.textContent.includes(text))
  await click(dispatchButton('竹影狼王'))
  assert.equal(document.querySelector('#map-destination').textContent, '0/boss/')
  await openHome()
  await click(dispatchButton('区域0'))
  assert.equal(document.querySelector('#map-destination').textContent, '0/explore/')
  await openHome()
  assert.equal(writes.length, 0, '查看首领或历练状态不会迎战、停猎或改路线')
  await click(homeButton('丹房'))
  const currentRecipe = document.querySelector('.recipe-shelf input[value="entry"]')
  await click(currentRecipe)
  currentRecipe.focus()
  overlays.value = 2
  await nextTick()
  assert.equal(document.querySelector('dialog').open, false)
  overlays.value = 1
  await nextTick()
  assert.equal(document.querySelector('dialog').open, false, '须等待所有站点弹窗关闭')
  overlays.value = 0
  await nextTick()
  assert.equal(document.querySelector('dialog').open, true)
  assert.equal(document.activeElement, currentRecipe, '站点弹窗关闭后继续编辑原丹方')
  assert.match(document.querySelector('.cost-shortfall').textContent, /灵石 200 枚/)
  assert.equal(writes.length, 0, '聚焦丹方不可触发开炉')
  await openHome()
  Object.assign(game.state.materials[0], { herb: 16, beast: 8 })
  game.state.stones = 800
  await nextTick()
  await click(homeButton('丹房'))
  await click(document.querySelector('.recipe-shelf input[value="entry"]'))
  assert.equal(document.querySelector('.refine-action button').disabled, false, '材料齐全后可在丹房自行开炉')
  await openHome()

  game.state.inventory = [row('entry', 0, 1), row('entry', 0, 0, 0), row('foreign-pill', 3), row('entry', 3), row('entry', 1)]
  game.state.xp = 4000
  await nextTick()
  await click(homeButton('行囊'))
  const selectedStock = () => document.querySelector('[data-stock-key][aria-pressed=true]')?.dataset.stockKey
  assert.equal(selectedStock(), undefined, '自行打开行囊时由玩家选丹')
  for (const grade of [1, 3]) {
    await click(document.querySelector(`button[data-stock-key="0-entry-${grade}"]`))
    const icon = document.getElementById('cultivation-stock-0-entry-' + grade).querySelector('.pill-icon')
    assert.equal(icon.dataset.grade, String(grade), '库存详情使用所选丹药的品质')
    assert.equal(icon.querySelector('img').getAttribute('src'), cultivationImage('pill-entry.webp'))
  }
  await click(document.querySelector('button[data-stock-key="0-foreign-pill-3"]'))
  const unknown = document.getElementById('cultivation-stock-0-foreign-pill-3')
  assert.match(unknown.textContent, /foreign-pill/)
  assert.equal(unknown.querySelector('img'), null)
  const useUnknown = [...unknown.querySelectorAll('button')].find(b => b.textContent.includes('服用'))
  assert.ok(!useUnknown || useUnknown.disabled, '未知丹药不能据已有药名猜测药效或服用')
  assert.doesNotMatch(unknown.textContent, /增加|恢复|成功率/)
  await openHome()

  for (const realm of realms) {
    Object.assign(game.state, { realm: realm.id, inventory: [row('entry', 2, realm.id)] })
    await nextTick()
    await enterTrial()
    const scene = document.querySelector('.trial-scene').textContent
    assert.ok(scene.includes(names[realm.id + 1]))
    assert.ok(scene.includes(realm.entryName))
    await openHome()
  }
  game.state.realm = 0
  game.state.trial.opened = true
  Object.assign(game.state.trial, { readyAt: start + 12 * 3600000 })
  game.state.previews = [{ pill: 'recovery', grade: 1, usable: true, detail: '缩短调息' }]
  game.state.inventory = [row('recovery', 1, 1)]
  await nextTick()
  await enterTrial()
  assert.match(document.querySelector('#cultivation-trial').textContent, /调息中/)
  assert.doesNotMatch(document.querySelector('.trial-guards header').textContent, /查看归元丹/)
  game.state.inventory.push(row('recovery', 1))
  await nextTick()
  await click(document.querySelector('.trial-guards header button'))
  assert.equal(document.activeElement.id, 'cultivation-stock-0-recovery-1', '调息面板的归元丹入口定位到本境可服用的库存')
  await openHome()

  Object.assign(game.state, {
    realm: 2, realmName: '结丹', stageName: '结丹中期一重', realmHistory: undefined,
    recent: [
      { at: start - 5000, action: 'use', result: { message: '服用下品聚气丹' } },
      { at: start - 3000, action: 'refine', result: { message: '炼成引境丹' } },
      { at: start - 1000, action: 'garden-harvest', result: { message: '收获竹青染方' } },
      { at: start - 2000, action: 'trip-go', result: { message: '独行赤霞岭' } },
    ],
  })
  game.state.world.region = 1
  game.state.world.groveJournal = []
  game.state.world.encounterJournal = []
  game.catalog.world.regions[1].encounter = { footprints: '石间足迹', scent: '山间香' }
  await nextTick()
  const journalButton = name => [...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.trim() === name)
  const enterJournal = () => click([...document.querySelectorAll('.abode-links button')].find(b => b.textContent === '修行手记'))
  await enterJournal()
  const recentLog = document.querySelector('.cult-journal [aria-label="最近修行"]').textContent
  assert.match(recentLog, /收获竹青染方.*独行赤霞岭.*炼成引境丹/s)
  assert.doesNotMatch(recentLog, /服用下品聚气丹/)
  const currentRealm = document.querySelector('.cult-journal [aria-label="当前境界"]').textContent
  assert.match(currentRealm, /结丹中期一重/)
  assert.match(currentRealm, /时间未记录/)
  const tile = key => document.querySelector(`.region-atlas [data-collection-key="${key}"]`)
  assert.match(document.querySelector('.cult-journal .region-atlas').textContent, /区域1/, '收藏看角色所在地图，不看个人境界编号')
  await click(journalButton('全部记录'))
  assert.match(document.querySelector('dialog[open]').textContent, /收获竹青染方.*独行赤霞岭.*炼成引境丹.*服用下品聚气丹/s)
  await click(journalButton('返回修行手记'))
  assert.equal(document.activeElement, journalButton('全部记录'))
  for (const name of ['九境见闻', '图录拓印', '境界总览']) {
    await click(journalButton(name))
    assert.equal(document.querySelector('#cult-workspace-title').textContent, name)
    if (name === '境界总览') {
      assert.match(document.querySelector('.realm-overview-head').textContent, /每日自然修为 2,000/)
    }
    await click(journalButton('返回修行手记'))
    assert.equal(document.activeElement, journalButton(name))
  }
  await click(tile('cart'))
  assert.equal(document.querySelector('select[name=region]').value, '1')
  assert.equal(document.querySelector('input[name=route]:checked').value, 'cart')
  assert.equal(writes.length, 0, '缺画直达正确的驿站路线，不能出发')
  await openHome()
  await enterJournal()
  await click(tile('scent'))
  assert.equal(document.querySelector('#cult-workspace-title').textContent, '大地图')
  assert.equal(document.querySelector('#map-destination').textContent, '1/explore/scent')
  assert.equal(writes.length, 0, '寻找缺的奇遇不能改变进行中的历练')
  await openHome()
  await enterJournal()
  await click(journalButton('九境历程'))
  assert.equal(historyRows().length, 10)
  assert.deepEqual(historyRows().map(li => li.querySelector('small').textContent), [
    ...Array(3).fill('时间未记录'), ...Array(7).fill('尚未到达'),
  ])
  await openHome()
  game.state.world.region = 0
  delete game.state.world.encounterJournal
  game.state.realm = 8
  game.state.ascended = true
  game.state.daily = 0
  game.state.realmHistory = names.map((_, realm) => ({ realm, reachedAt: realm === 9 ? start : null }))
  await nextTick()
  await enterJournal()
  await click(journalButton('境界总览'))
  assert.match(document.querySelector('.realm-overview-head').textContent, /九境修为已圆满，每日新增自然修为 0/)
  await click(journalButton('返回修行手记'))
  await click(journalButton('九境历程'))
  assert.equal(document.activeElement, document.querySelector('#cultivation-history summary'))
  assert.equal(document.querySelector('#cultivation-history').open, true)
  assert.equal(historyRows()[9].querySelector('time').dateTime, new Date(start).toISOString())
  assert.ok(historyRows().slice(0,9).every(li => li.textContent.includes('时间未记录')))
  Object.assign(game.state.world, { groveJournal: [{ path: 'footprints', title: '旧谷脚印' }] })
  game.state.journey.pages.push({ region: 0, route: 'foot' })
  game.catalog.journey.seeds.push({ region: 0, name: '霜竹', dye: 'grove-dye' })
  game.state.gear.owned.push({ id: 'grove-dye', realm: 0 }, { id: 'tide-sword', realm: 0 })
  await nextTick()
  const collection = document.querySelector('.ascension-collection')
  assert.match(collection.textContent, /青竹谷奇遇 1 篇.*驿站画页 1 张.*已掌握染方 1 种/)
  assert.doesNotMatch(collection.textContent, /九境奇遇/)
  game.state.world.encounterJournal = [{ region: 0, path: 'footprints', title: '旧谷脚印' }, { region: 7, path: 'scent', title: '云中余香' }]
  await nextTick()
  assert.match(collection.textContent, /九境奇遇 2 篇/)
  assert.doesNotMatch(collection.textContent, /青竹谷奇遇/)
  await click(collection.querySelector('button'))
  assert.equal(document.activeElement.id, 'cultivation-collection-region')
  assert.match(tile('footprints').getAttribute('data-item-name'), /旧谷脚印/)
  game.catalog.journey.seeds.push({ region: 7, name: '云兰', dye: 'cloud-dye' })
  game.state.journey.seeds.push(7)
  const collectionRegion = document.getElementById('cultivation-collection-region')
  collectionRegion.value = '7'
  collectionRegion.dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
  await click(tile('scent'))
  assert.equal(document.querySelector('.encounter-folio h3').textContent, '云中余香')
  assert.equal(document.querySelector('.folio-art').getAttribute('src'), cultivationImage('encounter-7-scent.webp'),
    '九境见闻按选看的区域翻阅，即使角色仍在青竹谷')
  await click(journalButton('返回收藏'))
  assert.equal(document.activeElement, tile('scent'))
  await click(tile('dye'))
  assert.equal(document.querySelector('#cultivation-garden select').value, '7', '从收藏找染方时应定位对应地图的种子')

  await openHome()
  game.state = { ...player(), xp: 4000, hunting: true }
  Object.assign(route, { query: { tab: 'station', route: 'pet', region: '7' }, fullPath: '/cultivation?tab=station&route=pet&region=7' })
  await nextTick()
  assert.equal(document.querySelector('.cult-nav [aria-current="page"]').textContent, '山海驿站')
  assert.equal(document.querySelector('select[name=region]').value, '7')
  assert.equal(document.querySelector('input[name=route]:checked').value, 'pet')
  assert.equal(document.querySelector('[aria-label="选择驿站路线"] button[type=submit]').disabled, true,
    '查看未解锁的目的地或无宠路线不能出游')
  Object.assign(route, { query: { tab: 'station', route: 'cart', region: '99' }, fullPath: '/cultivation?tab=station&route=cart&region=99' })
  await nextTick()
  assert.equal(document.querySelector('select[name=region]').value, '0', '无效目的地回到真实当前位置')
  assert.equal(document.querySelector('input[name=route]:checked').value, 'cart')
  assert.equal(writes.length, 0, '其余入口只导航，不炼丹、不服丹、不移动或突破')

  // Switch back to an already open ascension trial. Each successful GET replaces the whole snapshot.
  game.catalog.realms = realms
  game.catalog.pills = [recipe, { ...recipe, id: 'violet', name: '紫霄护劫丹' }]
  game.state = { ...player(), realm: 8, xp: 4000, trial: {
    opened: true, failures: 0, guaranteed: false, base: 35, entryBonus: 6, failBonus: 0, chance: 41, readyAt: 0,
    options: [{ guard: 'violet', grade: 3, consumes: true, quantity: 1, bonus: 30, chance: 71 }],
  } }
  await openHome()
  await enterTrial()
  const panel = document.querySelector('dialog[open]')
  const odds = () => panel.querySelector('.trial-odds').textContent
  const guard = key => panel.querySelector('[aria-label="选择护劫丹"] button[data-guard-key="' + key + '"]')
  const confirm = () => [...panel.querySelectorAll('button')].find(b => b.textContent.includes('确认渡劫'))
  const canConfirm = () => !!confirm() && !confirm().disabled
  assert.equal(canConfirm(), false, '必须先预览本次服丹或无丹的概率')
  assert.match(odds(), /41%/)
  await click(guard('violet-3'))
  assert.equal(writes.length, 0, '选丹只预览')
  assert.match(odds(), /41%.*71%/s)
  assert.equal(guard('violet-3').querySelector('.pill-icon img').getAttribute('src'), cultivationImage('pill-violet.webp'))
  const healAt = panel.querySelector('.trial-supplies input[type=number]')
  const supplies = panel.querySelector('.trial-supplies')
  Object.assign(game.state.buffs, { spiritMs: 4 * 3600000, spiritRealmPercent: 1.8, spiritPct: 0 })
  await nextTick()
  assert.match(supplies.textContent, /8 个有效巡猎小时最多补本境修为 1\.8%.*还需巡猎 240 分钟/s)
  assert.doesNotMatch(supplies.textContent, /修炼速度/)
  Object.assign(game.state.buffs, { spiritRealmPercent: 3, spiritDurationMs: 6 * 3_600_000 })
  await nextTick()
  assert.match(supplies.textContent, /6 个有效巡猎小时最多补本境修为 3%.*还需巡猎 240 分钟/s)
  game.state.buffs.spiritDurationMs = 8 * 3_600_000
  await nextTick()
  assert.match(supplies.textContent, /8 个有效巡猎小时最多补本境修为 3%/, '已服下的旧神品沿用原时长')
  for (const legacy of [{ spiritRealmPercent: 0 }, {}]) {
    game.state.buffs = { ...legacy, spiritPct: 30, spiritMs: 60000, treasurePct: 0, treasureMs: 0 }
    await nextTick()
    assert.match(supplies.textContent, /修炼速度 \+30%.*还需巡猎 1 分钟/s)
    assert.doesNotMatch(supplies.textContent, /最多补本境修为/)
  }
  healAt.value = '35'
  healAt.dispatchEvent(new window.Event('input', { bubbles: true }))
  game.load = () => { game.state = JSON.parse(JSON.stringify(game.state)) }
  document.dispatchEvent(new window.Event('visibilitychange'))
  await nextTick()
  assert.equal(guard('violet-3').getAttribute('aria-pressed'), 'true')
  assert.equal(healAt.value, '35', '巡猎重读不会覆盖编辑中的自动服药设置')
  assert.ok(canConfirm(), '等价快照保留已预览的选择')
  game.pending = { input: { action: 'use' } }
  await nextTick()
  await click(confirm())
  assert.equal(writes.length, 0, '另有待核对命令时不能突破')
  game.pending = null
  await nextTick()
  await click(confirm())
  assert.deepEqual(writes.at(-1), { action: 'breakthrough', realm: 8, guard: 'violet', grade: 3 })
  const issuedTrials = writes.length
  await click(guard('violet-3'))
  game.state.trial.options[0].quantity = 0
  await nextTick()
  assert.equal(canConfirm(), false, '库存用尽后不能提交原护劫丹')
  assert.doesNotMatch(odds(), /71%/)
  game.state.trial.options[0].quantity = 1
  await nextTick()
  await click(guard('violet-3'))
  game.state.trial.failures = 1
  await nextTick()
  assert.equal(canConfirm(), false, '新一轮渡劫需要重新选择')
  Object.assign(game.state.trial, { base: 75, entryBonus: 0, failBonus: 10, chance: 85 })
  game.state.trial.options[0].chance = 95
  await nextTick()
  await click(guard('violet-3'))
  assert.match(odds(), /85%.*95%/s, '临近上限只显示服务端实际给出的增幅')
  game.state.trial.chance = 81
  await nextTick()
  assert.equal(canConfirm(), false, '概率变化须重新确认')
  assert.equal(writes.length, issuedTrials)

  await click(guard('violet-3'))
  game.state.trial.chance = 95
  for (const consumes of [true, false]) {
    game.state.trial.options[0].consumes = consumes
    await nextTick()
    assert.equal(canConfirm(), false, '裸渡概率已到上限，旧选丹确认失效')
    const capped = guard('violet-3')
    assert.equal(capped.getAttribute('aria-disabled'), 'true')
    const detail = JSON.parse(capped.dataset.itemSections).find(group => group.title === '本次渡劫').rows[0].text
    assert.match(detail, /95%.*保留/)
    assert.doesNotMatch(detail, /必成|消耗/)
    await click(capped)
    assert.equal(canConfirm(), false, '旧版 consumes=true 也不能选中零增益护劫丹')
    await click(guard('none'))
    assert.ok(canConfirm())
    assert.equal(odds(), '95%')
    await click(confirm())
    assert.deepEqual(writes.at(-1), { action: 'breakthrough', realm: 8 })
  }

  for (const [realm, failures] of [[0, 0], [8, 3]]) {
    Object.assign(game.state, { realm, trial: { ...player().trial, opened: true, failures,
      options: [{ guard: 'violet', grade: 3, chance: 100, consumes: false, quantity: 1, bonus: 30 }] } })
    await nextTick()
    assert.match(odds(), /100%/)
    assert.ok(canConfirm(), '必成时可以直接确认')
    assert.equal(guard('violet-3').getAttribute('aria-disabled'), 'true')
    await click(confirm())
    assert.deepEqual(writes.at(-1), { action: 'breakthrough', realm }, '首次筑基与第四次保底都保留护劫丹')
  }
  const totalTrials = writes.length
  for (const [xp, opened, ascended] of [[3999, true, false], [4000, false, false], [4000, true, true]]) {
    Object.assign(game.state, { xp, ascended })
    game.state.trial.opened = opened
    await nextTick()
    if (guard('none')) await click(guard('none'))
    assert.equal(canConfirm(), false, '未修满、缺引境丹、已飞升都不能突破')
  }
  assert.equal(writes.length, totalTrials)

  for (const [realm, entryName] of entryNames.entries()) {
    const before = writes.length
    const directRecipe = () => inWorkspace('打开' + entryName + '方')
    const backToTrial = () => inWorkspace('返回渡劫')
    const entrant = { ...player(), realm, xp: 3999, stones: 800,
      inventory: [row('violet', 2, realm), row('entry', 2, (realm + 1) % 9)] }
    Object.assign(entrant.materials[0], { realm, herb: 16, beast: 8 })
    entrant.trial.guaranteed = realm === 0
    game.refined = row('violet', 2, realm)
    game.state = entrant
    await nextTick()
    assert.equal(directRecipe(), undefined, '修为未满时保留历练入口')
    game.state.xp = 4000
    game.state.inventory.push(row('entry', 0, realm))
    game.state.previews = [{ pill: 'entry', grade: 0, usable: true, detail: '开启本关' }]
    await nextTick()
    assert.equal(directRecipe(), undefined, '已有本境丹药时不能引导再炼一炉')
    await click(inWorkspace('查看' + entryName + ' →'))
    assert.equal(selectedStock(), realm + '-entry-0')
    await openHome()
    await enterTrial()
    game.state.inventory.pop()
    await nextTick()
    await click(directRecipe())
    assert.equal(document.activeElement.id, 'cultivation-kiln-recipe')
    assert.equal(document.activeElement.textContent, entryName)
    assert.equal(document.querySelector('.recipe-shelf :checked').value, 'entry')
    assert.equal(document.querySelector('.catalyst-pick select').selectedIndex, 0)
    assert.equal(inWorkspace('查看行囊'), undefined, '不能把仍有库存的旧炉回执当成本关引境丹')
    assert.equal(writes.length, before)
    await click(inWorkspace('开炉炼丹'))
    game.refined = row('entry', 2, realm)
    await nextTick()
    assert.equal(inWorkspace('查看行囊'), undefined, '回执先到，等待本境对应品级入囊')
    game.state.inventory.push(row('entry', 2, realm))
    game.state.previews = [{ pill: 'entry', grade: 2, usable: true, detail: '服用' + entryName + '开启本关' }]
    await nextTick()
    await click(inWorkspace('查看行囊'))
    assert.equal(selectedStock(), realm + '-entry-2')
    await click(inWorkspace('确认服用'))
    assert.equal(backToTrial(), undefined, '提交服丹后等待本人的渡劫状态')
    const opened = { ...game.state, trial: { ...game.state.trial, opened: true }, inventory: [row('violet', 2, realm)], previews: [] }
    game.readError = '读取洞府失败'
    game.state = null
    await nextTick()
    game.readError = ''
    game.state = opened
    await nextTick()
    assert.doesNotMatch(document.querySelector('.inventory-workspace').textContent, /这组丹药已不在行囊中/)
    await click(backToTrial())
    assert.equal(document.activeElement.id, 'cultivation-trial')
    const breakthrough = inWorkspace('确认渡劫')
    if (realm !== 0) {
      assert.equal(breakthrough.disabled, true, '后八关仍须玩家选定本次护劫方式')
      await click(document.querySelector('[data-guard-key="none"]'))
    }
    assert.equal(breakthrough.disabled, false)
    assert.equal(directRecipe(), undefined)
    assert.deepEqual(writes.slice(before), [
      { action: 'refine', realm, pill: 'entry', grade: 0 },
      { action: 'use', realm, pill: 'entry', grade: 2 },
    ], '往返、重读和开关成功都不会自动突破')
    await click(breakthrough)
    assert.deepEqual(writes.at(-1), { action: 'breakthrough', realm })
    game.refined = null
  }

  {
    const before = writes.length
    const trial = { ...player().trial, guaranteed: false, opened: true, failures: 1, readyAt: start + 6 * 3600000 }
    game.catalog.pills.push({ ...recipe, id: 'recovery', name: '归元丹' })
    game.state = { ...player(), realm: 2, xp: 4000, trial,
      inventory: [row('recovery', 0, 0), row('recovery', 2, 2)],
      previews: [{ pill: 'recovery', grade: 2, usable: true, detail: '缩短剩余调息时间' }] }
    await nextTick()
    assert.equal(inWorkspace('打开凝婴丹方'), undefined, '本关已经开启，渡劫失败也不用再炼引境丹')
    await click(inWorkspace('查看归元丹 →'))
    assert.equal(selectedStock(), '2-recovery-2')
    await click(inWorkspace('确认服用'))
    game.state = { ...game.state, trial: { ...trial, readyAt: start + 2 * 3600000 },
      inventory: [row('recovery', 0, 0)], previews: [] }
    await nextTick()
    assert.equal(document.querySelector('[data-stock-key="2-recovery-2"]'), null)
    await click(inWorkspace('返回渡劫调息'))
    assert.equal(document.activeElement.id, 'cultivation-trial')
    assert.equal(inWorkspace('查看归元丹 →'), undefined, '本次归元丹已经用尽，异境余丹不在本关使用')
    assert.ok(inWorkspace('确认渡劫').disabled)
    assert.deepEqual(writes.slice(before), [{ action: 'use', realm: 2, pill: 'recovery', grade: 2 }])
    game.state = { ...player(), realm: 8, xp: 4000, ascended: true }
    await nextTick()
    assert.equal(inWorkspace('打开飞升丹方'), undefined)
    game.catalog.pills.pop()
  }

  game.state = { ...player(), trial: { ...player().trial, guaranteed: true, chance: 100, failures: 0 } }
  await nextTick()
  await openHome()
  await click([...document.querySelectorAll('.cult-nav button')].find(b => b.textContent === '丹房'))
  await click(document.querySelector('.recipe-shelf input[value=entry]'))
  assert.equal(document.querySelector('.recipe-shelf :checked').value, 'entry')
  const qualityTiles = () => [...document.querySelectorAll('.quality-result')]
  assert.ok(document.querySelector('.alchemy [aria-label="本炉用料"]'))
  assert.doesNotMatch(document.querySelector('.alchemy').textContent, /备料进度|估算备齐时间/)
  const selectedRecipeHint = () => document.querySelector('.recipe-shelf :checked').getAttribute('aria-description')
  for (const hint of [selectedRecipeHint(), ...qualityTiles().map(tile => tile.getAttribute('aria-description'))]) {
    assert.match(hint, /筑基/)
    assert.match(hint, /100%/)
    assert.doesNotMatch(hint, /\+[246]\b/, '首次筑基的四品介绍不应显示后续境界的加成')
  }
  assert.ok(qualityTiles().every(tile => tile.tabIndex === 0 && tile.dataset.itemName))
  assert.match(document.querySelector('.alchemy').textContent, /下品即可开启/)
  const chooseCatalyst = async index => {
    const select = document.querySelector('.catalyst-pick select')
    select.selectedIndex = index
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
    await nextTick()
  }
  await chooseCatalyst(3)
  assert.deepEqual(qualityTiles().map(tile => tile.querySelector('strong').textContent), ['0%', '0%', '0%', '100%'])
  await chooseCatalyst(0)
  assert.deepEqual(qualityTiles().map(tile => tile.querySelector('strong').textContent), ['80%', '18%', '2%', '0%'])

  const pillIds = ['qi', 'spirit', 'barrier', 'entry', 'guard', 'violet', 'recovery', 'heal', 'treasure', 'mend', 'ward', 'forage']
  game.catalog.pills = pillIds.map(id => ({ ...recipe, id }))
  const qiEffects = [0.25, 0.5, 0.75, 1].map(p => '立即补本境修为 ' + p + '%')
  const spiritEffects = [0.6, 1.2, 1.8, 2.4].map(p => '8 个有效巡猎小时共补本境修为 ' + p + '%')
  Object.assign(game.catalog.pills[0], { name: '聚气丹', effectLabels: qiEffects })
  const spiritDescription = '随巡猎逐步补充本境修为。'
  Object.assign(game.catalog.pills[1], { name: '聚灵丹', description: spiritDescription, effectLabels: spiritEffects })
  await nextTick()
  async function chooseFamily(name) {
    const target = [...document.querySelectorAll('.recipe-families button')].find(button => button.textContent === name)
    await click(target)
  }
  assert.equal(document.querySelectorAll('.recipe-families button').length, 3)
  for (const [index, id] of pillIds.entries()) {
    await chooseFamily(index < 3 ? '修为' : index < 7 ? '渡劫' : '历练')
    await click(document.querySelector(`.recipe-shelf input[value="${id}"]`))
    const icons = [...document.querySelectorAll('.quality-result .pill-icon')]
    assert.deepEqual(icons.map(icon => icon.dataset.grade), ['0', '1', '2', '3'])
    assert.deepEqual(icons.map(icon => icon.querySelector('img').getAttribute('src')),
      Array(4).fill(cultivationImage('pill-' + id + '.webp')), id + ' 的四品应使用同一张丹丸原画')
    if (id === 'spirit') {
      const hint = selectedRecipeHint()
      assert.ok(hint.includes(spiritDescription))
      assert.ok(spiritEffects.every(effect => hint.includes(effect)), '丹方介绍列出目录里的四品药效')
      const sections = JSON.parse(document.querySelector('.recipe-shelf :checked').dataset.itemSections)
      assert.deepEqual(sections.find(section => section.title === '品级药效').rows,
        spiritEffects.map((text, grade) => ({ label: game.catalog.grades[grade], grade, text })))
      for (const [grade, tile] of qualityTiles().entries()) {
        const detail = tile.getAttribute('aria-description')
        assert.ok(detail.includes(spiritEffects[grade]) && detail.includes(qiEffects[grade]), '同品聚灵丹和聚气丹使用目录中的药效')
        assert.ok(!spiritEffects.some((effect, other) => other !== grade && detail.includes(effect)), '品级药效不会混入其他档')
      }
    }
  }
  const kiln = () => document.querySelector('.kiln-stage')
  const emergingPill = () => kiln().querySelector('.rising-pill .pill-icon')
  const advanceKiln = async ms => { mock.timers.tick(ms); await nextTick() }
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() })
  try {
    for (const grade of [0, 1, 2, 3]) {
      game.refined = null
      game.refining = true
      await nextTick()
      assert.ok(kiln().classList.contains('heating'))
      assert.equal(emergingPill(), null, '开新炉应收起上一炉的丹药')
      await advanceKiln(20)
      game.refining = false
      game.refined = row('qi', grade)
      await nextTick()
      assert.equal(document.querySelector('.yield-item .pill-icon').dataset.grade, String(grade), '回执立即显示实际品级')
      assert.ok(kiln().classList.contains('heating'), '快回执也保留起火过程')
      assert.equal(emergingPill(), null)
      await advanceKiln(1000)
      assert.equal(emergingPill().dataset.grade, String(grade))
      assert.equal(emergingPill().querySelector('img').getAttribute('src'), cultivationImage('pill-qi.webp'),
        '出丹使用回执的丹种，同丹四品共用一张原画')
    }
    // 玩家切到药材再回来，保留最近一炉的文字，不重播历史成丹。
    const roomButtons = document.querySelectorAll('.alchemy > nav button')
    await click(roomButtons[1])
    await click(roomButtons[0])
    await advanceKiln(1000)
    assert.ok(!kiln().classList.contains('heating'))
    assert.equal(emergingPill(), null)
    assert.equal(document.querySelector('.yield-item .pill-icon').dataset.grade, '3')

    game.refined = null
    game.refining = true
    await nextTick()
    await advanceKiln(5000)
    assert.ok(kiln().classList.contains('heating'), '慢回执不能按经过时间预判成丹')
    assert.equal(emergingPill(), null)
    game.refining = false
    await nextTick()
    await advanceKiln(3000)
    assert.ok(!kiln().classList.contains('heating'), '未获得成丹回执时熄火')
    assert.equal(emergingPill(), null)
  } finally {
    mock.timers.reset()
  }
  // 修为已突破，上炉是旧境丹；行囊里两境恰好都有同品丹。
  const kilnStatus = document.querySelector('.kiln [role=status]')
  assert.equal(kilnStatus.textContent, '', '开炉前先挂载播报区域')
  game.refined = row('entry', 3)
  game.refining = true
  game.state.realm = 1
  game.state.inventory = [row('entry', 3, 1), row('entry', 3, 0)]
  game.state.materials.push({ ...game.state.materials[0], realm: 1, herb: 16, beast: 8 })
  game.state.stones = 800
  await nextTick()
  const issued = writes.length
  const issue = document.querySelector('.refine-action button')
  assert.ok(issue.disabled && issue.textContent.includes('正在炼制'))
  await click(issue)
  const result = document.querySelector('[aria-label="最近一炉"]')
  assert.equal(result.querySelector('[role=status]'), kilnStatus)
  assert.match(result.textContent, /最近一炉.*极品筑基丹.*×1/)
  assert.match(result.querySelector('[tabindex="0"]').getAttribute('aria-description'), /首次筑基/)
  assert.equal(result.querySelector('.pill-icon').dataset.grade, '3')
  assert.equal(result.querySelector('img').getAttribute('src'), cultivationImage('pill-entry.webp'))
  await click(result.querySelector('button'))
  assert.equal(selectedStock(), '0-entry-3', '行囊定位到实际炼成的境阶、丹方和品质')
  assert.equal(document.activeElement.id, 'cultivation-stock-0-entry-3')
  assert.equal(writes.length, issued, '查看结果不能再次开炉或服药')
  await openHome()
  game.refining = false
  game.state.inventory = [row('entry', 3, 1)]
  await click([...document.querySelectorAll('.cult-nav button')].find(b => b.textContent === '丹房'))
  await chooseFamily('修为')
  await click(document.querySelector('.recipe-shelf input[value=qi]'))
  await chooseCatalyst(0)
  assert.equal(document.querySelector('[aria-label="最近一炉"] button'), null, '消耗过的成品保持历史回执，不能指向已空库存')
  await click(document.querySelector('.refine-action button'))
  assert.deepEqual(writes.at(-1), { action: 'refine', realm: 1, pill: 'qi', grade: 0 })
  Object.assign(game.catalog.realms[1], { reagents: { dew: '卧云露', grit: '金砂', marrow: '猿髓' } })
  Object.assign(game.catalog.hunt, { dewHours: 2, gritHours: 4 })
  const spiritRecipe = game.catalog.pills.find(p => p.id === 'spirit')
  spiritRecipe.variants = [{ id: 'regional', name: '凝露方', herb: 4, beast: 0, feeUnits: 1, reagents: { dew: 2 } }]
  const localStock = game.state.materials.find(r => r.realm === 1)
  Object.assign(localStock, { reagents: { dew: 1 }, legacyMain: 100, catalysts: [4, 2, 0, 0] })
  await click(document.querySelector('.recipe-shelf input[value=spirit]'))
  const formulaSelect = document.querySelector('select[aria-label="选择配方"]')
  assert.equal(formulaSelect.value, '')
  assert.match(document.querySelector('.refine-action').textContent, /炉费 800/)
  formulaSelect.value = 'regional'
  formulaSelect.dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
  const refine = () => document.querySelector('.refine-action button')
  assert.match(document.querySelector('.refine-action').textContent, /炉费 100/)
  assert.match(document.querySelector('.cost-shortfall').textContent, /卧云露 1 份/)
  const dew = document.querySelector('.ingredient-tray [data-item-name="卧云露"]')
  assert.match(dew.getAttribute('aria-description'), /区域1.*2 个有效巡猎小时/)
  assert.deepEqual(JSON.parse(dew.dataset.itemSections).find(section => section.title === '本炉用量').rows,
    [{ label: '需要', text: '2' }, { label: '持有', text: '1' }])
  assert.ok(refine().disabled, '旧主材不能代替灵露')
  assert.ok(!document.querySelector('.ingredient-tray [data-item-name="猿髓"]'), '本炉只显示实际耗用的配料')

  const alchemyBack = () => inWorkspace('返回丹房')
  const currentFormula = () => document.querySelector('select[aria-label="选择配方"]')
  async function visitAlchemyMap(from) {
    const before = writes.length
    await click(inWorkspace(from))
    assert.equal(title(), '大地图')
    assert.equal(document.querySelector('.region-picker select').value, '1', '备料地图与这炉的筑基境阶一致')
    assert.equal(inWorkspace('物产').getAttribute('aria-pressed'), 'true')
    assert.ok(alchemyBack())
    assert.equal(inWorkspace('返回宗门丹坊'), undefined)
    assert.equal(inWorkspace('返回炼器坊'), undefined)
    assert.equal(writes.length, before, '备料只打开物产，不消耗材料或启动历练')
  }
  await chooseCatalyst(1)
  await visitAlchemyMap('去区域1备料')
  assert.match(document.querySelector('.map-supply').textContent, /筑基阶.*聚灵丹.*凝露方.*精制.*去历练备料/s)
  await click(alchemyBack())
  assert.equal(title(), '丹房')
  assert.equal(document.activeElement.id, 'cultivation-kiln-recipe', '回丹房后键盘焦点落在原丹方')
  assert.equal(document.querySelector('.recipe-shelf :checked').value, 'spirit')
  assert.equal(currentFormula().value, 'regional')
  assert.equal(document.querySelector('.catalyst-pick select').selectedIndex, 1)
  assert.match(document.querySelector('.cost-shortfall').textContent, /卧云露 1 份/, '回到原炉后重新核对该境地方方的库存')
  game.state.materials.find(r => r.realm === 1).reagents.dew++
  await chooseCatalyst(0)
  await nextTick()
  assert.ok(!refine().disabled)
  const tier = game.catalog.realms[1], originalRate = tier.stoneRate, originalStones = game.state.stones
  for (const [fee, badge] of [[999, '999'], [1_000, '1K'], [14_400, '14.4K'], [999_999, '999.9K'],
    [1_000_000, '1M'], [1_250_000_000, '1.2B'], [1_000_000_000_000, '1T']]) {
    tier.stoneRate = fee
    game.state.stones = fee - 1
    await nextTick()
    const stones = document.querySelector('.ingredient-tray [data-item-name="灵石"]')
    assert.equal(stones.querySelector('b').textContent, '×' + badge)
    assert.deepEqual(JSON.parse(stones.dataset.itemSections).at(-1).rows, [
      { label: '需要', text: fee.toLocaleString('zh-CN') }, { label: '持有', text: (fee - 1).toLocaleString('zh-CN') },
    ])
    assert.ok(refine().disabled, '即使用料数值简写相同，差一枚灵石也不能开炉')
    assert.ok(document.querySelector('.refine-action').textContent.includes('炉费 ' + fee.toLocaleString('zh-CN')))
  }
  tier.stoneRate = originalRate
  game.state.stones = originalStones
  await nextTick()
  await click(refine())
  assert.deepEqual(writes.at(-1), { action: 'refine', realm: 1, pill: 'spirit', grade: 0, recipe: 'regional' })
  await chooseFamily('历练')
  await click(document.querySelector('.recipe-shelf input[value=mend]'))
  assert.equal(document.querySelector('select[aria-label="选择配方"]'), null)
  await chooseFamily('修为')
  await click(document.querySelector('.recipe-shelf input[value=spirit]'))
  assert.equal(document.querySelector('select[aria-label="选择配方"]').value, '', '换丹后从当前丹方的原方报价开始')
  await chooseCatalyst(1)
  await click(inWorkspace('查看药材'))
  await visitAlchemyMap('查看区域1掉落')
  assert.match(document.querySelector('.map-supply').textContent, /筑基阶.*聚灵丹.*精制.*用料已齐/s)
  assert.doesNotMatch(document.querySelector('.map-supply').textContent, /凝露方/)
  await click(alchemyBack())
  assert.equal(document.querySelector('.recipe-shelf :checked').value, 'spirit')
  assert.equal(currentFormula().value, '', '从药材区返回常规方时不会恢复之前的地方方')
  assert.equal(document.querySelector('.catalyst-pick select').selectedIndex, 1)
  const recipeBeforeReadFailure = currentFormula()
  recipeBeforeReadFailure.value = 'regional'
  recipeBeforeReadFailure.dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
  const beforeReadFailure = writes.length
  const rereadPlayer = JSON.parse(JSON.stringify(game.state))
  game.readError = '洞府读取失败'
  game.state = null
  await nextTick()
  assert.equal(recipeBeforeReadFailure.isConnected, false, '读取失败使原丹炉卸载')
  game.readError = ''
  game.state = rereadPlayer
  await nextTick()
  assert.equal(currentFormula().value, 'regional', '丹房重挂后保留回程手选的凝露方，不恢复出门备料时的原方')
  assert.equal(writes.length, beforeReadFailure, '重新读到丹炉时不会自动开炉')
  currentFormula().value = ''
  currentFormula().dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
  game.refined = null
  await click(refine())
  assert.deepEqual(writes.at(-1), { action: 'refine', realm: 1, pill: 'spirit', grade: 1 })
  const afterRefine = writes.length
  game.refined = row('spirit', 2, 1)
  game.state.inventory = [row('entry', 3, 1), row('spirit', 1, 1), row('spirit', 2, 0), row('qi', 2, 1)]
  await nextTick()
  assert.equal(inWorkspace('查看行囊'), undefined, '同药异品、异境或异丹的库存均不对应本炉成品')
  game.state.inventory.push(row('spirit', 2, 1))
  await nextTick()
  await click(inWorkspace('查看行囊'))
  assert.equal(selectedStock(), '1-spirit-2', '精制药引炼出上品，行囊按实际成丹匹配')
  const fresh = [...document.querySelectorAll('[data-stock-key]')].filter(el => el.textContent.includes('刚出炉'))
  assert.deepEqual(fresh.map(el => el.dataset.stockKey), ['1-spirit-2'], '只给回执对应的那一格标记刚出炉')
  assert.equal(writes.length, afterRefine, '查看成品不重复开炉或服用')
  await openHome()
  await click(homeButton('丹房'))
  assert.equal(document.querySelector('.catalyst-pick select').selectedIndex, 1, '看过上品成品后，丹房仍选原来的精制药引')
  await openHome()
  await click(homeButton('大地图'))
  assert.equal(alchemyBack(), undefined, '从洞府自行开地图不继承丹房备料入口')
  await openHome()
  const pack = () => [...document.querySelectorAll('.cult-nav button')].find(b => b.textContent === '行囊')
  await click(pack())
  await click(document.querySelector('button[data-stock-key="1-entry-3"]'))
  assert.ok(document.querySelector('#cultivation-stock-1-entry-3'))
  game.owner = 'testB'
  game.state = { ...player(), inventory: [row('entry', 3)] }
  await nextTick()
  await click(pack())
  assert.equal(document.querySelector('article[id^="cultivation-stock-"]'), null, '新账号打开行囊不沿用旧账号的选药或服用确认')
  assert.ok(!document.querySelector('[data-stock-key="1-entry-3"]'))

  await openHome()
  const enterAffairs = () => click([...document.querySelectorAll('.abode-links button')].find(b => b.textContent === '洞府事务'))
  const dialog = () => document.querySelector('dialog[open]')
  const action = text => [...dialog().querySelectorAll('button')].find(b => b.textContent.trim() === text)
  const wall = () => dialog().querySelector('.gallery-wall')
  const pages = [{ region: 0, route: 'foot', story: '苔痕里的小径', pet: '', mount: '' },
    { region: 1, route: 'cart', story: '雨后的山道', pet: '', mount: '', travelers: { hostName: '子云', guestName: '青芷' } }]
  const state = player()
  state.realm = 1
  Object.assign(state.world, { groveJournal: [], companion: { id: 'pet-1', species: 'hexiaotun', name: '圆栗' } })
  Object.assign(state.journey, { framed: '0/foot', pages, plot: { region: 0, readyAt: start + 4000 } })
  game.catalog.journey.seeds = [{ region: 0, name: '青竹芽', dye: 'grove-dye' }]
  game.state = state
  const beforeAffairs = writes.length
  await enterAffairs()
  assert.equal(dialog().querySelector('#cult-workspace-title').textContent, '洞府事务')
  assert.equal(wall().querySelector('img').getAttribute('src'), cultivationImage('page-0-foot.webp'))
  assert.match(dialog().textContent, /圆栗/)
  assert.match(dialog().textContent, /青竹芽/)
  await click(action('换画'))
  assert.deepEqual([...dialog().querySelectorAll('[data-page-key]')].map(b => b.dataset.pageKey).sort(), ['0/foot','1/cart'])
  await click(dialog().querySelector('[data-page-key="0/foot"]'))
  game.pending = { input: { action: 'garden-harvest' } }
  await nextTick()
  await click(dialog().querySelector('[data-page-key="1/cart"]'))
  assert.equal(writes.length, beforeAffairs, '浏览、点已挂画页或待核对时换画都不能写入')
  game.pending = null
  await nextTick()
  await click(dialog().querySelector('[data-page-key="1/cart"]'))
  assert.deepEqual(writes.slice(beforeAffairs), [{ action: 'trip-frame', page: '1/cart' }])
  assert.equal(game.state.journey.framed, '0/foot')
  assert.equal(wall().querySelector('img').getAttribute('src'), cultivationImage('page-0-foot.webp'), '收回当前状态前仍展示原挂画')
  game.state.journey.framed = '1/cart'
  await nextTick()
  assert.equal(wall().querySelector('img').getAttribute('src'), cultivationImage('page-1-cart.webp'))
  assert.match(wall().getAttribute('aria-description'), /青芷/, '悬停详情保留实际同行记录')
  const plot = () => dialog().querySelector('[aria-label="洞府灵圃"]')
  const harvest = () => [...plot().querySelectorAll('button')].find(b => b.textContent.trim() === '收获染方')
  assert.ok(!harvest() || harvest().disabled, '灵圃未熟时不能提前收取')
  game.state.serverNow = game.state.journey.plot.readyAt
  game.pending = { input: { action: 'trip-frame', page: '1/cart' } }
  await nextTick()
  assert.ok(harvest().disabled, '上一笔挂画回执待核对时不能领取染方')
  await click(harvest())
  assert.equal(writes.length, beforeAffairs + 1)
  game.pending = null
  await nextTick()
  await click(harvest())
  assert.deepEqual(writes.slice(beforeAffairs + 1), [{ action: 'garden-harvest' }])
  assert.match(plot().textContent, /青竹芽/, '收获后等待服务端回读再改变种植状态')
  game.state.journey.plot = null
  await nextTick()
  assert.equal(harvest(), undefined)
  await click(action('选择染种'))
  assert.ok(document.querySelector('#cultivation-garden'))
  await click(action('返回洞府事务'))
  await click(action('奇遇手记'))
  assert.match(dialog().textContent, /青竹谷奇遇手记/)
  assert.equal(dialog().querySelector('#cultivation-pet-journal').open, true)
  const oldTrail = { path: 'scent', title: '竹风捎来的气味', story: '竹桥下初遇白露',
    at: start - 86400000, companion: { id: 'first', name: '白露', species: 'momota' } }
  game.state.world.groveJournal = [oldTrail]
  await nextTick()
  const groveGroup = dialog().querySelector('.journal-region')
  groveGroup.open = true
  const readTrail = groveGroup.querySelector('button[aria-label="翻开画页 · 竹风捎来的气味"]')
  await click(readTrail.querySelector('img'))
  const folio = () => dialog().querySelector('.encounter-folio')
  assert.equal(document.activeElement, folio().querySelector('h3'))
  assert.match(folio().textContent, /竹桥下初遇白露.*白露.*摸摸獭/s)
  assert.doesNotMatch(folio().textContent, /圆栗/)
  assert.equal(folio().querySelector('.folio-art').getAttribute('src'), cultivationImage('encounter-0-scent.webp'))
  document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
  await nextTick()
  await nextTick()
  assert.equal(folio(), null)
  assert.equal(document.activeElement, readTrail, '返回后仍能从同一张图卡继续浏览')
  assert.equal(groveGroup.open, true)
  await click(readTrail)
  game.state.world.groveJournal = []
  await nextTick()
  await nextTick()
  assert.equal(folio(), null, '收录记录失效时立即收起旧的历史画页')
  const missing = groveGroup.querySelector('[aria-label^="查看携宠路线"]')
  await click(missing)
  assert.equal(dialog().querySelector('#map-destination').textContent, '0/explore/scent')
  assert.equal(writes.length, beforeAffairs + 2, '翻画、返回和定位缺页均不提交历练')
  await openHome()
  await enterAffairs()
  const companion = () => dialog().querySelector('[aria-label="洞府灵宠"]')
  game.state.world.companion = { id: 'other-pet', name: '小井', species: 'future-species' }
  await nextTick()
  assert.match(companion().textContent, /小井/)
  assert.equal(companion().querySelector('img'), null, '未知物种不借用其他宠物的形象')
  game.state.world.companion = undefined
  game.state.world.groveJournal = undefined
  await nextTick()
  const oldHome = companion().textContent
  assert.doesNotMatch(oldHome, /小井|圆栗|尚未领养/)
  game.state.world.companion = null
  game.state.world.groveJournal = []
  await nextTick()
  assert.notEqual(companion().textContent, oldHome, '未提供灵宠资料和已确认无宠使用不同状态')
  game.state.journey.pages = realms.flatMap(r => ['foot','pet','cart'].map(route => ({ ...pages[0], region: r.id, route })))
  game.state.journey.framed = '8/cart'
  await nextTick()
  await click(action('换画'))
  assert.equal(dialog().querySelectorAll('[data-page-key]').length, 3, '27 页收藏分页，不撑开洞府首屏')
  assert.equal(dialog().querySelector('[data-page-key][aria-current=true]').dataset.pageKey, '8/cart')
  await click(dialog().querySelector('[aria-label="上一组画页"]'))
  assert.ok(dialog().querySelector('[data-page-key="7/foot"]'))
  await click(action('返回画架'))
  assert.equal(writes.length, beforeAffairs + 2)
  await click(action('收起画页'))
  assert.deepEqual(writes.at(-1), { action: 'trip-frame', page: '' }, '收起挂画沿用既有空画页键')
  game.state.journey.pages = []
  await nextTick()
  assert.equal(wall(), null, '挂画记录与收藏不一致时不能展示假画页')
  await click(action('前往山海驿站'))
  assert.equal(document.querySelector('.workspace-head h2').textContent, '山海驿站')
  assert.equal(writes.length, beforeAffairs + 3, '其余洞府导航与读取都没有写入')
  const reflection = { ...pages[0], story: '携搭子重游竹桥', travelers: { hostName: '子云', guestName: '月樵' } }
  Object.assign(game.state.journey, { pages, reflections: [reflection], framed: '0/foot' })
  await click(action('同行手记'))
  const editions = dialog().querySelector('.station-journal select:not([name])')
  editions.value = 'mirror:foot'
  editions.dispatchEvent(new window.Event('change', { bubbles: true }))
  await nextTick()
  assert.match(dialog().querySelector('.journey-page').textContent, /携搭子重游竹桥.*月樵/)
  await click(action('装裱留影'))
  assert.deepEqual(writes.at(-1), { action: 'trip-frame', page: 'mirror:0/foot' })
  game.state.journey.framed = 'mirror:0/foot'
  await openHome()
  await enterAffairs()
  assert.match(wall().getAttribute('aria-description'), /月樵/)
  await click(action('换画'))
  assert.equal(dialog().querySelector('[data-page-key][aria-current=true]').dataset.pageKey, 'mirror:0/foot')
  assert.match(dialog().querySelector('[data-page-key="0/foot"]').getAttribute('aria-label'), /首游/)
  await click(dialog().querySelector('[data-page-key="0/foot"]'))
  assert.deepEqual(writes.at(-1), { action: 'trip-frame', page: '0/foot' }, '留影与首游可以分别装裱')
  await openHome()
  assert.equal(document.querySelector('.formation-entry'), null, '旧服缺阵法目录时保留原洞府')
  game.state = player()
  const offer = { level: 1, realm: 0, percent: 3, cost: 1200, dailyGain: 125, unlocked: true }
  const arrayLevels = [3,5,7,9,11,13,15,17,20].map((percent, i) => ({
    percent, level: i + 1, realm: i, cost: [1200,4800,19200,50400,144000,384000,921600,2073600,4320000][i],
  }))
  game.catalog.formation = { dailyMs: 7200000, levels: arrayLevels }
  game.state.daily = 50000
  game.state.formation = { level: 0, mode: 'idle', remainingMs: 0, percent: 0, next: { ...offer } }
  await nextTick()
  await click(document.querySelector('.formation-entry'))
  assert.match(dialog().textContent, /每天比现在多得\+125 修为/)
  assert.match(dialog().textContent, /还缺 600/)
  assert.ok(action('布置阵法').disabled)
  const priorToOverview = writes.length
  await click(action('九重加成'))
  const tierRows = () => [...dialog().querySelectorAll('.formation-overview tbody tr')]
  assert.equal(tierRows().length, 9)
  assert.deepEqual(tierRows().map(row => row.cells[2].textContent), arrayLevels.map(row => '+' + row.percent + '%'))
  assert.match(tierRows()[0].textContent, /一重\s*下一重.*炼气.*\+125.*1,200/s)
  assert.match(tierRows()[8].textContent, /九重.*渡劫.*\+20%.*\+833.*4,320,000/s)
  assert.equal(dialog().querySelector('.formation-overview .current'), null, '未布阵时不标记已有阵法')
  game.catalog.formation.levels = []
  await nextTick()
  assert.match(dialog().textContent, /暂未提供各重加成/)
  game.catalog.formation.levels = arrayLevels
  await click(action('修行与升阵'))
  assert.equal(writes.length, priorToOverview)
  game.state.stones = 1500
  await nextTick()
  assert.match(dialog().textContent, /升阵后剩余 300 灵石/)
  assert.match(dialog().textContent, /留足筑基丹炉费 800 灵石，还差 500/)
  const beforeUpgrade = writes.length
  await click(action('布置阵法'))
  assert.equal(document.activeElement, action('暂不升阵'))
  assert.equal(writes.length, beforeUpgrade)
  game.state.formation.next = { ...offer, cost: 1300 }
  await nextTick()
  assert.equal(action('确认花费 1,200 灵石'), undefined, '价格变化须重新选择')
  await click(action('布置阵法'))
  await click(action('确认花费 1,300 灵石'))
  assert.deepEqual(writes.at(-1), { action: 'formation-upgrade', level: 1, cost: 1300, realm: 0 })
  assert.ok([...document.querySelectorAll('.formation-stone')].every(el => el.dataset.level === '0'), '待回读时不能先点亮下一重')
  await click(action('开始打坐'))
  assert.deepEqual(writes.at(-1), { action: 'meditate', active: true })
  const seated = () => [...document.querySelectorAll('.meditation-dais [data-pose="meditate"]')]
  const auras = () => [...document.querySelectorAll('.meditation-aura')]
  const motes = () => [...document.querySelectorAll('.rim-motes')]
  assert.equal(seated().length, 0, '发出打坐指令后，先等待服务端确认角色状态')
  assert.equal(auras().length, 0)
  assert.equal(motes().length, 0)
  const savedFace = { shape: 'heart', skin: 'rose', hair: 'braid', eyes: 'smile', hairColor: '#784c41' }
  game.state.gear.paperDoll = { robe: true, hat: true, basket: true, sword: true, face: savedFace }
  game.state.gear.equipped.dye = 'rose-dye'
  game.state.formation = { level: 1, mode: 'meditate', remainingMs: 4800000, percent: 3,
    next: { level: 2, realm: 1, percent: 5, cost: 4800, dailyGain: 83, unlocked: false } }
  game.state.expedition = { region: 0, path: 'footprints' }
  await nextTick()
  assert.equal(seated().length, 2, '洞府及打开的阵盘都应展示正在打坐的角色')
  assert.equal(auras().length, 2, '洞府与阵盘弹窗跟随同一个已确认的打坐状态聚气')
  await openHome()
  const seatedCharacter = document.querySelector('.abode-character [data-pose="meditate"]')
  const fitting = sceneButton('人物换装')
  assert.ok(seatedCharacter && fitting && seatedCharacter.closest('.abode-character').contains(fitting), '打坐的人物上仍有换装入口')
  const beforeFitting = writes.length
  await click(fitting)
  assert.equal(title(), '衣橱')
  await openHome()
  assert.equal(writes.length, beforeFitting, '从打坐角色进入衣橱不会暂停打坐或更换装备')
  await click(document.querySelector('.formation-entry'))
  for (let level = 1; level <= 9; level++) {
    game.state.formation.level = level
    await nextTick()
    const stones = [...document.querySelectorAll('.formation-stone')]
    assert.equal(stones.length, 3, '入口、洞府人物脚下与面板均有阵盘')
    assert.equal(motes().length, 3, '打坐时三处共用当前阵法的粒子')
    for (const el of stones) {
      assert.equal(el.dataset.level, String(level))
      assert.equal(el.querySelector('img').getAttribute('src'), cultivationImage('spirit-array.webp'))
      assert.deepEqual([...el.querySelectorAll('[data-unlock]')].map(g => Number(g.dataset.unlock)),
        Array.from({length: level}, (_, i) => i + 1), '升级保留先前所有阵纹')
      assert.deepEqual([...el.querySelectorAll('[data-rim-tier]')].map(g => Number(g.dataset.rimTier)),
        Array.from({length: level}, (_, i) => i + 1), '盘沿装饰随同一重阵纹逐层累加')
    }
    assert.ok(auras().every(el => el.querySelectorAll('.qi-stream').length === (level >= 7 ? 5 : level >= 4 ? 4 : 3)))
  }
  game.state.formation.level = 1
  await nextTick()
  for (const figure of seated()) {
    assert.equal(figure.dataset.walking, 'false')
    const painted = JSON.parse(figure.querySelector('[data-portrait]').dataset.portrait)
    assert.deepEqual(painted, { variant: 'female', outfit: 'fisher', face: game.state.gear.paperDoll.face, pose: 'meditate', dye: '#aa5156' },
      '洞府与聚灵阵共用本人款式、捏脸、衣色与盘坐姿势')
  }
  assert.match(document.querySelector('.formation-entry').textContent, /一重聚灵阵今日余 1 小时 20 分钟/)
  assert.match(dialog().textContent, /修到筑基解锁/)
  assert.ok(action('升级阵法').disabled)
  await click(action('九重加成'))
  assert.equal(tierRows()[0].querySelector('small').textContent, '当前')
  assert.equal(tierRows()[1].querySelector('small').textContent, '下一重')
  assert.equal(tierRows()[1].cells[3].textContent, '+208', '总览展示相对无阵的加成，升阵预览则为相较当前的差额')
  await click(action('修行与升阵'))
  await click(action('暂停打坐'))
  assert.deepEqual(writes.at(-1), { action: 'meditate', active: false })
  assert.equal(seated().length, 2, '暂停回执未确认前维持原坐姿')
  game.state.formation.mode = 'idle'
  await nextTick()
  assert.equal(auras().length, 0, '暂停后两处都移除灵气动画')
  assert.equal(motes().length, 0, '停止打坐后入口和空阵盘都收起光点')
  await click(action('开始打坐'))
  game.state.formation.mode = 'meditate'
  await nextTick()
  assert.equal(auras().length, 2, '再次打坐时每处只恢复一套灵气')
  await click(action('继续上次巡猎'))
  assert.deepEqual(writes.at(-1), { action: 'hunt', active: true })
  game.state.formation.mode = 'hunt'
  await nextTick()
  assert.equal(seated().length, 0, '服务端确认转入巡猎后两处同步离开阵盘')
  assert.equal(motes().length, 0)
  assert.equal(auras().length, 0)
  await click(action('转为打坐'))
  assert.deepEqual(writes.at(-1), { action: 'meditate', active: true })
  game.state.realm = 8
  game.state.stones = 5000000
  game.state.formation = { level: 8, mode: 'idle', remainingMs: 7200000, percent: 17,
    next: { ...arrayLevels[8], unlocked: true, dailyGain: 1250000 } }
  await nextTick()
  await click(action('升级阵法'))
  assert.ok(action('确认花费 4,320,000 灵石'))
  game.state.ascended = true
  await nextTick()
  assert.equal(action('确认花费 4,320,000 灵石'), undefined, '即便旧目录的境阶和报价不变，飞升也须重新确认')
  assert.match(dialog().textContent, /仅改变阵盘外观，修为加成为 0/)
  assert.doesNotMatch(dialog().textContent, /1,250,000/)
  await click(action('九重加成'))
  assert.ok(tierRows().every(row => row.cells[3].textContent === '+0'))
  await click(action('修行与升阵'))
  game.state.formation.next = { ...arrayLevels[8], unlocked: true, ascended: true, dailyGain: 0 }
  const beforeAppearance = writes.length
  await click(action('升级阵法'))
  const payment = action('确认花费 4,320,000 灵石')
  assert.match(document.getElementById(payment.getAttribute('aria-describedby')).textContent, /修为加成为 0/)
  assert.equal(writes.length, beforeAppearance)
  await click(payment)
  assert.deepEqual(writes.at(-1), { action: 'formation-upgrade', level: 9, cost: 4320000, realm: 8, ascended: true })
  game.state.formation = { ...game.state.formation, level: 9, percent: 20, next: null }
  await nextTick()
  assert.match(dialog().textContent, /最高重/)
  await click(action('九重加成'))
  assert.equal(tierRows()[8].querySelector('small').textContent, '当前')
  assert.doesNotMatch(dialog().textContent, /下一重/)

  const guildMember = { id: '90172', name: '望海', theme: 1, members: 3 }
  function guildPlayer() {
    const account = player()
    account.realm = 2
    account.world.guild = { ...guildMember }
    account.materials.push({ ...account.materials[0], realm: 1 })
    return account
  }
  const guildBack = () => inWorkspace('返回宗门丹坊')
  const selectedRecipe = () => document.querySelector('[aria-label="炼制收藏"] h3')?.textContent
  const selectedRealm = () => document.querySelector('.realm-picker input:checked')?.value
  async function visitGuildMaterials() {
    await click(homeButton('宗门'))
    await click(inWorkspace('藏阁'))
    const missing = document.querySelector('[aria-label="筑基阶沧浪凝珠丹，查看丹方"]')
    assert.ok(missing)
    const fold = missing.closest('details')
    if (!fold.open) await click(fold.querySelector('summary'))
    await click(missing)
    assert.equal(selectedRecipe(), '沧浪凝珠丹')
    assert.equal(selectedRealm(), '1', '从缺藏选筑基丹方，当前人物已结丹')
    await click(inWorkspace('去区域1备料'))
    assert.equal(title(), '大地图')
    assert.equal(document.querySelector('.region-picker select').value, '1')
    assert.equal(inWorkspace('物产').getAttribute('aria-pressed'), 'true')
    assert.match(document.querySelector('.map-supply').textContent, /筑基阶.*沧浪凝珠丹/s)
    assert.ok(guildBack(), '只有宗门丹坊的备料行程带有返回入口')
    assert.equal(alchemyBack(), undefined, '宗门物产不出现个人丹房的返回按钮')
    assert.equal(inWorkspace('返回炼器坊'), undefined)
  }

  game.owner = 'guild-A'
  game.state = guildPlayer()
  await nextTick()
  const beforeGuildTrips = writes.length
  await visitGuildMaterials()
  await click(guildBack())
  assert.equal(title(), '宗门')
  assert.equal(selectedRecipe(), '沧浪凝珠丹')
  assert.equal(selectedRealm(), '1', '从物产返回保留原境阶')
  await openHome()
  await click(homeButton('大地图'))
  assert.equal(guildBack(), undefined, '普通地图不会继承上次备料的返回入口')
  await openHome()

  await visitGuildMaterials()
  game.state.world.guild = null
  await nextTick()
  assert.equal(guildBack(), undefined, '另一个窗口退宗后不能再跳回原丹方')
  game.state.world.guild = { ...guildMember }
  await nextTick()
  assert.equal(guildBack(), undefined, '重新入宗也不会恢复旧的返回目标')
  await openHome()

  await visitGuildMaterials()
  game.owner = 'guild-B'
  game.state = guildPlayer()
  await nextTick()
  assert.equal(guildBack(), undefined, '同宗门的另一个账号也不能接管上个账号的备料行程')
  await click(homeButton('大地图'))
  assert.equal(guildBack(), undefined)
  assert.equal(writes.length, beforeGuildTrips, '选方、备料及返回不会扣料或自动开始巡猎')

  await openHome()
  game.state.stones = 2400
  Object.assign(game.state.materials[1], { herb: 48, beast: 24 })
  await click(homeButton('宗门'))
  await click(document.querySelector('.realm-picker input[value="1"]'))
  await click(inWorkspace('炼制宗门收藏'))
  assert.deepEqual(writes.slice(beforeGuildTrips), [{ action: 'guild-craft', realm: 1 }])
  game.message = '炼成沧浪凝珠丹'
  game.noticeAction = 'guild-craft'
  await nextTick()
  assert.ok(document.querySelector('[aria-label="炼制收藏"]'), '收到写回执后须等本人状态回读')
  const confirmed = JSON.parse(JSON.stringify(game.state))
  game.readError = '洞府读取失败'
  game.state = null
  await nextTick()
  assert.equal(document.querySelector('[aria-label="我的宗门收藏"]'), null)
  game.readError = ''
  game.state = { ...confirmed, world: { ...confirmed.world, collection: [{ theme: 1, realm: 0, name: '沧浪凝珠丹' }] } }
  await nextTick()
  assert.equal(selectedRealm(), '1', '先恢复了旧快照时继续显示原丹方')
  assert.equal(document.querySelector('[aria-label="我的宗门收藏"]'), null)
  confirmed.world.collection = [{ theme: 1, realm: 1, name: '沧浪凝珠丹' }]
  game.state = confirmed
  await nextTick()
  const found = document.querySelector('[aria-label="我的宗门收藏"]')
  assert.ok(found, '读取失败重挂载后，首个含目标的快照应恢复藏阁')
  assert.match(found.textContent, /沧浪凝珠丹.*筑基阶/s)
  assert.equal(writes.length, beforeGuildTrips + 1, '读失败后恢复收藏不需要再炼一次')

  await openHome()
  game.catalog.world.guildStudy = { goal: 6, herb: 8, beast: 4, feeUnits: 2 }
  game.catalog.world.themes.push({ ...catalog.world.themes[0], id: 2, name: '观星台', recipe: '星纹夜明丹' })
  game.state = guildPlayer()
  game.state.world.guild.study = {
    contributedToday: false, roster: [{ name: '小竹', me: true, realm: 2, ascended: false, contributions: 1 }],
    projects: [{theme: 0, count: 5, unlocked: false}, {theme: 1, count: 0, unlocked: true}, {theme: 2, count: 0, unlocked: false}],
    pages: [],
  }
  game.state.world.daily = { date: '2026-12-12' }
  game.state.materials[1].beast = 3
  const beginStudy = writes.length
  await click(homeButton('宗门'))
  const project = id => document.querySelectorAll('.research .scroll')[id]
  const projectRealm = id => document.querySelectorAll('.research fieldset button')[id]
  assert.match(project(0).textContent, /青叶留香丹.*5 \/ 6/s)
  await click(inWorkspace('共建一份'))
  assert.ok(inWorkspace('确认交付'))
  await click(project(1))
  assert.ok(!inWorkspace('确认交付'), '改选另一张客方不能带入原确认')
  await click(projectRealm(1))
  await click(inWorkspace('去区域1备料'))
  assert.match(document.querySelector('.map-supply').textContent, /筑基阶.*观星台共建/s)
  game.state.world.guild.study.contributedToday = true
  await nextTick()
  assert.match(document.querySelector('.map-supply').textContent, /今日已共建/)
  game.state.world.guild.study.contributedToday = false
  Object.assign(game.state.world.guild.study.projects[2], { unlocked: true, count: 6 })
  await nextTick()
  assert.match(document.querySelector('.map-supply').textContent, /客方已开放，无需再备料/)
  assert.equal(document.querySelector('.map-supply button'), null, '同门已经集齐时无需继续备料')
  Object.assign(game.state.world.guild.study.projects[2], { unlocked: false, count: 0 })
  game.state.materials[1].beast = 4
  await nextTick()
  assert.match(document.querySelector('.map-supply').textContent, /用料已齐/)
  await click(inWorkspace('返回宗门共建'))
  assert.equal(project(1).getAttribute('aria-pressed'), 'true')
  assert.equal(projectRealm(1).getAttribute('aria-pressed'), 'true')
  assert.equal(writes.length, beginStudy)
  await click(inWorkspace('共建一份'))
  game.state.world.daily.date = '2026-12-13'
  await nextTick()
  assert.ok(!inWorkspace('确认交付'), '跨日后不能沿用昨天的确认')
  await click(project(0))
  await click(inWorkspace('共建一份'))
  await click(inWorkspace('确认交付'))
  assert.deepEqual(writes.at(-1), { action: 'guild-contribute', guildId: game.state.world.guild.id, theme: 0, realm: 1, date: '2026-12-13' })
  game.state.world.guild.study.contributedToday = true
  Object.assign(game.state.world.guild.study.projects[0], { unlocked: true, count: 6 })
  const contributed = JSON.parse(JSON.stringify(game.state))
  game.readError = '洞府读取失败'
  game.state = null
  await nextTick()
  game.readError = ''
  game.state = contributed
  await nextTick()
  assert.equal(project(0).getAttribute('aria-pressed'), 'true', '交付后的回读失败，恢复时仍停在已解锁客方')
  await click(project(1))
  assert.match(dialog().textContent, /今日已共建/)
  assert.ok(!inWorkspace('共建一份'))
  await click(project(0))
  await click(inWorkspace('去丹坊炼制'))
  assert.equal(selectedRecipe(), '青叶留香丹')
  assert.equal(selectedRealm(), '1')
  await click(inWorkspace('去区域1备料'))
  Object.assign(game.state.materials[1], { herb: 48, beast: 24 })
  game.state.stones = 2400
  await click(guildBack())
  assert.equal(selectedRecipe(), '青叶留香丹', '客席丹方备料返回后不切到本门')
  assert.equal(selectedRealm(), '1')
  await click(inWorkspace('炼制宗门收藏'))
  assert.deepEqual(writes.at(-1), { action: 'guild-craft', guildId: game.state.world.guild.id, theme: 0, realm: 1 })
  game.state.world.collection.push({ theme: 0, realm: 1, name: '青叶留香丹' }, { theme: 1, realm: 0, name: '沧浪凝珠丹' })
  game.state.world.guild.study.pages.push({ theme: 0, realm: 1, author: '小竹', at: start })
  await nextTick()
  assert.match(document.querySelector('.collected-target').textContent, /青叶留香丹.*新收录/s)
  await click(inWorkspace('宗谱'))
  assert.equal(document.querySelectorAll('.register .page').length, 27)
  assert.match(document.querySelector('.register .stamped').getAttribute('aria-description'), /小竹 首录/)
  await click(inWorkspace('免费补录 1 页'))
  assert.deepEqual(writes.at(-1), { action: 'guild-publish', guildId: game.state.world.guild.id })
  game.state.world.guild.study.pages.push({ theme: 1, realm: 0, author: '', at: start })
  await nextTick()
  assert.equal(document.querySelectorAll('.register .stamped').length, 2)
  assert.ok(!inWorkspace('免费补录 1 页'))
  await click(document.querySelector('.register [data-item-name="炼气阶星纹夜明丹"]'))
  assert.equal(project(1).getAttribute('aria-pressed'), 'true')
  await click(inWorkspace('宗务'))
  assert.match(document.querySelector('.member-list').textContent, /小竹.*共建 1 份/s)
  assert.equal(writes.length, beginStudy + 3)
  await openHome()
  delete game.catalog.world.guildStudy
  game.catalog.world.themes.pop()

  function alchemist() {
    const account = player()
    account.realm = 1
    account.materials.push({ ...account.materials[0], realm: 1, catalysts: [1, 1, 0, 0], reagents: { dew: 0 } })
    return account
  }
  async function startRegionalTrip() {
    await click(homeButton('丹房'))
    await chooseFamily('修为')
    await click(document.querySelector('.recipe-shelf input[value=spirit]'))
    const formula = currentFormula()
    formula.value = 'regional'
    formula.dispatchEvent(new window.Event('change', { bubbles: true }))
    await chooseCatalyst(1)
    await visitAlchemyMap('去区域1备料')
  }
  game.owner = '炼丹甲'
  game.state = alchemist()
  await nextTick()
  const beforeTravel = writes.length
  await startRegionalTrip()
  await openHome()
  await click(homeButton('丹房'))
  assert.equal(document.querySelector('.recipe-shelf :checked').value, 'spirit')
  assert.equal(currentFormula().value, 'regional', '常规丹房入口应接回同一份地方方')
  assert.equal(document.querySelector('.catalyst-pick select').selectedIndex, 1)
  await visitAlchemyMap('去区域1备料')
  game.state.realm = 2
  await nextTick()
  assert.equal(alchemyBack(), undefined, '在地图期间升境，原境的炉不能悄悄改成新境丹方')
  await openHome()
  game.state = alchemist()
  await startRegionalTrip()
  game.owner = '炼丹乙'
  game.state = alchemist()
  await nextTick()
  await click(homeButton('大地图'))
  assert.equal(alchemyBack(), undefined, '换号后相同境阶也不能接着上一人的炉备料')
  await openHome()
  await click(homeButton('丹房'))
  assert.equal(document.querySelector('.recipe-shelf :checked').value, 'qi')
  assert.equal(document.querySelector('.catalyst-pick select').selectedIndex, 0)
  assert.equal(writes.length, beforeTravel)

  const smith = () => {
    const account = player()
    account.realm = 2
    account.materials.push({ ...account.materials[0], realm: 1, herb: 10, beast: 7 })
    account.expedition = { startedAt: 0, region: 0, path: 'footprints', elapsedMs: 0 }
    return account
  }
  const robePlan = game.catalog.gear.items.find(i => i.id === 'linen-robe')
  Object.assign(robePlan, {
    rolls: [{ grade: 2, chance: 100, min: 10, max: 14 }],
    affixes: [{ id: 'guard', name: '护身', description: '反击减伤。', chance: 50 }, { id: 'swift', name: '轻身', description: '先手出招。', chance: 50 }],
  })
  const forgeBack = () => inWorkspace('返回炼器坊')
  const forgeRobe = () => inWorkspace('打造筑基阶素纹法衣')
  async function visitForgeMaterials() {
    const before = writes.length
    await click(homeButton('炼器坊'))
    assert.equal(document.querySelector('.item-rack [aria-pressed="true"]').dataset.itemName, '青竹飞剑')
    await click(document.querySelector('.item-rack [data-item-name="素纹法衣"]'))
    const realm = document.querySelector('.bench-controls select')
    assert.equal(realm.value, '2')
    realm.value = '1'
    realm.dispatchEvent(new window.Event('change', { bubbles: true }))
    await nextTick()
    assert.ok(forgeRobe().disabled)
    await click(inWorkspace('去区域1备料'))
    assert.equal(title(), '大地图')
    assert.equal(document.querySelector('.region-picker select').value, '1')
    assert.equal(inWorkspace('物产').getAttribute('aria-pressed'), 'true')
    const needs = document.querySelector('.map-supply')
    assert.match(needs.textContent, /筑基阶/)
    assert.match(needs.textContent, /素纹法衣/)
    assert.ok(forgeBack())
    assert.equal(alchemyBack(), undefined)
    assert.equal(guildBack(), undefined)
    assert.equal(writes.length, before, '打开地图只预览这张图纸的产地')
  }

  game.owner = '炼器甲'
  game.state = smith()
  await nextTick()
  const beforeForging = writes.length
  await visitForgeMaterials()
  await click(inWorkspace('去历练备料'))
  assert.equal(inWorkspace('历练').getAttribute('aria-pressed'), 'true')
  assert.equal(document.activeElement.textContent.trim(), '区域1历练')
  assert.equal(game.state.world.region, 0, '预览其他区域的路线不会移动角色')
  assert.equal(writes.length, beforeForging, '打开路线不会代替玩家开始巡猎')
  await click(inWorkspace('物产'))
  Object.assign(game.state.materials.find(r => r.realm === 1), { herb: 12, beast: 8 })
  await nextTick()
  assert.match(document.querySelector('.map-supply').textContent, /用料已齐/)
  await click(forgeBack())
  assert.equal(title(), '炼器坊')
  assert.equal(document.activeElement.id, 'cultivation-forge-blueprint')
  assert.equal(document.querySelector('.item-rack [aria-pressed="true"]').dataset.itemName, '素纹法衣')
  assert.equal(document.querySelector('.bench-controls select').value, '1')
  assert.equal(forgeRobe().disabled, false)
  assert.equal(writes.length, beforeForging, '备齐、返回原图纸均不会自动开炉')
  await click(forgeRobe())
  assert.deepEqual(writes.slice(beforeForging), [{ action: 'gear-forge', item: robePlan.id, realm: 1 }])
  const olderRobe = { id: robePlan.id, realm: 1, grade: 2, power: 10, affix: 'swift', instanceId: 'f-old' }
  const resultRobe = { ...olderRobe, power: 14, affix: 'guard', instanceId: 'f-forged' }
  game.forgedItem = resultRobe.instanceId
  game.state.gear.owned = [olderRobe]
  await nextTick()
  assert.equal(inWorkspace('查看本炉成品'), undefined, '回执所指实例未回读，同境同名的旧法衣不能冒充成品')
  game.state.gear.owned = [olderRobe, resultRobe, { ...olderRobe, instanceId: 'f-other-window' }]
  await nextTick()
  assert.match(document.querySelector('[aria-label="最近一炉"]').textContent, /素纹法衣.*筑基阶.*上品/s)
  await click(inWorkspace('查看本炉成品'))
  const instances = [...document.querySelectorAll('[aria-label="同名成品"] button')]
  assert.deepEqual(instances.map(b => b.getAttribute('aria-pressed')), ['false', 'true', 'false'])
  assert.match(document.querySelector('.chosen-heading').textContent, /素纹法衣.*筑基阶.*上品/s)
  assert.match(document.querySelector('.forged-affix').textContent, /护身.*反击减伤/s)
  assert.equal(writes.length, beforeForging + 1, '查看成品只定位实例')
  await openHome()
  await click(homeButton('大地图'))
  assert.equal(forgeBack(), undefined, '独立打开地图不会沿用旧图纸')
  await openHome()

  game.state = smith()
  await visitForgeMaterials()
  game.catalog.gear.items = game.catalog.gear.items.filter(i => i.id !== robePlan.id)
  await nextTick()
  assert.equal(forgeBack(), undefined, '目录移除原图纸时不退回其他图纸')
  assert.equal(document.querySelector('.map-supply'), null)
  game.catalog.gear.items.push(robePlan)
  await nextTick()
  assert.equal(forgeBack(), undefined, '目录再次提供图纸也不恢复已取消的备料')
  await openHome()
  await visitForgeMaterials()
  game.owner = '炼器乙'
  game.state = smith()
  await nextTick()
  await click(homeButton('大地图'))
  assert.equal(forgeBack(), undefined, '同境界的另一个账号不能接着原玩家的图纸备料')
  assert.equal(writes.length, beforeForging + 1)

  const workOrders = [
    { tab: '重铸升阶', realm: 2, action: '重铸结丹阶素纹法衣', command: { action: 'gear-reforge', item: resultRobe.instanceId, realm: 2 } },
    { tab: '镌刻器纹', realm: 0, action: '消耗材料刻纹', command: { action: 'gear-engrave', item: resultRobe.instanceId, mark: 'guard' } },
  ]
  const sameNamePieces = () => [...document.querySelectorAll('[aria-label="同名成品"] button')]
  game.catalog.gear.marks = [{ id: 'guard', name: '守元', slot: 'robe', description: '抵挡反击', realm: 0, cost: { grit: 2, marrow: 1 } }]
  game.forgedItem = ''
  async function gatherForSecondRobe(work, spare = resultRobe) {
    await openHome()
    const account = smith()
    account.world.region = 1
    account.materials.push({ ...account.materials[1], realm: 2 })
    account.materials[0].reagents = { grit: 1, marrow: 0 }
    account.gear.owned = [{ ...olderRobe }, { ...spare }]
    account.gear.equipped = { robe: robePlan.id }
    account.gear.equippedInstances = { robe: olderRobe.instanceId }
    game.state = account
    await nextTick()
    await click(homeButton('炼器坊'))
    await click(inWorkspace(work.tab))
    await click(document.querySelector('.item-rack [data-item-name="素纹法衣"]'))
    const copies = sameNamePieces()
    assert.match(copies[0].textContent, /在穿/)
    await click(copies[1])
    await click(inWorkspace('去区域' + work.realm + '备料'))
    assert.equal(title(), '大地图')
    assert.equal(document.querySelector('.region-picker select').value, String(work.realm))
    assert.equal(inWorkspace('物产').getAttribute('aria-pressed'), 'true')
    const supply = document.querySelector('.map-supply').textContent
    assert.match(supply, /素纹法衣/)
    assert.match(supply, work.realm === 2 ? /重铸/ : /守元/)
    assert.ok(forgeBack())
  }
  for (const work of workOrders) {
    const started = writes.length
    await gatherForSecondRobe(work)
    const list = game.state.gear.owned
    game.state.gear.owned = [list[1], list[0]]
    if (work.realm === 2) Object.assign(game.state.materials.find(r => r.realm === 2), { herb: 12, beast: 8 })
    else game.state.materials[0].reagents = { grit: 2, marrow: 1 }
    await nextTick()
    assert.match(document.querySelector('.map-supply').textContent, /用料已齐/)
    await click(forgeBack())
    assert.equal(title(), '炼器坊')
    assert.equal(document.activeElement.id, 'cultivation-forge-piece')
    assert.equal(inWorkspace(work.tab).getAttribute('aria-selected'), 'true')
    assert.deepEqual(sameNamePieces().map(b => b.getAttribute('aria-pressed')), ['true', 'false'], '库存次序改变后仍选择原来未穿的实例')
    if (work.command.action === 'gear-engrave') assert.equal(document.querySelector('.engraving h4').textContent, '守元纹')
    const submit = inWorkspace(work.action)
    assert.equal(submit.disabled, false)
    assert.equal(writes.length, started, '备料往返与库存刷新不提交重铸或刻纹')
    await click(submit)
    assert.deepEqual(writes.slice(started), [work.command])
  }

  const beforeInvalidTrips = writes.length
  async function invalidateWork(work, update, spare) {
    await gatherForSecondRobe(work, spare)
    const oldBack = forgeBack()
    game.state.gear.owned = update(game.state.gear.owned)
    await click(oldBack)
    assert.equal(title(), '大地图', '同一刻点击原入口也不能恢复已失效的工序')
    assert.equal(forgeBack(), undefined)
    assert.equal(document.querySelector('.map-supply'), null)
  }
  await invalidateWork(workOrders[0], ([worn, spare]) => [worn, { ...spare, realm: 2 }])
  await invalidateWork(workOrders[1], ([worn, spare]) => [worn, { ...spare, mark: 'guard' }])
  await invalidateWork(workOrders[0], ([worn]) => [worn])
  const legacyRobe = { id: robePlan.id, realm: 1 }
  await invalidateWork(workOrders[1], ([worn, legacy]) => [worn, { ...legacy, instanceId: robePlan.id }], legacyRobe)
  assert.equal(writes.length, beforeInvalidTrips, '另一窗口已完成、实例已消失或被同名新件替代，均不补发操作')

  const wornSword = { id: 'bamboo-sword', instanceId: 'f-worn', realm: 0, grade: 1, power: 12 }
  const markedSword = { id: wornSword.id, instanceId: 'f-1', realm: 1, grade: 2, power: 14, affix: 'guard', mark: 'edge' }
  game.catalog.gear.items.find(i => i.id === wornSword.id).affixes = [{ id: 'guard', name: '护主' }]
  game.catalog.gear.marks.push({ id: 'edge', name: '破锋', slot: 'weapon', description: '每三击追加伤害', realm: 0, cost: { grit: 2, marrow: 1 } })
  game.owner = '试剑甲'
  game.state = smith()
  game.state.gear.owned = [wornSword, markedSword]
  game.state.gear.equipped = { weapon: wornSword.id }
  game.state.gear.equippedInstances = { weapon: wornSword.instanceId }
  await nextTick()
  const beforeSpar = writes.length
  async function selectSecondForMark(name) {
    await click(homeButton('炼器坊'))
    await click(inWorkspace('镌刻器纹'))
    await click(document.querySelector('.item-rack [data-item-name="' + name + '"]'))
    const second = sameNamePieces()[1]
    assert.ok(second.hasAttribute('data-dismiss-hint'), '点选同名成品后收起提示，试打入口可操作')
    await click(second)
  }
  await selectSecondForMark('青竹飞剑')
  const tryMark = () => inWorkspace('试打刻纹前后')
  const openComparison = async () => { tryMark().focus(); await click(tryMark()) }
  const option = () => document.querySelector('[aria-label="试剑配置"] select[name=item]')
  const report = () => document.querySelector('[aria-label="试剑战报"]')
  await openComparison()
  assert.equal(title(), '试剑台')
  assert.equal(option().value, markedSword.instanceId)
  assert.match(option().selectedOptions[0].textContent, /上品.*14%.*护主.*未穿/s)
  assert.match(option().closest('.contender-card').querySelector('small').textContent, /筑基阶.*未穿/)
  assert.equal(inWorkspace('破锋 · 刻纹前后').getAttribute('aria-pressed'), 'true')
  assert.equal(sparRequests.length, 0, '从未穿的剑打开试剑前后对照不会自动请求')
  async function requestReport(target = 'elite', piece = markedSword, mark = 'edge') {
    sparReply = Promise.withResolvers()
    await click(inWorkspace('免费试打'))
    const { url, method } = sparRequests.at(-1)
    assert.equal(method, 'GET')
    assert.equal(url.pathname, '/api/v3/me/cultivation/spar')
    assert.deepEqual(Object.fromEntries(url.searchParams), { itemId: piece.instanceId, target, seal: 'attack', mark })
  }
  // 本地 Rhythm 的两份对照。狼王战能看到多打的伤害，普通战两侧都打满血量仍有破锋贡献。
  const unmarked = { hits: 12, counters: 12, won: false, remainingHp: 0, monsterRemainingHp: 108,
    totalDamage: 372, damageTaken: 1000, markDamage: 0, markBlocked: 0, edgeTriggers: 0, powerDamage: -2, powerBlocked: 0 }
  const enhanced = { ...unmarked, monsterRemainingHp: 100, totalDamage: 380, markDamage: 8, edgeTriggers: 4 }
  const wolfKing = { code: 0, data: { itemId: markedSword.instanceId, target: 'elite', mark: 'edge', region: 0,
    monsterName: '碧鬃狼王', monsterHp: 480, current: unmarked, candidate: enhanced } }
  const ordinaryFight = { ...unmarked, hits: 4, counters: 3, won: true, remainingHp: 880, monsterRemainingHp: 0, totalDamage: 100, damageTaken: 120 }
  const bambooWolf = { code: 0, data: { ...wolfKing.data, target: 'normal', monsterName: '竹影狼', monsterHp: 100,
    current: ordinaryFight, candidate: { ...ordinaryFight, markDamage: 2, edgeTriggers: 1 } } }
  async function deliverReport(duel = wolfKing) {
    sparReply.resolve(duel)
    await new Promise(resolve => setImmediate(resolve))
    await nextTick()
  }
  await requestReport()
  await deliverReport()
  assert.match(report().querySelector('caption').textContent, /碧鬃狼王/)
  const damageRow = [...report().querySelectorAll('tbody tr')].find(tr => tr.cells[0].textContent === '破锋纹追加伤害')
  const gearRow = label => [...report().querySelectorAll('tbody tr')].find(tr => tr.cells[0].textContent === label)
  assert.deepEqual([...gearRow('主属性浮动（相对图纸）').cells].slice(1).map(cell => cell.textContent), ['少打 2 点', '少打 2 点'])
  assert.deepEqual([...gearRow('词缀').cells].slice(1).map(cell => cell.textContent), ['0 点', '0 点'])
  assert.doesNotMatch(report().textContent, /守元纹抵挡伤害/, '只有破锋触发时不列另一道纹')
  assert.deepEqual([...damageRow.cells].slice(1).map(cell => Number(cell.textContent)), [unmarked.markDamage, enhanced.markDamage])
  const impact = report().querySelector('.spar-delta').textContent
  assert.match(impact, /破锋纹追加伤害/)
  assert.ok(impact.includes(enhanced.markDamage + ' 点') && impact.includes('触发 ' + enhanced.edgeTriggers + ' 次'))
  async function chooseOrdinaryWolf() {
    const opponent = document.querySelector('[aria-label="试剑配置"] select[name=target]')
    opponent.value = 'normal'
    opponent.dispatchEvent(new window.Event('change', { bubbles: true }))
    await nextTick()
    assert.equal(report(), null, '换小怪后不会继续显示狼王的数据')
  }
  await chooseOrdinaryWolf()
  await requestReport('normal')
  await deliverReport(bambooWolf)
  assert.match(report().querySelector('caption').textContent, /竹影狼/)
  assert.match(report().querySelector('.spar-delta').textContent, /破锋纹追加伤害.*2 点.*触发 1 次/s,
    '小怪两边都打足100血，仍显示破锋实际追加的2点')
  game.state.gear.owned = [markedSword, wornSword]
  await nextTick()
  await click(inWorkspace('返回炼器坊'))
  assert.equal(inWorkspace('镌刻器纹').getAttribute('aria-selected'), 'true')
  assert.deepEqual(sameNamePieces().map(b => b.getAttribute('aria-pressed')), ['true', 'false'], '返回后仍选中原实例')
  assert.equal(document.activeElement, tryMark(), '键盘焦点回到发起试打的按钮')
  assert.equal(sparRequests.length, 2)

  await openComparison()
  await requestReport()
  await deliverReport()
  game.state.gear.owned[0].power++
  await nextTick()
  assert.equal(report(), null, '同一把剑属性变化后清掉旧战报')
  await requestReport()
  game.state.gear.owned = [wornSword]
  await nextTick()
  assert.equal(sparRequests.at(-1).signal.aborted, true)
  await deliverReport()
  assert.equal(report(), null, '目标消失后迟到的响应不能再显示')
  assert.equal(option().value, '', '目标消失不会改选身上那把同名剑')
  assert.ok(inWorkspace('免费试打').disabled)
  await click(inWorkspace('返回炼器坊'))
  assert.equal(document.querySelector('[aria-label="当前器物"]'), null, '返回时不会拿同名旧剑充当消失的成品')
  assert.deepEqual(game.state.gear.equippedInstances, { weapon: wornSword.instanceId })

  await openHome()
  game.state.gear.owned = [wornSword, markedSword]
  await selectSecondForMark('青竹飞剑')
  tryMark().click()
  game.state.gear.owned = [wornSword]
  await nextTick()
  assert.equal(title(), '试剑台')
  assert.equal(option().value, '', '发起试打后、试剑台刚要挂载时实例消失，也不能默认借用在穿的剑')
  assert.ok(inWorkspace('免费试打').disabled)
  await click(inWorkspace('返回炼器坊'))
  await openHome()

  game.state.gear.equipped = {}
  game.state.gear.equippedInstances = {}
  game.state.gear.owned = [{ id: wornSword.id, realm: 0, mark: 'edge' }]
  await click(homeButton('炼器坊'))
  await click(inWorkspace('镌刻器纹'))
  await click(document.querySelector('.item-rack [data-item-name="青竹飞剑"]'))
  await openComparison()
  assert.equal(option().value, wornSword.id, '旧版成品沿用自己的装备编号')
  game.state.gear.owned = []
  await nextTick()
  assert.equal(option().value, '', '最后一件旧版成品消失，目录里同编号的借用图纸不能冒充原件')
  assert.ok(inWorkspace('免费试打').disabled)
  assert.equal(sparRequests.length, 4, '重新进入与候选失效都不自动重读战报')

  await click(inWorkspace('返回炼器坊'))
  await openHome()
  const guardRobe = { ...resultRobe, mark: 'guard' }
  game.state.gear.owned = [olderRobe, guardRobe]
  game.state.gear.equipped = { robe: olderRobe.id }
  game.state.gear.equippedInstances = { robe: olderRobe.instanceId }
  await selectSecondForMark('素纹法衣')
  await openComparison()
  assert.equal(option().value, guardRobe.instanceId)
  await requestReport('elite', guardRobe, 'guard')
  // 本地守元实测：狼王战两侧均力竭，累计承伤相同，仍有六次有效格挡。
  const withoutGuard = { ...unmarked, hits: 13, counters: 13, totalDamage: 403, monsterRemainingHp: 77, guardTriggers: 0 }
  const robeTrial = { ...wolfKing.data, itemId: guardRobe.instanceId, mark: 'guard' }
  await deliverReport({ code: 0, data: { ...robeTrial, current: withoutGuard, candidate: { ...withoutGuard, markBlocked: 36, guardTriggers: 6 } } })
  assert.match(report().querySelector('.spar-delta').textContent, /守元纹抵挡伤害.*36 点.*触发 6 次/s,
    '显示守元的抵挡和触发，不能取零值的破锋字段或两侧累计承伤差')
  await chooseOrdinaryWolf()
  await requestReport('normal', guardRobe, 'guard')
  const withoutGuardNormal = { ...ordinaryFight, remainingHp: 889, damageTaken: 111, guardTriggers: 0 }
  await deliverReport({ code: 0, data: { ...bambooWolf.data, itemId: guardRobe.instanceId, mark: 'guard', current: withoutGuardNormal,
    candidate: { ...withoutGuardNormal, remainingHp: 892, damageTaken: 108, markBlocked: 3, guardTriggers: 1 } } })
  assert.match(report().querySelector('.spar-delta').textContent, /守元纹抵挡伤害.*3 点.*触发 1 次/s)
  await click(inWorkspace('返回炼器坊'))
  assert.deepEqual(sameNamePieces().map(b => b.getAttribute('aria-pressed')), ['false', 'true'])
  assert.deepEqual(game.state.gear.equippedInstances, { robe: olderRobe.instanceId })
  assert.equal(document.activeElement, tryMark())
  assert.equal(sparRequests.length, 6)
  assert.equal(writes.length, beforeSpar, '查看战报、返回或断线过程中不装备、不刻纹、不消耗')
  game.owner = '气修甲'
  game.state = { ...smith(), realm: 4, path: { discipline: 'qi', oath: 'immortal', level: 1 }, stones: 1500 }
  game.catalog.path = { disciplineRealm: 1, oathRealm: 4, levels: [
    { level: 1, realm: 1, percent: 12, herb: 0, beast: 0, stones: 0 },
    { level: 2, realm: 2, percent: 14, herb: 12, beast: 8, stones: 1600 },
    { level: 3, realm: 4, percent: 16, herb: 12, beast: 8, stones: 4800 },
  ] }
  Object.assign(game.catalog.realms[2], { herbName: '丹霞花', beastName: '赤焰翎', stoneRate: 321 })
  game.state.materials.push({ realm: 2, herb: 12, beast: 5, legacyMain: 2, catalysts: [0,0,0,0] })
  await nextTick()
  const beforeRefinement = writes.length
  await click(homeButton('人物装备'))
  await click(inWorkspace('修习功法'))
  const refineDetails = () => document.querySelector('#cultivation-path-refine-2')
  const refineBack = () => inWorkspace('返回修行功法')
  await click(refineDetails().querySelector('summary'))
  assert.match(refineDetails().querySelector('.cost-shortfall').textContent, /赤焰翎 1 份.*灵石 100 枚/s,
    '按目录灵石报价、抵扣旧主材后的净缺口显示')
  await click(inWorkspace('去区域2备料'))
  assert.equal(document.querySelector('.region-picker select').value, '2', '化神角色补练第二重，需去结丹材料地图')
  assert.match(document.querySelector('.map-supply').textContent, /结丹阶.*气修 · 仙道.*功法第 2 重/s)
  await click(refineBack())
  assert.ok(refineDetails().open)
  assert.equal(document.activeElement, refineDetails().querySelector('summary'))
  assert.ok(inWorkspace('材料或灵石不足').disabled, '材料未齐时也能回来看原功法')
  await click(inWorkspace('去区域2备料'))
  game.state.stones = 1600
  game.state.materials.at(-1).beast = 6
  await nextTick()
  assert.match(document.querySelector('.map-supply').textContent, /用料已齐/)
  await click(refineBack())
  assert.equal(writes.length, beforeRefinement, '地图往返只导航，不启动巡猎或精修')
  await click(inWorkspace('消耗材料精修'))
  assert.deepEqual(writes.slice(beforeRefinement), [{ action: 'path-refine', level: 2 }])
  game.state.stones = 0
  await nextTick()
  await click(inWorkspace('去区域2备料'))
  game.state.path.level = 2
  await nextTick()
  assert.equal(refineBack(), undefined, '另一窗口已精修，旧备料行程不能改投下一重')
} finally {
  app.unmount()
  window.close()
  delete globalThis.pathTest
}
console.log('PASS 洞府事务、修行手记与收藏、装备/神器入口、丹方与炼器备料、成品重铸刻纹与试剑、渡劫、宗门选方、焦点导航及飞升历程')
