import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import ts from 'typescript'
import { moduleFrom } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>')
for (const key of ['window', 'document', 'history', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick, ref } = await import('vue')
const { parse, compileScript } = await import('@vue/compiler-sfc')
async function component(name) {
  const file = new URL('../src/components/cultivation/' + name + '.vue', import.meta.url)
  const { descriptor } = parse(await readFile(file, 'utf8'), { filename: file.pathname })
  const script = compileScript(descriptor, { id: name, inlineTemplate: true })
  const { outputText } = ts.transpileModule(script.content, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  const js = outputText.replace(/from (['"])(vue|vue-router)\1/g, (_, quote, id) => 'from ' + quote + import.meta.resolve(id) + quote)
    .replace(/from (['"])@\/(.*?)\1/g, (_, quote, path) => 'from ' + quote + new URL('../src/' + path + '.ts', import.meta.url).href + quote)
  return (await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))).default
}
const GroveCompanion = await component('GroveCompanion')

const regions = Array.from({ length: 9 }, (_, id) => ({
  id, name: '地图' + id, encounter: { footprints: '足迹' + id, scent: '气味' + id },
}))
const catalog = ref({ world: { regions }, realms: regions.map(({ id }) => ({ id, name: '境界' + id })) })
const pet = { id: '1', name: '旧灵宠', species: 'momota' }
const pages = regions.flatMap(({ id }) => ['footprints', 'scent'].map(path => ({
  region: id, path, title: '初访' + id + path, story: '旧见闻' + id + path,
  companion: path === 'scent' ? pet : null, at: 1000,
})))
const world = ref({ region: 0, companion: null, groveJournal: [], encounterJournal: [] })
const visits = []
const app = createApp({ render: () => h(GroveCompanion, {
  catalog: catalog.value, realm: 0, world: world.value, onVisit: region => visits.push(region),
}) })
app.component('RouterLink', { setup: (_, { slots }) => () => h('a', slots.default?.()) })
app.mount('#app')

const summaries = () => [...document.querySelectorAll('details details > summary')].map(s => s.textContent)
const rows = () => [...document.querySelectorAll('details li')].map(li => li.textContent)
const filter = () => document.querySelector('input[type=checkbox]').click()
try {
  assert.equal(summaries().length, 9)
  assert.equal(rows().length, 18)
  assert.ok(rows().every(text => text.includes('未收录')))
  assert.ok(summaries()[8].includes('境界8'))

  world.value.encounterJournal = pages.slice(0, -1)
  await nextTick()
  assert.ok(rows().some(text => text.includes('旧灵宠') && text.includes('旧见闻0scent')))
  filter()
  await nextTick()
  assert.equal(summaries().length, 1)
  assert.ok(summaries()[0].includes('地图8'))
  assert.equal(rows().length, 1)
  assert.match(rows()[0], /气味8.*携宠.*未收录/)
  assert.deepEqual(visits, [])
  document.querySelector('details details button').click()
  assert.deepEqual(visits, [8])
  assert.equal(world.value.region, 0)
  assert.equal(world.value.encounterJournal.length, 17)
  world.value.encounterJournal = pages
  await nextTick()
  assert.equal(summaries().length, 0)
  assert.match(document.body.textContent, /没有未收录/)
  filter()
  await nextTick()

  const { region: legacyRegion, ...grovePage } = pages[1]
  world.value = { region: legacyRegion, companion: null, groveJournal: [grovePage] }
  await nextTick()
  assert.equal(summaries().length, 1)
  assert.ok(rows().some(text => text.includes('旧见闻0scent')))
  assert.ok(!document.body.textContent.includes('地图8'))

  // 同一次滚动升级可能先读到旧目录，再读到含九图收藏的本人状态。
  catalog.value.world.regions = regions.map(({ id, name }) => ({ id, name }))
  world.value.encounterJournal = [pages[1], pages[17]]
  await nextTick()
  assert.equal(summaries().length, 2)
  assert.ok(rows().some(text => text.includes('旧见闻8scent')))
  assert.ok(!rows().some(text => text.includes('足迹8')))
} finally {
  app.unmount()
}
console.log('PASS 洞府手记九图缺页、预览地图和新旧目录兼容')

const CultivationAtlas = await component('CultivationAtlas')
const stationRoutes = ['foot', 'pet', 'cart'].map(id => ({ id, name: id + '路线' }))
const atlasCatalog = {
  world: { regions }, realms: catalog.value.realms,
  journey: { routes: stationRoutes, seeds: regions.map(({ id }) => ({ region: id, dye: '染方' + id, name: '种子' + id })) },
  gear: { items: [] },
}
const atlasPlayer = ref({
  realm: 0, world: { region: 0, encounterJournal: [], groveJournal: [] }, gear: { owned: [] },
  journey: { pages: [{ region: 8, route: 'cart', travelers: { hostName: '首游甲', guestName: '首游乙' } }], seeds: [], plot: null },
})
const navigation = []
const atlasApp = createApp({ render: () => h(CultivationAtlas, {
  catalog: atlasCatalog, player: atlasPlayer.value,
  onShowRegion: (...args) => navigation.push(['map', ...args]), onShowTrip: (...args) => navigation.push(['trip', ...args]),
  onShowGarden: region => navigation.push(['garden', region]),
}) })
atlasApp.mount('#app')
try {
  const selector = document.querySelector('select')
  selector.value = '8'
  selector.dispatchEvent(new window.Event('change'))
  await nextTick()
  assert.deepEqual(navigation, [], '预览未解锁地图只切换图鉴')
  const row = text => [...document.querySelectorAll('li')].find(li => li.textContent.includes(text))
  assert.match(row('cart路线').textContent, /已收录.*首游甲与首游乙/)
  row('气味8').querySelector('button').click()
  row('cart路线').querySelector('button').click()
  row('pet路线').querySelector('button').click()
  row('染方8').querySelector('button').click()
  assert.deepEqual(navigation, [['map', 8, 'scent'], ['trip', 8, 'cart', true], ['trip', 8, 'pet', false], ['map', 8]])
  atlasPlayer.value.journey.seeds.push(8)
  await nextTick()
  row('染方8').querySelector('button').click()
  assert.deepEqual(navigation.at(-1), ['garden', 8])
  atlasPlayer.value.world = { region: 0, groveJournal: [] }
  await nextTick()
  assert.equal(row('气味8'), undefined, '旧快照缺少九境奇遇时不伪造未知的收集情况')
} finally {
  atlasApp.unmount()
}

const JourneyPanel = (await import(await moduleFrom('src/components/cultivation/JourneyPanel.vue', {
  '@/utils/time': await moduleFrom('src/utils/time.ts'),
}))).default
const stationTarget = ref({ initialRegion: 8, initialRoute: 'cart', initialSection: 'journal' })
const commands = []
const stationApp = createApp({ render: () => h(JourneyPanel, {
  ...stationTarget.value, catalog: atlasCatalog, player: atlasPlayer.value, locked: false,
  onCommand: command => commands.push(command), onShowRegion: region => navigation.push(['map', region]),
}) })
stationApp.component('RouterLink', { render: () => null })
Object.assign(atlasPlayer.value.world, { fusion: { pet: true, garage: true } })
Object.assign(atlasPlayer.value.journey, { incoming: [], partners: [], outgoing: null })
stationApp.mount('#app')
try {
  const selectedSection = () => document.querySelector('[aria-label="驿站玩法"] [aria-pressed=true]').textContent
  assert.equal(selectedSection(), '同行手记')
  assert.equal(document.querySelector('.station-journal select').value, 'cart')
  const button = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name)
  button('重游这条路线').click()
  await nextTick()
  assert.equal(selectedSection(), '出游')
  assert.equal(document.querySelector('input[name=route]:checked').value, 'cart')
  stationTarget.value = { initialRegion: 7, initialRoute: 'pet' }
  await nextTick()
  assert.equal(document.querySelector('select[name=region]').value, '7')
  assert.equal(document.querySelector('input[name=route]:checked').value, 'pet')
  atlasPlayer.value.realm = 8
  atlasPlayer.value.journey.plot = { region: 3, readyAt: 1234 }
  stationTarget.value = { garden: true, initialRegion: 7 }
  await nextTick()
  assert.equal(document.querySelector('#cultivation-garden select').value, '7', '直达的种子优先于盆中和背包里的其他种子')
  button('查看地图7采种地').click()
  assert.deepEqual(navigation.at(-1), ['map', 7])
  assert.deepEqual(commands, [], '直达或切换路线和种子不自动结算出行、装裱或种植')
} finally {
  stationApp.unmount()
}

const StationReturn = await component('StationReturn')
const { createMemoryHistory, createRouter } = await import('vue-router')
const router = createRouter({ history: createMemoryHistory(), routes: [
  { path: '/parking', component: {} }, { path: '/cultivation', component: {} },
] })
const returnApp = createApp({ render: () => h(StationReturn, { route: 'cart' }, () => '返回驿站') })
await router.push('/parking?region=8&route=pet')
returnApp.use(router)
returnApp.mount('#app')
try {
  const params = () => new URL(document.querySelector('a').getAttribute('href'), 'http://localhost').searchParams
  assert.equal(params().get('region'), '8')
  assert.equal(params().get('route'), 'pet')
  await router.replace('/parking?region=9&route=unknown&peer=private')
  await nextTick()
  assert.equal(params().get('route'), 'cart')
  assert.equal(params().has('region'), false)
  assert.equal(params().has('peer'), false)
} finally {
  returnApp.unmount()
  window.close()
}
console.log('PASS 地图见闻定位奇遇、驿站与灵圃，旧游戏返回保留有效目的地')
