import { cultivationImage } from '../src/utils/cultivationImages.ts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import ts from 'typescript'
import { moduleFrom } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<dialog open><main id="app"></main><div id="station-hints"></div></dialog>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'history', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'MutationObserver', 'AbortController', 'innerWidth', 'innerHeight']) globalThis[key] = window[key]
const { createApp, h, nextTick, reactive, ref } = await import('vue')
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
const books = []
const app = createApp({ render: () => h(GroveCompanion, {
  catalog: catalog.value, realm: 0, world: world.value, onVisit: (...target) => visits.push(target),
  onReadEncounter: (...target) => books.push(target),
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
  const firstPetCard = document.querySelector('[aria-label="翻开画页 · 初访0scent"]')
  assert.ok(firstPetCard.textContent.includes('旧灵宠'))
  firstPetCard.querySelector('img').click()
  assert.deepEqual(books[0].slice(0,2), [0, 'scent'])
  assert.equal(books[0][2], firstPetCard, '从缩略图点击也返回所属按钮')
  filter()
  await nextTick()
  assert.equal(summaries().length, 1)
  assert.ok(summaries()[0].includes('地图8'))
  assert.equal(rows().length, 1)
  assert.match(rows()[0], /气味8.*携宠.*未收录/)
  assert.deepEqual(visits, [])
  document.querySelector('details details button').click()
  assert.deepEqual(visits, [[8, 'scent']])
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
  assert.ok(document.querySelector('[aria-label="翻开画页 · 初访0scent"]'))
  assert.ok(!document.body.textContent.includes('地图8'))

  // 同一次滚动升级可能先读到旧目录，再读到含九图收藏的本人状态。
  catalog.value.world.regions = regions.map(({ id, name }) => ({ id, name }))
  world.value.encounterJournal = [pages[1], pages[17]]
  await nextTick()
  assert.equal(summaries().length, 2)
  assert.ok(document.querySelector('[aria-label="翻开画页 · 初访8scent"]'))
  assert.ok(!rows().some(text => text.includes('足迹8')))
} finally {
  app.unmount()
}
console.log('PASS 洞府手记九图缺页、预览地图和新旧目录兼容')

const time = await moduleFrom('src/utils/time.ts')
const feature = 'src/components/cultivation/'
const pageDisplay = await moduleFrom(feature + 'journeyPageDisplay.ts', {
  '@/components/pets/species': await moduleFrom('src/components/pets/species.ts'), '@/utils/time': time,
})
const CultivationAtlas = (await import(await moduleFrom(feature + 'CultivationAtlas.vue', {
  './StationRouteIcon.vue': await moduleFrom(feature + 'StationRouteIcon.vue'),
  './journeyPageDisplay': pageDisplay, '@/utils/time': time,
  '@/components/pets/species': await moduleFrom('src/components/pets/species.ts'),
}))).default
const Hint = (await import(await moduleFrom(feature + 'CultivationItemHint.vue'))).default
const stationRoutes = ['foot', 'pet', 'cart'].map(id => ({ id, name: id + '路线', description: '路线说明-' + id }))
const atlasCatalog = reactive({
  world: { regions }, realms: catalog.value.realms,
  journey: { routes: stationRoutes, seeds: regions.map(({ id }) => ({ region: id, dye: '染方' + id, name: '种子' + id })) },
  gear: { items: [] },
})
const fusion = { pet: false, garage: false }
const atlasPlayer = ref({
  realm: 0, world: { region: 0, fusion, encounterJournal: [], groveJournal: [] }, gear: { owned: [] },
  journey: { pages: [{ region: 8, route: 'cart', story: '云海归途', pet: '', mount: '', travelers: { hostName: '首游甲', guestName: '首游乙' } }], seeds: [], plot: null },
})
const navigation = []
const currentMapOnly = ref(false)
const atlasApp = createApp({ render: () => h(CultivationAtlas, {
  catalog: atlasCatalog, player: atlasPlayer.value, current: currentMapOnly.value,
  onShowRegion: (...args) => navigation.push(['map', ...args]), onShowTrip: (...args) => navigation.push(['trip', ...args]),
  onShowGarden: region => navigation.push(['garden', region]),
}) })
atlasApp.mount('#app')
const atlasHint = createApp(() => h(Hint, { host: document.querySelector('#app') }))
atlasHint.mount('#station-hints')
async function readHint(trigger, keyboard) {
  const item = trigger.closest('[data-item-name]')
  // jsdom 无排版，为实际挂载的收藏或路线图标提供可见几何信息。
  item.getClientRects = () => item.isConnected ? [item.getBoundingClientRect()] : []
  if (keyboard) {
    const focusTarget = trigger.disabled ? item : trigger
    focusTarget.focus()
    assert.equal(document.activeElement, focusTarget)
  } else {
    trigger.dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
    await new Promise(resolve => setTimeout(resolve, 220))
  }
  await nextTick()
  const tip = document.querySelector('[role=tooltip]')
  assert.notEqual(tip.style.display, 'none')
  return tip.textContent
}
try {
  const selector = document.querySelector('select')
  selector.value = '8'
  selector.dispatchEvent(new window.Event('change'))
  await nextTick()
  assert.deepEqual(navigation, [], '预览未解锁地图只切换图鉴')
  const tile = key => document.querySelector(`button[data-collection-key="${key}"]`)
  assert.equal(tile('cart').dataset.collected, 'true')
  const firstJourney = await readHint(tile('cart'), false)
  assert.match(firstJourney, /首游甲.*首游乙/)
  assert.match(firstJourney, /云海归途/)
  assert.doesNotMatch(tile('cart').textContent, /首游乙|云海归途/)
  assert.equal(tile('scent').dataset.collected, 'false')
  assert.equal(tile('scent').querySelector('img'), null, '未收录时不显示路线的插画')
  assert.match(await readHint(tile('scent'), true), /气味8/)
  assert.deepEqual(navigation, [], '悬停和键盘聚焦只查看详情')
  tile('scent').click()
  tile('cart').click()
  tile('pet').click()
  tile('dye').click()
  assert.deepEqual(navigation, [['map', 8, 'scent'], ['trip', 8, 'cart', true], ['trip', 8, 'pet', false], ['map', 8]])
  atlasPlayer.value.journey.seeds.push(8)
  await nextTick()
  tile('dye').click()
  assert.deepEqual(navigation.at(-1), ['garden', 8])
  atlasPlayer.value.world = { region: 0, fusion, groveJournal: [] }
  await nextTick()
  assert.equal(tile('scent'), null, '旧快照缺少九境奇遇时不伪造未知的收集情况')
  assert.match(document.querySelector('.region-atlas').textContent, /未知/)
  currentMapOnly.value = true
  atlasPlayer.value.world = { region: 3, fusion, encounterJournal: [pages.find(p => p.path === 'scent' && p.region === 3)] }
  await nextTick()
  assert.equal(document.getElementById('cultivation-collection-region'), null)
  assert.equal(tile('scent').dataset.collected, 'true')
  assert.match(await readHint(tile('scent'), true), /旧见闻3scent/)
  assert.match(tile('scent').getAttribute('aria-description'), /旧灵宠/)
  atlasPlayer.value.world.region = 4
  atlasPlayer.value.expedition = { suppliesOnlyWhenRewarded: false }
  await nextTick()
  assert.equal(tile('scent').dataset.collected, 'false', '当前地图随世界位置刷新，不能继续显示上张地图的收录状态')
  assert.match(tile('scent').getAttribute('aria-description'), /当天奇遇奖励领满也能补页/, '补页条件与个人补给开关的取值无关')
  tile('footprints').click()
  assert.deepEqual(navigation.at(-1), ['map', 4, 'footprints'])
  atlasPlayer.value.world.encounterJournal = pages.filter(page => page.region === 4)
  atlasPlayer.value.journey.pages.push(...stationRoutes.map(route => ({ region: 4, route: route.id, story: '沿途', pet: '', mount: '' })))
  atlasPlayer.value.gear.owned.push({ id: '染方4' })
  await nextTick()
  assert.match(document.querySelector('.atlas-count').textContent, /已集齐/)
  atlasCatalog.journey.routes = stationRoutes.filter(r => r.id !== 'cart')
  await nextTick()
  assert.doesNotMatch(document.querySelector('.atlas-count').textContent, /已集齐/, '路线目录不全不能将下发的部分收藏当作全部收齐')
  const lastVisitCount = navigation.length
  atlasCatalog.journey.routes.push({ id: 'future', name: '新路线', description: '' })
  await nextTick()
  assert.equal(tile('future').getAttribute('aria-disabled'), 'true')
  tile('future').click()
  assert.equal(navigation.length, lastVisitCount, '未知路线不应落到驿站默认步行')
  atlasCatalog.journey.routes = stationRoutes

  const folio = () => document.querySelector('.encounter-folio')
  const art = () => document.querySelector('.folio-art')
  const openFolio = async path => {
    const id = atlasPlayer.value.world.region
    const artName = 'encounter-' + id + '-' + path
    assert.equal(tile(path).querySelector('img')?.getAttribute('src'), cultivationImage(artName + '-thumb.webp'))
    assert.equal(art(), null, '浏览收藏时按需加载大图')
    tile(path).click()
    await nextTick()
    assert.equal(art()?.getAttribute('src'), cultivationImage(artName + '.webp'), '收录的奇遇打开本图本路线的大图')
    return folio().textContent
  }
  const closeFolio = async () => {
    const back = [...document.querySelectorAll('.region-atlas button')].find(el => el.textContent.trim() === '返回收藏')
    assert.ok(back)
    back.click()
    await nextTick()
  }
  const currentPet = { id: '2', species: 'hexiaotun', name: '今天带的灵宠' }
  atlasPlayer.value.world = { region: 0, fusion, companion: currentPet, encounterJournal: pages }
  const descriptions = new Set()
  for (const region of regions) {
    atlasPlayer.value.world.region = region.id
    await nextTick()
    assert.equal(folio(), null, '换图回到收藏，即使两张地图都收录了携宠路线')
    for (const page of pages.filter(p => p.region === region.id)) {
      const text = await openFolio(page.path)
      assert.ok(text.includes(page.title) && text.includes(page.story))
      assert.ok(art().alt.trim())
      descriptions.add(art().alt)
      assert.doesNotMatch(text, /今天带的灵宠|荷小豚/)
      if (page.path === 'footprints') {
        assert.match(text, /独行/)
        assert.doesNotMatch(text, /旧灵宠/)
        await closeFolio()
      } else {
        assert.match(text, /旧灵宠/)
        assert.match(text, /摸摸獭/)
      }
    }
  }
  assert.equal(descriptions.size, 18, '每张画都有各自的替代文本')
  const { region: firstRegion, ...oldPage } = pages[1]
  atlasPlayer.value.world = { region: firstRegion, fusion, companion: currentPet, groveJournal: [{ ...oldPage, companion: null }] }
  await nextTick()
  const legacy = await openFolio('scent')
  assert.match(legacy, /未记录/)
  assert.doesNotMatch(legacy, /今天带的灵宠|旧灵宠|独行/)
  await closeFolio()
  assert.equal(navigation.length, lastVisitCount, '查看画页不触发重新历练')

  const futureRegion = { id: 9, name: '新地图', encounter: { footprints: '新足迹', scent: '新气味' } }
  atlasCatalog.world.regions.push(futureRegion)
  atlasPlayer.value.world = { region: 9, fusion, encounterJournal: [{ ...oldPage, region: 9 }] }
  await nextTick()
  assert.equal(tile('scent').querySelector('img'), null, '未绘制的未来地图不借用现有图画')
  tile('scent').click()
  assert.deepEqual(navigation.at(-1), ['map', 9, 'scent'])
  atlasCatalog.world.regions.pop()
} finally {
  atlasHint.unmount()
  atlasApp.unmount()
}

const JourneyPanel = (await import(await moduleFrom('src/components/cultivation/JourneyPanel.vue', {
  '@/utils/time': time,
  './journeyPageDisplay': pageDisplay,
  './JourneyInvitations.vue': await moduleFrom('src/components/cultivation/JourneyInvitations.vue', { '@/utils/time': time }),
}))).default
const stationTarget = ref({ initialRegion: 8, initialRoute: 'cart', initialSection: 'journal' })
const commands = []
const stationApp = createApp({ render: () => h(JourneyPanel, {
  ...stationTarget.value, catalog: atlasCatalog, player: atlasPlayer.value, locked: false,
  onCommand: command => commands.push(command), onShowRegion: region => navigation.push(['map', region]),
}) })
stationApp.component('RouterLink', { render: () => null })
Object.assign(atlasPlayer.value.world, { fusion: { pet: true, garage: true }, companion: pet })
Object.assign(atlasPlayer.value.journey, { incoming: [], partners: [{ id: 'guest', name: '海棠' }], outgoing: null })
stationApp.mount('#app')
const hintApp = createApp(() => h(Hint, { host: document.querySelector('#app') }))
hintApp.mount('#station-hints')
try {
  const selectedSection = () => document.querySelector('[aria-label="驿站玩法"] [aria-pressed=true]').textContent
  assert.equal(selectedSection(), '同行手记')
  const pageSelect = [...document.querySelectorAll('.station-journal label')].find(label => label.textContent.includes('旅行画页')).querySelector('select')
  assert.equal(pageSelect.value, 'cart')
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

  stationTarget.value = { initialRegion: 8, initialRoute: 'foot' }
  await nextTick()
  const plan = document.querySelector('form[aria-label="选择驿站路线"]')
  const route = id => plan.querySelector('input[name=route][value="' + id + '"]')
  const preview = () => plan.querySelector('.destination-scene img')
  const submit = () => plan.querySelector('button[type=submit]').click()
  const peer = plan.querySelector('select[name=peer]')
  assert.ok(peer, '发起同行邀请可以直接在出游表单选择搭子')
  const routeDetail = (id, keyboard) => readHint(route(id), keyboard)
  const cartDetail = await routeDetail('cart', false)
  assert.match(cartDetail, /路线说明-cart/)
  assert.match(cartDetail, /已收录|重游/)
  assert.match(cartDetail, /画页/)
  assert.equal(document.querySelector('[role=tooltip] img'), null, '悬停只补充路线条件，画面留在所选路线')
  assert.equal(preview().getAttribute('src'), cultivationImage('page-8-foot.webp'))
  assert.doesNotMatch(plan.textContent, /路线说明-cart/, '详细路线说明只在提示中显示')
  route('cart').click()
  await nextTick()
  assert.equal(route('cart').checked, true)
  assert.equal(preview().getAttribute('src'), cultivationImage('page-8-cart.webp'))
  assert.match(preview().alt, /地图8.*cart路线/)
  atlasPlayer.value.world.fusion.pet = false
  await nextTick()
  assert.match(await routeDetail('pet', true), /路线条件[^\n]*拥有灵宠/)
  route('pet').click()
  await nextTick()
  assert.equal(route('pet').checked, true)
  assert.equal(preview().getAttribute('src'), cultivationImage('page-8-pet.webp'))
  assert.equal(plan.querySelector('button[type=submit]').disabled, true, '可预览未解锁路线但不能据此出发')
  const destination = plan.querySelector('select[name=region]')
  const selectRegion = async value => {
    destination.value = String(value)
    destination.dispatchEvent(new window.Event('change'))
    await nextTick()
  }
  await selectRegion(0)
  assert.equal(preview().getAttribute('src'), cultivationImage('page-0-pet.webp'), '换目的地时保留选择，换为当地画页')
  atlasCatalog.journey.routes.push({ id: 'future', name: '新路线', description: '' })
  await nextTick()
  route('future').click()
  await nextTick()
  assert.equal(preview(), null, '未知路线不用其他路线的画页')
  assert.ok(plan.querySelector('button[type=submit]').disabled)
  atlasCatalog.journey.routes.pop()
  await selectRegion(8)
  route('cart').click()
  await nextTick()
  assert.deepEqual(commands, [], '查看画页与锁定条件、选择路线都不会发邀请或出发')

  peer.value = 'guest'
  peer.dispatchEvent(new window.Event('change'))
  await nextTick()
  atlasPlayer.value = { ...atlasPlayer.value, journey: { ...atlasPlayer.value.journey } }
  await nextTick()
  assert.equal(peer.value, 'guest', '后台刷新保留正在规划的搭子')
  assert.equal(route('cart').checked, true)
  submit()
  assert.deepEqual(commands.pop(), { action: 'trip-invite', region: 8, route: 'cart', peer: 'guest' })
  const partner = atlasPlayer.value.journey.partners.pop()
  await nextTick()
  assert.ok(plan.querySelector('button[type=submit]').disabled, '当前搭子离开名单后，原邀请不能悄悄变成独自出发')
  submit()
  assert.deepEqual(commands, [])
  atlasPlayer.value.journey.partners.push(partner)
  peer.value = ''
  peer.dispatchEvent(new window.Event('change'))
  await nextTick()
  submit()
  assert.deepEqual(commands, [{ action: 'trip-go', region: 8, route: 'cart' }], '独自出游只按明确选择的目的地和路线提交')

  const invitation = { fromName: '云舟', toName: '海棠', region: 0, route: 'pet', ticket: 't1', expiresAt: Date.now() + 10_000 }
  atlasPlayer.value.journey.incoming = [invitation, { ...invitation, fromName: '山客', region: 8, ticket: 't2' }]
  await nextTick()
  const inbox = () => document.querySelector('[aria-label="收到的同行邀请"]')
  assert.equal(inbox().children.length, 1, '首屏优先显示一条待邀，更多邀请按需打开')
  button('接受同行').click()
  assert.deepEqual(commands.at(-1), { action: 'trip-accept', ticket: 't1' }, '接受使用对方来邀的票，不受自己的携宠条件影响')
  await nextTick()
  atlasPlayer.value.realm = 0
  atlasPlayer.value.journey.incoming.shift()
  await nextTick()
  assert.ok(button('接受同行').disabled, '尚未解锁受邀目的地时不能接受')
  button('婉拒邀请').click()
  assert.deepEqual(commands.at(-1), { action: 'trip-cancel', ticket: 't2' }, '仍可在出游页婉拒未解锁目的地的邀请')
} finally {
  hintApp.unmount()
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
console.log('PASS 地图见闻定位、驿站按目的地和路线预览画页、同行资格和仅显式出发')
