import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { equipmentPanelModule, installWorkspaceDialog, moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'
import { itemHintAttributes, readItemHintSections } from '../src/components/cultivation/itemHint.ts'

const { window } = new JSDOM('<main id="app"></main>')
installWorkspaceDialog(window)
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick, shallowRef } = await import('vue')
const { createPinia } = await import('pinia')
const attrs = { slot: 'weapon', source: 'craft', minRealm: 0, requires: '', technique: '', price: 0, revision: 0 }
const sword = { ...attrs, id: 'bamboo-sword', name: '青竹飞剑', description: '同阶手动出招增伤 10%。',
  powerEffect: '同境出招增伤 {power}%。装备比地图每低一境减 2 个百分点，最低 2%。',
  rolls: [{ grade: 0, chance: 55, min: 8, max: 10 }, { grade: 1, chance: 30, min: 10, max: 12 },
    { grade: 2, chance: 13, min: 12, max: 14 }, { grade: 3, chance: 2, min: 14, max: 15 }],
  affixes: [{ id: 'strike', name: '连击', description: '第三次出招加伤', chance: 35 },
    { id: 'guard', name: '护身', description: '第三次反击减伤', chance: 65 }] }
const robe = { ...attrs, slot: 'robe', id: 'linen-robe', name: '素纹法衣', description: '同阶减少反击伤害。' }
const tide = { ...attrs, id: 'tide-sword', name: '潮生剑', technique: 'tide-sword', source: 'points',
  price: 512, revision: 1, description: '普通属性同青竹飞剑。激活后第三次有效出招追加剑气伤害。' }
const fisher = { ...attrs, slot: 'outfit', id: 'fisher', name: '烟波钓客', source: 'points', price: 896, revision: 1, description: '斗笠和蓑衣' }
const catalog = { gear: { items: [sword, robe, tide, fisher], herb: 12, beast: 8, feeUnits: 4 }, journey: { seeds: [] },
  grades: ['下品', '中品', '上品', '极品'], catalysts: ['普通药引', '精制药引', '珍稀药引', '极品药引'],
  petSpecialties: [{ species: 'fish', speciesName: '派小鱼' }],
  realms: [{ id: 0, name: '炼气', herbName: '青竹', beastName: '狼牙', stoneRate: 100 },
    { id: 1, name: '筑基', herbName: '卧云芝', beastName: '云纹灵骨', stoneRate: 200 }], world: { regions: [] } }
const player = { realm: 1, stones: 800, inventory: [], world: { companion: null }, materials: [{ realm: 0, herb: 10, beast: 7, legacyMain: 2 }],
  gear: { owned: [{ id: robe.id, realm: 0 }], equipped: { weapon: '', robe: robe.id, relic: '', outfit: '', dye: '' },
    points: 900, active: '', paperDoll: null, face: { shape: 'heart', skin: 'rose', hair: 'braid', eyes: 'peach', irisColor: '#57a9ac' } } }
const writes = [], sparReads = []
let receipt, sparReply, nextReadError, keyNumber = 0
globalThis.equipmentFixture = {
  player() {
    if (nextReadError) {
      const error = nextReadError
      nextReadError = undefined
      throw error
    }
    return structuredClone(player)
  },
  catalog: () => structuredClone(catalog), key: () => 'test-' + ++keyNumber,
  write(input, key) { writes.push({ input, key }); receipt = Promise.withResolvers(); return receipt.promise },
  spar(...args) {
    sparReads.push(args)
    assert.ok(sparReply, '预览不应自行发起试打')
    return sparReply.promise
  },
}
const api = moduleUrl(`
  export class ApiError extends Error {}
  export const getAuthContextVersion = () => 1
  export const useAuthStore = () => ({ account: { oId: 'owner' }, accessToken: 'test', isLoggedIn: true })
  export const { key: profileOperationKey, catalog: readCultivationCatalog, player: readCultivation,
    write: writeCultivationReceipt } = globalThis.equipmentFixture
  export const readCultivationPaymentReceipt = () => { throw Error('Unexpected paid receipt lookup') }
  export const { spar: readCultivationSpar, spar: readCultivationPetSpar, spar: readCultivationMyPetSpar, spar: readCultivationPathSpar } = globalThis.equipmentFixture
`)
const { useCultivationStore } = await import(await moduleFrom('src/stores/cultivation.ts', {
  '@/api/http': api, '@/api/v3-profile': api, '@/api/v3-cultivation': api, './auth': api,
}))
const { ApiError } = await import(api)
const mirrorAvatar = moduleUrl(`
  import { h } from '${import.meta.resolve('vue')}'
  export default { props: ['look', 'variant'], setup: p => () => h('span', {
    'data-mirror-style': p.variant, 'data-hair': p.look.face.hair, 'data-iris': p.look.face.irisColor,
    'data-hat': String(p.look.hat), 'data-basket': String(p.look.basket),
  }) }
`)
const panel = (await import(await equipmentPanelModule(api, mirrorAvatar))).default
const pinia = createPinia(), game = useCultivationStore(pinia)
await game.load()
const destination = shallowRef({ area: 'forge' })
const equipmentPanel = shallowRef(null)
const pieceGatherings = []
const visit = (area, initialItem, initialMark) => { destination.value = { area, initialItem, initialMark } }
const app = createApp({ render: () => game.catalog && game.state ? h(panel, { ...destination.value, ref: equipmentPanel, key: destination.value.area,
  catalog: game.catalog, player: game.state, variant: 'female', locked: game.busy || !!game.pending || game.loading,
  forgedItem: game.forgedItem, onCommand: game.submit, onNavigate: visit, onGatherPiece: target => pieceGatherings.push(target) }) : null })
app.use(pinia)
app.component('RouterLink', { render: () => null })
app.mount('#app')
const button = name => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === name)
const click = async el => { assert.ok(el); el.click(); await nextTick() }
const tile = name => document.querySelector('.item-rack [data-item-name="' + name + '"]')
const preview = () => document.querySelector('.gear-mirror')?.dataset.preview
const slots = () => document.querySelector('.equipped-slots').textContent
function hintSections(anchor) {
  const trigger = anchor.hasAttribute('data-item-sections') ? anchor : anchor.querySelector('[data-item-sections]')
  const sections = readItemHintSections(trigger?.dataset.itemSections)
  assert.ok(sections?.length, '物品使用丹药的分组提示')
  assert.equal(trigger.getAttribute('aria-description'), itemHintAttributes(sections)['aria-description'],
    '键盘可读的描述与悬浮分区一致')
  return sections
}
function hintGroup(sections, title) {
  const group = sections.find(section => section.title === title)
  assert.ok(group, '提示含「' + title + '」')
  return group.rows
}
const rowText = row => [row.label, row.text].filter(Boolean).join(' ')
function checkBlueprintHint(anchor) {
  const groups = hintSections(anchor)
  const primary = hintGroup(groups, '主属性').map(rowText).join(' ')
  assert.match(primary, /8%?\s*[～~–—至-]\s*15%/, '扫过图纸可见整张图纸的主属性区间')
  assert.doesNotMatch(primary, /每低一境/, '跨境衰减留给选中后的完整说明')
  const possible = hintGroup(groups, '可能词条').map(rowText).join(' ')
  assert.match(possible, /上品.*极品/)
  for (const affix of sword.affixes) {
    assert.ok(possible.includes(affix.name), '保留候选词条 ' + affix.name)
    assert.ok(!possible.includes(affix.description) && !possible.includes(affix.chance + '%'), '候选效果和概率放在图纸详情')
  }
  assert.ok(!groups.some(group => /出炉品质|用料|本件词条/.test(group.title)))
}

async function checkForgeDetails() {
  const details = document.querySelector('.bench-actions .roll-preview')
  assert.match(document.querySelector('.selection-effect').textContent, /每低一境减 2 个百分点/)
  assert.equal(details.open, false)
  await click(details.querySelector('summary'))
  assert.ok(details.open, '选中的图纸能展开详细概率')
  const grades = [...details.querySelectorAll('.roll-grade')]
  assert.deepEqual(grades.map(el => [Number(el.dataset.grade), el.textContent.trim()]), catalog.grades.map((name, i) => [i, name]))
  assert.deepEqual([...details.querySelectorAll('.roll-chance')].map(el => el.textContent.trim()), sword.rolls.map(r => r.chance + '%'))
  const ranges = [...details.querySelectorAll('.roll-range')]
  assert.equal(ranges.length, sword.rolls.length)
  for (const [i, roll] of sword.rolls.entries()) {
    assert.match(ranges[i].textContent, new RegExp(roll.min + '%?\\s*[～~–—至-]\\s*' + roll.max + '%'))
  }
  const entries = [...details.querySelectorAll('.roll-affixes li')]
  for (const affix of sword.affixes) {
    const entry = entries.find(el => el.textContent.includes(affix.name))
    assert.ok(entry?.textContent.includes(affix.description) && entry.textContent.includes(affix.chance + '%'), affix.name + '对应本条效果与目录概率')
  }
  await click(details.querySelector('summary'))
}
function checkPieceHint(anchor, piece) {
  const groups = hintSections(anchor)
  const main = hintGroup(groups, '主属性')
  assert.ok(main.some(row => row.text.includes(piece.power + '%')), '当前成品的实值')
  assert.ok(main.some(row => row.grade === piece.grade && row.label === catalog.grades[piece.grade]), '成品的实际品质色标')
  const affix = sword.affixes.find(row => row.id === piece.affix)
  const details = hintGroup(groups, '本件词条').map(rowText).join(' ')
  assert.ok(details.includes(affix.name) && details.includes(affix.description))
  assert.ok(!sword.affixes.some(other => other.id !== affix.id && details.includes(other.name)), '同名成品词条独立')
  assert.ok(!groups.some(group => /可能词条|出炉品质|用料/.test(group.title)))
  if (!piece.mark) assert.ok(!groups.some(group => group.title === '器纹'))
}
const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }
const save = async (result = {}) => { receipt.resolve({ message: '已确认', ...result }); await settle(); assert.equal(game.pending, null) }
async function pressTwice(name, input) {
  const count = writes.length, el = button(name)
  assert.ok(el && !el.disabled, name)
  el.click()
  el.click()
  await nextTick()
  assert.equal(writes.length, count + 1, '同一轮点击只产生一个请求')
  assert.deepEqual(writes.at(-1).input, input)
  assert.ok(writes.at(-1).key)
}

async function sameKeyConflict(original) {
  const retry = game.retry()
  assert.deepEqual(writes.at(-1), original, '核对时沿用原操作和原键')
  receipt.reject(Object.assign(new ApiError('功法状态已变化'), { status: 409, code: 'cultivation_unavailable' }))
  await retry
  await settle()
}

async function permanentPaths() {
  const qiSword = { ...sword, id: 'verdant-blade', name: '青篁法剑', discipline: 'qi', minRealm: 1 }
  const fist = { ...sword, id: 'bamboo-gauntlet', name: '竹牙拳套', discipline: 'body', minRealm: 1 }
  const banner = { ...sword, id: 'ember-banner', name: '烬魂幡', discipline: 'qi', oath: 'demon', slot: 'relic', minRealm: 4 }
  catalog.gear.items.push(qiSword, fist, banner)
  catalog.path = { disciplineRealm: 1, oathRealm: 4, levels: [
    { level: 1, realm: 1, percent: 12, herb: 0, beast: 0, stones: 0 },
    { level: 2, realm: 2, percent: 14, herb: 12, beast: 8, stones: 1600 },
    { level: 3, realm: 4, percent: 16, herb: 12, beast: 8, stones: 4800 },
  ] }
  catalog.realms.push({ id: 2, name: '结丹', herbName: '丹霞花', beastName: '赤焰翎', stoneRate: 400 },
    { id: 4, name: '化神', herbName: '逐日葵', beastName: '流光兽血', stoneRate: 1200 })
  player.path = { discipline: '', oath: '', level: 0 }
  player.realm = 0
  await game.load({ refreshCatalog: true })
  visit('gear'); await nextTick()
  assert.ok(document.querySelector('.gear-mirror [data-mirror-style=female][data-hair=braid][data-iris="#57a9ac"][data-hat=false]'), '本人装备镜从固定衣装与本人存档还原脸型和款式')
  const initialWrites = writes.length
  await click(button('定主修'))
  assert.equal(destination.value.area, 'path')
  assert.match(document.querySelector('.path-book').textContent, /达到筑基/)
  assert.equal(button('定主修 · 体修'), undefined, '炼气期只能体验')
  player.realm = 1; await game.load(); await nextTick()
  await click(button('定主修 · 体修'))
  const confirm = () => document.querySelector('[aria-label="永久选择确认"]')
  assert.match(confirm().textContent, /竹牙拳套.*无法修炼气修/)
  assert.equal(document.activeElement, button('再想想'), '第一次弹出永久确认时焦点在取消')
  await click(button('再想想'))
  assert.equal(confirm(), null)
  assert.equal(document.activeElement, button('定主修 · 体修'))
  await click(button('定主修 · 体修'))
  await click(button('气修'))
  assert.equal(confirm(), null, '选择另一路后原确认失效')
  checkBlueprintHint(document.querySelector('.path-recipes [data-item-name="青篁法剑"]'))
  await click(button('定主修 · 气修'))
  assert.match(confirm().textContent, /青篁法剑.*无法修炼体修/)
  assert.equal(writes.length, initialWrites, '选择、预览、取消均未提交永久决定')
  await pressTwice('永久确认气修', { action: 'path-discipline', discipline: 'qi' })
  const decision = writes.at(-1)
  receipt.reject(new Error('已提交但回执中断')); await settle()
  player.path = { discipline: 'qi', oath: '', level: 1 }
  nextReadError = new Error('本人状态暂不可读')
  await sameKeyConflict(decision)
  assert.equal(game.pending?.key, decision.key, '核对读失败，永久选择仍保留原键')
  await sameKeyConflict(decision)
  assert.equal(game.pending, null)
  assert.equal(button('体修').disabled, true)
  assert.equal(button('魔道'), undefined, '筑基尚不能立仙魔道')
  assert.equal(button('境界尚未达到').disabled, true)

  player.realm = 4; player.stones = 1599
  player.materials.push({ realm: 2, herb: 12, beast: 8, legacyMain: 0 })
  await game.load(); await nextTick()
  assert.equal(button('材料或灵石不足').disabled, true)
  assert.match(document.querySelector('.path-refine [aria-label="精修用料"]').textContent, /丹霞花.*12.*赤焰翎.*8.*1\.6K/,
    '老玩家补练结丹功法使用解锁境阶的材料和炉费')
  assert.match(document.querySelector('.path-refine [data-item-name="灵石"]').getAttribute('aria-description'), /需要 · 1,600.*持有 · 1,599/s)
  player.stones = 1600; await game.load(); await nextTick()
  await pressTwice('消耗材料精修', { action: 'path-refine', level: 2 })
  const refine = writes.at(-1)
  receipt.reject(new Error('精修回执中断')); await settle()
  player.path.level = 2; player.stones = 0
  await sameKeyConflict(refine)
  assert.equal(game.pending, null, '已达到申请的功法等级，不再消耗材料')
  assert.match(document.querySelector('.path-book header').textContent, /功法第 2 重/)
  await click(button('魔道'))
  await click(button('立仙魔道 · 魔道'))
  assert.match(confirm().textContent, /烬魂幡.*无法修炼仙道/)
  await click(button('再想想'))
  assert.equal(player.path.oath, '')
  await click(button('立仙魔道 · 魔道'))
  await pressTwice('永久确认魔道', { action: 'path-oath', oath: 'demon' })
  player.path.oath = 'demon'
  await save()
  assert.equal(button('仙道').disabled, true)
  assert.equal(button('立仙魔道 · 魔道'), undefined)
  player.path.oath = ''
  await game.load(); await nextTick()
  await click(button('魔道'))
  await click(button('立仙魔道 · 魔道'))
  await pressTwice('永久确认魔道', { action: 'path-oath', oath: 'demon' })
  const competingOath = writes.at(-1)
  receipt.reject(new Error('立道回执中断')); await settle()
  player.path.oath = 'immortal'
  await sameKeyConflict(competingOath)
  assert.equal(game.pending, null, '另一个页面已立道，当前请求可结束核对')
  assert.equal(button('仙道').getAttribute('aria-pressed'), 'true')
  assert.equal(button('魔道').disabled, true, '应展示真正生效的仙道')
  assert.deepEqual(sparReads, [], '永久选择的确认操作不会隐式发起试打')
}

async function independentPieces() {
  const first = player.gear.owned.find(item => item.id === sword.id)
  const second = { id: sword.id, instanceId: 'f-2', grade: 2, power: 12, affix: 'strike', realm: 0 }
  player.gear.owned.push(second)
  player.gear.equippedInstances = { weapon: first.id }
  player.realm = 1; player.stones = 2400
  await game.load({ refreshCatalog: true })
  visit('gear', sword.id); await nextTick()
  const pieces = () => [...document.querySelectorAll('[aria-label="同名成品"] button')]
  const current = () => pieces().find(el => el.getAttribute('aria-pressed') === 'true')
  assert.match(current().textContent, /原有成品.*在穿/)
  assert.equal(tile(sword.name).querySelector('.gear-caption').textContent, '青竹飞剑 · 筑基阶')
  await click(pieces()[1])
  assert.match(current().textContent, /上品.*12%.*连击/)
  assert.equal(tile(sword.name).querySelector('.gear-caption').textContent, '青竹飞剑 · 炼气阶 · 上品')
  assert.match(tile(sword.name).textContent, /已拥有$/, '预览同名的第二把武器按实际选中的成品显示状态')
  checkPieceHint(current(), second)
  const wornSlot = () => document.querySelector('.gear-socket[data-slot=weapon]')
  assert.equal(wornSlot().getAttribute('aria-label'), '主手 · 青竹飞剑 · 筑基阶')
  assert.match(hintGroup(hintSections(wornSlot()), '器纹').map(rowText).join(' '), /破锋.*每三击追加伤害/,
    '预览第二把时，身上穿的旧成品仍显示已刻的纹')
  const oldGroups = hintSections(wornSlot())
  assert.ok(!oldGroups.some(group => group.title === '本件词条'), '旧成品没有独立的空词条区')
  assert.doesNotMatch(oldGroups.flatMap(group => group.rows.map(rowText)).join(' '), /连击|护身/,
    '未记录随机词条的旧成品不会借用图纸上的候选')
  await pressTwice('换上青竹飞剑', { action: 'gear-equip', slot: 'weapon', item: second.instanceId })
  player.gear.equippedInstances.weapon = second.instanceId
  await save()
  assert.match(current().textContent, /12%.*在穿/)
  assert.match(tile(sword.name).textContent, /已装备$/)
  assert.equal(wornSlot().getAttribute('aria-label'), '主手 · 青竹飞剑 · 炼气阶 · 上品')
  checkPieceHint(wornSlot(), second)
  visit('forge', second.instanceId); await nextTick()
  await pressTwice('重铸筑基阶青竹飞剑', { action: 'gear-reforge', item: second.instanceId, realm: 1 })
  second.realm = 1; await save()
  assert.match(current().textContent, /筑基.*12%.*在穿/)
  assert.equal(first.mark, 'edge', '原成品仍有原来的器纹')
  const selectedArt = () => document.querySelector('.blueprint-art')
  checkPieceHint(selectedArt(), second)
  await click(button('打造新器'))
  assert.equal(tile(sword.name).querySelector('.gear-caption').textContent, '青竹飞剑', '图纸不借用已拥有成品的境阶或品质')
  checkBlueprintHint(tile(sword.name))
  checkBlueprintHint(selectedArt())
  await checkForgeDetails()
  await pressTwice('打造筑基阶青竹飞剑', { action: 'gear-forge', item: sword.id, realm: 1 })
  const third = { ...second, instanceId: 'f-3', grade: 3, power: 15, affix: 'guard' }
  const otherTab = { ...second, instanceId: 'f-4', power: 13, affix: 'future-affix' }
  const plain = { ...second, instanceId: 'f-5', grade: 1, power: 11, affix: '' }
  player.gear.owned.push(third, otherTab, plain)
  await save({ instanceId: third.instanceId })
  assert.equal(button('打造新器').getAttribute('aria-selected'), 'true', '出炉后停留在打造，让玩家决定是否查看成品')
  await click(button('查看本炉成品'))
  assert.match(current().textContent, /极品.*15%/, '回读同时多出两件，仅选中本次打造回执对应的一件')
  assert.doesNotMatch(current().textContent, /在穿/, '新成品不会自动挤掉已经穿戴的同名装备')
  assert.match(tile(sword.name).textContent, /已拥有$/, '重铸详情的卡片只用所选实例判定穿戴')
  assert.match(pieces().find(el => el.textContent.includes('在穿')).textContent, /上品.*12%/, '原装备仍单独标为在穿')
  checkPieceHint(current(), third)
  checkPieceHint(selectedArt(), third)
  const unknown = hintGroup(hintSections(pieces()[3]), '本件词条').map(rowText).join(' ')
  assert.match(unknown, /future-affix/, '本人已有词条即使目录暂缺也保留原键')
  assert.doesNotMatch(unknown, /连击|护身/)
  const plainGroups = hintSections(pieces().find(el => el.textContent.includes('中品')))
  assert.ok(!plainGroups.some(g => g.title === '本件词条' || g.title === '可能词条'))
  assert.match(hintGroup(plainGroups, '主属性').map(rowText).join(' '), /无(附加|随机)?词条/)
  checkPieceHint(tile(sword.name), third)
  await click(button('打造新器'))
  await pressTwice('打造筑基阶青竹飞剑', { action: 'gear-forge', item: sword.id, realm: 1 })
  await click(button('重铸升阶'))
  await click(pieces().find(el => el.textContent.includes('极品')))
  player.gear.owned.push({ ...plain, instanceId: 'f-6' })
  await save({ instanceId: 'f-6' })
  assert.match(current().textContent, /极品.*15%/, '等待出炉时选了其他成品，回执不再切走当前成品')
  await click(button('去试剑台试打'))
  const candidate = document.querySelector('select[name=item]')
  assert.equal(candidate.value, third.instanceId)
  checkPieceHint(candidate.closest('label'), third)
  candidate.value = second.instanceId
  candidate.dispatchEvent(new window.Event('change')); await nextTick()
  checkPieceHint(candidate.closest('label'), second)
  assert.deepEqual(sparReads, [], '查看成品提示不触发试打')

  const report = { monsterName: '竹影狼', monsterHp: 100, current: {}, candidate: {} }
  const form = document.querySelector('[aria-label="试剑配置"]')
  const readReport = () => document.querySelector('[aria-label="试剑战报"]')
  sparReply = Promise.withResolvers()
  await click(button('免费试打'))
  form.dispatchEvent(new window.Event('submit', { cancelable: true }))
  assert.equal(sparReads.length, 1, '试打等待读取时不能重复提交')
  player.stones++
  await game.load({ background: true }); await nextTick()
  assert.equal(sparReads[0][3].aborted, false, '巡猎回读不能取消正在读取的试打')
  sparReply.resolve(report); await settle()
  assert.match(readReport().textContent, /竹影狼/)
  player.gear.points++
  await game.load({ background: true }); await nextTick()
  assert.ok(readReport(), '钱包变化不会让看了一半的战报消失')
  second.power++
  await game.load({ background: true }); await nextTick()
  assert.equal(readReport(), null, '候选器物属性变化后，原试打失效')
  sparReply = Promise.withResolvers()
  await click(button('免费试打'))
  player.gear.owned.splice(player.gear.owned.indexOf(second), 1)
  player.gear.equippedInstances.weapon = first.id
  await game.load({ background: true }); await nextTick()
  assert.equal(sparReads[1][3].aborted, true)
  sparReply.resolve(report); await settle()
  assert.equal(readReport(), null, '器物下架后迟到的战报不会出现')
  assert.equal(candidate.value, '')
  assert.equal(button('免费试打').disabled, true)
  form.dispatchEvent(new window.Event('submit', { cancelable: true }))
  assert.equal(sparReads.length, 2, '空选项不能提交已消失的实例')
  candidate.value = third.instanceId
  candidate.dispatchEvent(new window.Event('change')); await nextTick()
  assert.equal(button('免费试打').disabled, false)
}

async function otherSparReports() {
  catalog.world.regions.push({ id: 0, name: '青竹谷', ordinaryName: '竹影狼', eliteName: '碧影狼王' })
  await game.load({ refreshCatalog: true }); await nextTick()
  const opponent = { monsterName: '竹影狼', monsterHp: 100, monsterMaxHp: 100 }
  for (const [tab, submit, selector, report] of [
    ['装备试打', '免费试打', '.spar-results', { ...opponent, current: {}, candidate: {} }],
    ['灵宠试打', '灵宠免费对练', '.pet-report', { ...opponent, reports: [{ species: 'solo' }] }],
    ['路线试修', '免费试修', '.path-trial table', { ...opponent, discipline: 'qi', oath: 'immortal', current: {}, candidate: {} }],
  ]) {
    await click(button(tab))
    player.expedition = { startedAt: 0, path: 'footprints', companion: null }
    player.world.companion = { id: 'fish-1', name: '青溪', species: 'paixiaoyu' }
    await game.load({ background: true }); await nextTick()
    sparReply = Promise.withResolvers()
    await click(button(submit))
    sparReply.resolve(report); await settle()
    assert.ok(document.querySelector(selector))
    player.hp = (player.hp ?? 1000) - 1
    player.gear.equipped.dye = player.gear.equipped.dye ? '' : 'mist-dye'
    await game.load({ background: true }); await nextTick()
    assert.ok(document.querySelector(selector), tab + '使用满血装配，实际扣血或换色不清战报')
    player.expedition.startedAt = 100
    await game.load({ background: true }); await nextTick()
    if (tab === '灵宠试打') {
      assert.ok(document.querySelector(selector), '固定物种对练独立于实际同行的灵宠')
    } else {
      assert.equal(document.querySelector(selector), null, tab + '首次确认独行后，旧的携宠战报失效')
      sparReply = Promise.withResolvers()
      await click(button(submit))
      sparReply.resolve(report); await settle()
    }
    player.world.companion = { id: 'cat-2', name: '竹影', species: 'yubingmiao' }
    await game.load({ background: true }); await nextTick()
    assert.ok(document.querySelector(selector), tab + '独行期间更换家园灵宠，保留独行战报')
    const pane = button(submit).closest('[role=tabpanel]')
    const status = () => pane.textContent.includes('上次战报已过期')
    player.buffs = { wardPercent: 40 }
    await game.load({ background: true }); await nextTick()
    assert.equal(document.querySelector(selector), null)
    assert.ok(status(), tab + '有新的金甲药效后提示重新试打')
    const before = sparReads.length
    sparReply = Promise.withResolvers()
    await click(button(submit))
    const firstRead = sparReads.at(-1)
    player.buffs.wardPercent = 0
    await game.load({ background: true }); await nextTick()
    assert.ok(firstRead.at(tab === '装备试打' ? 3 : -1).aborted)
    sparReply.resolve(report); await settle()
    assert.equal(document.querySelector(selector), null, '旧药效的迟到结果不能重新显示')
    player.buffs.wardPercent = 40
    await game.load({ background: true }); await nextTick()
    const stats = { damageTaken: 324, remainingHp: 676, wardBlocked: 36 }
    const updated = 'reports' in report ? { ...report, reports: [{ ...stats, species: 'solo' }] }
      : { ...report, current: stats, candidate: stats }
    sparReply = Promise.withResolvers()
    await click(button(submit))
    sparReply.resolve(updated); await settle()
    assert.equal(sparReads.length, before + 2, '仅显式试打才读取战报')
    assert.equal(status(), false)
    assert.match(document.querySelector(selector).textContent, /金甲丹抵挡/)
    assert.match(document.querySelector(selector).textContent, /36/)
    assert.match(document.querySelector(selector).textContent, /676/)
    player.buffs.wardPercent = 0
    await game.load({ background: true }); await nextTick()
    const foe = pane.querySelector('select[name=target]') ?? pane.querySelector('form select:last-of-type option[value=wounded]').closest('select')
    const oldFoe = foe.value
    foe.value = tab === '装备试打' ? (oldFoe === 'normal' ? 'elite' : 'normal') : 'wounded'
    foe.dispatchEvent(new window.Event('change'))
    await nextTick()
    assert.equal(status(), false, '主动更换对手后不再提示上一场药效过期')
    foe.value = oldFoe
    foe.dispatchEvent(new window.Event('change'))
    await nextTick()
    sparReply = Promise.withResolvers()
    await click(button(submit))
    sparReply.resolve(report); await settle()
    player.maxHp = (player.maxHp ?? 1000) + 1
    await game.load({ background: true }); await nextTick()
    assert.equal(document.querySelector(selector), null, '气血上限变化使战报失效')
  }
}

async function strictForgeReceipt() {
  const canonical = { id: sword.id, instanceId: sword.id, realm: 0, grade: 2, power: 13, affix: 'strike' }
  const other = { ...canonical, instanceId: 'other-window', grade: 3, power: 15, affix: 'guard' }
  player.gear.owned = player.gear.owned.filter(p => p.id !== sword.id)
  player.gear.equipped.weapon = player.gear.equippedInstances.weapon = ''
  player.realm = 1
  player.stones = 2400
  player.materials = [0, 1].map(realm => ({ realm, herb: 24, beast: 16, legacyMain: 0 }))
  await game.load()
  visit('forge'); await nextTick()
  await click(tile(sword.name))
  const tiers = document.querySelector('.bench-controls select')
  tiers.value = '0'
  tiers.dispatchEvent(new window.Event('change')); await nextTick()
  await pressTwice('打造炼气阶青竹飞剑', { action: 'gear-forge', item: sword.id, realm: 0 })
  player.gear.owned.push(other, canonical)
  player.stones = 2000
  player.materials[0].herb = 12
  nextReadError = new Error('库存读回中断')
  await save({ instanceId: canonical.instanceId })
  assert.equal(game.state, null)
  assert.equal(button('查看本炉成品'), undefined)
  const attempts = writes.length
  await game.load(); await nextTick()
  assert.equal(writes.length, attempts, '读回重试只取详细库存，不能再扣料打造')
  assert.equal(game.state.stones, 2000)
  assert.equal(game.state.materials[0].herb, 12)
  visit('gear', other.instanceId); await nextTick()
  await pressTwice('装备青竹飞剑', { action: 'gear-equip', slot: 'weapon', item: other.instanceId })
  player.gear.equipped.weapon = sword.id
  player.gear.equippedInstances.weapon = other.instanceId
  await save()
  visit('forge'); await nextTick()
  await click(tile(robe.name))
  assert.match(document.querySelector('.last-forge').textContent, /青竹飞剑.*上品/, '重开炼器坊、选其他图纸和穿别件装备后仍能找回上次成品')
  await click(button('查看本炉成品'))
  const detail = document.querySelector('[aria-label="当前器物"]')
  assert.equal(document.activeElement, detail)
  assert.match(detail.querySelector('.chosen-heading').textContent, /青竹飞剑.*炼气阶.*上品/)
  assert.match(detail.querySelector('.selection-effect').textContent, /13%/)
  assert.match(detail.querySelector('.forged-affix').textContent, /连击.*第三次出招加伤/)
  await click(button('镌刻器纹'))
  assert.match(tile(sword.name).textContent, /已拥有$/, '刻纹也按当前成品区分在穿与持有')
  await click(button('重铸升阶'))
  const staleReforge = button('重铸筑基阶青竹飞剑'), staleTry = button('去试剑台试打')
  assert.ok(staleReforge && staleTry)
  player.gear.owned = player.gear.owned.filter(p => p !== canonical)
  await game.load(); await nextTick()
  function noSubstitute() {
    assert.match(document.querySelector('.empty-detail').textContent, /已不在当前库存/)
    assert.equal(document.querySelector('.bench-actions, .gear-tile[aria-pressed=true]'), null)
  }
  noSubstitute()
  await click(staleReforge); await click(staleTry)
  assert.equal(destination.value.area, 'forge')
  assert.equal(writes.length, attempts + 1)
  await click(button('镌刻器纹'))
  noSubstitute()
  visit('gear', sword.id); await nextTick()
  noSubstitute()
  const legacy = { id: sword.id, realm: 0 }
  player.gear.owned.push(legacy)
  await game.load(); await nextTick()
  noSubstitute()
  visit('forge'); await nextTick()
  assert.equal(button('查看本炉成品'), undefined, '没有显式实例号的旧件不能认作回执中的本炉成品')
  assert.match(document.querySelector('.last-forge').textContent, /未找到/)
  visit('gear'); await nextTick()
  await click(tile(sword.name))
  await click([...document.querySelectorAll('.piece-list button')].find(el => el.textContent.includes('原有成品')))
  await pressTwice('换上青竹飞剑', { action: 'gear-equip', slot: 'weapon', item: sword.id })
  player.gear.equippedInstances.weapon = sword.id
  await save()
  assert.ok(button('卸下青竹飞剑'), '手选无实例号的旧件仍能用它自己的 id 穿戴')
  player.gear.owned = player.gear.owned.filter(p => p !== legacy)
  await game.load(); await nextTick()
  noSubstitute()
}

async function gatherForOwnedPieces() {
  const old = { id: sword.id, realm: 0 }
  const second = { id: sword.id, instanceId: 'spare-sword', realm: 0, grade: 2, power: 13, affix: 'guard' }
  player.gear.owned = [old, second]
  player.gear.equipped.weapon = player.gear.equippedInstances.weapon = sword.id
  player.realm = 1; player.stones = 800
  player.materials = [0,1].map(realm => ({ realm, herb: 0, beast: 0, legacyMain: 0, reagents: { grit: 0, marrow: 0 } }))
  catalog.world.regions = [{ id: 0, name: '青竹谷' }, { id: 1, name: '云栖山' }]
  await game.load({ refreshCatalog: true })
  async function openTarget(task, piece, identity, slot, mark, pieceRealm) {
    destination.value = { area: 'forge', initialForgeTask: task, initialItem: piece, initialIdentity: identity,
      initialSlot: slot, initialMark: mark, initialPieceRealm: pieceRealm }
    await nextTick()
  }
  const writesBefore = writes.length
  await openTarget('reforge', second.instanceId, 'instance', '')
  await click(button('去云栖山备料'))
  assert.deepEqual(pieceGatherings.at(-1), { task: 'reforge', item: sword.id, piece: second.instanceId, identity: 'instance', pieceRealm: 0, realm: 1, slot: '' })
  visit('gear'); await nextTick()
  player.materials[1].herb = 12; player.materials[1].beast = 8
  await game.load()
  await openTarget('reforge', second.instanceId, 'instance', '')
  assert.equal(document.getElementById('cultivation-forge-piece').textContent, sword.name)
  assert.equal(button('去云栖山备料'), undefined)
  assert.equal(writes.length, writesBefore)
  await pressTwice('重铸筑基阶青竹飞剑', { action:'gear-reforge', item:second.instanceId, realm:1 })
  second.realm = 1; await save()
  assert.equal(button('去云栖山备料'), undefined, '最高境阶没有下一档可备料')

  await openTarget('engrave', second.instanceId, 'instance', 'weapon', 'edge')
  await click(button('去青竹谷备料'))
  assert.deepEqual(pieceGatherings.at(-1), { task: 'engrave', item: sword.id, piece: second.instanceId, identity:'instance', pieceRealm: 1, realm: 0, slot: 'weapon', mark:'edge' })
  const originalMark = catalog.gear.marks[0]
  const fallbackMark = { ...originalMark, id: 'guard', name: '替代器纹' }
  for (const marks of [[fallbackMark], []]) {
    catalog.gear.marks = marks
    await game.load({ refreshCatalog: true }); await nextTick()
    assert.match(document.querySelector('[data-area=forge]').textContent, /原器纹的配方已不可用/)
    assert.equal(button('去青竹谷备料'), undefined, '缺原配方不能改看同槽的替代器纹')
    assert.equal(button('消耗材料刻纹'), undefined)
    assert.equal(button('镌刻器纹').getAttribute('aria-selected'), 'true')
  }
  catalog.gear.marks = [fallbackMark, originalMark]
  visit('gear'); await nextTick()
  Object.assign(player.materials[0].reagents, { grit: 2, marrow: 1 })
  await game.load({ refreshCatalog: true })
  await openTarget('engrave', second.instanceId, 'instance', 'weapon', 'edge')
  assert.match(document.querySelector('.engraving h4').textContent, /破锋/)
  assert.equal(button('去青竹谷备料'), undefined)
  await pressTwice('消耗材料刻纹', { action:'gear-engrave', item:second.instanceId, mark:'edge' })
  second.mark = 'edge'
  await save()
  assert.equal(button('消耗材料刻纹'), undefined)
  assert.equal(button('去青竹谷备料'), undefined)

  player.materials[1].herb = 0; await game.load()
  await openTarget('reforge', sword.id, 'legacy', 'weapon')
  await click(button('去云栖山备料'))
  assert.equal(pieceGatherings.at(-1).identity, 'legacy')
  assert.equal(pieceGatherings.at(-1).piece, sword.id)
  await openTarget('reforge', sword.id, 'instance', 'weapon')
  assert.equal(document.getElementById('cultivation-forge-piece'), null, '旧档同名同键不能顶替显式实例')
  assert.equal(button('去云栖山备料'), undefined)
  player.gear.owned = [{ ...old, instanceId: sword.id }, second]; await game.load()
  await openTarget('reforge', sword.id, 'legacy', 'weapon')
  assert.equal(document.getElementById('cultivation-forge-piece'), null, '显式首件也不能顶替已消失的旧档成品')
  assert.equal(button('重铸筑基阶青竹飞剑'), undefined)
  assert.equal(writes.length, writesBefore + 2, '只有本人确认的重铸、刻纹各发送一次')

  // 地图离开时还是筑基阶，回到工坊的 GET 才看到另一窗口已经重铸到了结丹。
  catalog.realms.push({ ...catalog.realms[1], id: 2, name:'结丹' }, { ...catalog.realms[1], id: 3, name:'元婴' })
  player.realm = 3; player.stones = 3200
  player.materials.push(...[2,3].map(realm => ({ realm, herb:12, beast:8, legacyMain:0 })))
  await game.load({ refreshCatalog: true })
  await openTarget('reforge', second.instanceId, 'instance', 'weapon', undefined, 1)
  const oldUpgrade = button('重铸结丹阶青竹飞剑')
  assert.ok(oldUpgrade && !oldUpgrade.disabled)
  second.realm = 2
  await game.load({ background:true }); await nextTick()
  await click(oldUpgrade)
  assert.equal(writes.length, writesBefore + 2)
  assert.equal(equipmentPanel.value.getSelection().pieceRealm, 1)
  assert.equal(button('重铸元婴阶青竹飞剑'), undefined)
  assert.match(document.querySelector('.bench-controls [role=status]').textContent, /备料时为筑基阶.*现为结丹阶/)
  await click(button('镌刻器纹'))
  assert.equal(equipmentPanel.value.getSelection().pieceRealm, undefined, '切换工序清除原阶确认，成品仍保留')
  assert.match(document.querySelector('.chosen-heading').textContent, /结丹阶/)
  visit('gear'); await nextTick()
  await openTarget('reforge', second.instanceId, 'instance', 'weapon', undefined, 1)
  await click(button('查看下一阶重铸'))
  assert.equal(writes.length, writesBefore + 2, '查看下一阶只是重算用料')
  assert.equal(equipmentPanel.value.getSelection().pieceRealm, 2)
  await pressTwice('重铸元婴阶青竹飞剑', { action:'gear-reforge', item:second.instanceId, realm:3 })
  second.realm = 3; await save()
  assert.match(document.querySelector('.bench-controls [role=status]').textContent, /现为元婴阶/)
  assert.equal(writes.length, writesBefore + 3)
}

try {
  assert.ok(tile(sword.name))
  checkBlueprintHint(tile(sword.name))
  assert.equal(button('打造新器').getAttribute('aria-selected'), 'true')
  assert.equal(document.querySelector('.engraving, .piece-list'), null)
  button('打造新器').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await nextTick()
  assert.equal(document.activeElement, button('重铸升阶'))
  assert.equal(tile(sword.name), null, '尚未持有的图纸不会出现在重铸列表里')
  assert.ok(tile(robe.name))
  assert.equal(document.querySelector('.roll-preview, .engraving'), null)
  await click(button('打造新器'))
  assert.equal(tile(tide.name), null, '未持有的积分器物不占打造列表')
  assert.equal(document.querySelector('.gear-mirror, .equipped-slots, [aria-label="炼器坊操作"]'), null)
  visit('gear'); await nextTick()
  assert.equal(tile(robe.name).getAttribute('aria-pressed'), 'true', '主手为空的角色进门能看到当前已穿部位')
  await click(document.querySelector('.gear-socket[data-slot=weapon]'))
  assert.equal(tile(robe.name), null)
  assert.ok(button('去炼器坊打造'))
  player.gear.equipped.robe = ''
  await game.load()
  visit('forge'); await nextTick()
  visit('gear'); await nextTick()
  assert.equal(tile(robe.name).getAttribute('aria-pressed'), 'true', '无穿戴时优先展示自己持有的器物')
  player.gear.equipped.robe = robe.id
  await game.load()
  visit('shop'); await nextTick()
  assert.equal(tile(sword.name), null, '普通打造图纸不占坊市货架')
  assert.equal(document.querySelector('.equipped-slots'), null)
  await click(tile(fisher.name)); assert.equal(preview(), fisher.id)
  assert.ok(document.querySelector('.gear-mirror [data-mirror-style=female][data-hair=braid][data-iris="#57a9ac"][data-hat=true][data-basket=true]'), '试穿整套钓客服只更换衣装，保留本人款式及捏脸')
  await click(tile(tide.name)); await click(button('去试剑台试打'))
  assert.equal(document.querySelector('[aria-label="试剑配置"] select[name=item]').value, tide.id)
  assert.equal(destination.value.area, 'spar')
  button('装备试打').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await nextTick()
  assert.equal(document.activeElement, button('灵宠试打'))
  assert.equal(button('灵宠试打').getAttribute('aria-selected'), 'true')
  assert.ok(document.querySelector('[aria-label="灵宠对练配置"]'))
  visit('shop'); await nextTick()
  const offer = () => button('兑换 · 512 社区积分')
  const payment = () => document.querySelector('dialog[open]')
  await click(tile(tide.name)); await click(offer())
  assert.match(payment().textContent, /确认使用社区积分/)
  assert.match(payment().textContent, /潮生剑/)
  assert.match(payment().textContent, /388/, '余额 900，兑换需 512，弹窗应列出剩余 388')
  assert.equal(document.activeElement, button('取消'), '焦点先落在不会支付的按钮上')
  await click(button('取消'))
  assert.equal(payment(), null)
  await click(offer())
  const oldDialog = payment(), oldPayButton = button('确认支付 512 社区积分')
  assert.ok(oldDialog?.contains(oldPayButton))
  game.catalog = structuredClone(catalog); await nextTick()
  assert.equal(payment(), oldDialog, '价格和版本不变时可以继续确认')
  tide.revision++
  game.catalog = structuredClone(catalog); await nextTick()
  assert.equal(payment(), null, '同价新版也要重新确认')
  await click(offer())
  player.gear.points = 880; await game.load(); await nextTick()
  assert.equal(payment(), null, '另一窗口消费后应重新确认最新余额')
  player.gear.points = 900; await game.load(); await nextTick()
  await click(offer())
  tide.price = 600; tide.revision = 2
  game.catalog = structuredClone(catalog); await nextTick()
  assert.equal(payment(), null)
  oldPayButton.click()
  assert.equal(writes.length, 0, '看装备、试穿、切换与失效的旧报价均不写')
  await click(button('兑换 · 600 社区积分'))
  await pressTwice('确认支付 600 社区积分', { action: 'gear-buy', item: tide.id, revision: 2, price: 600 })
  player.gear.owned.push({ id: tide.id, realm: 0 }); player.gear.points = 300
  await save()
  assert.equal(button('兑换 · 600 社区积分'), undefined, '已拥有的永久物品不能再买')
  visit('forge'); await nextTick(); await click(tile(sword.name))
  assert.equal(button('打造筑基阶青竹飞剑').disabled, true, '缺该境库存不可打造')
  const realm = document.querySelector('.bench-controls select')
  realm.value = '0'; realm.dispatchEvent(new window.Event('change')); await nextTick()
  assert.equal(button('打造炼气阶青竹飞剑').disabled, true, '旧主材不能重复抵扣两种材料')
  assert.doesNotMatch(tile(sword.name).getAttribute('aria-description'), /旧主材|灵石|用料/)
  const cost = document.querySelector('.bench-actions .forge-cost')
  assert.match(cost.textContent, /旧主材\s*2\s*份.*抵扣\s*2\s*份/s)
  assert.match(cost.querySelector('.cost-shortfall').textContent, /灵植或兽材合计\s*1\s*份/)
  for (const [material, required, held] of [['青竹', 12, 10], ['狼牙', 8, 7], ['灵石', 400, 800]]) {
    const description = cost.querySelector('[data-item-name="' + material + '"]').getAttribute('aria-description')
    assert.match(description, new RegExp('需要\\s*[·：:]?\\s*' + required + '\\s*持有\\s*[·：:]?\\s*' + held))
  }
  player.materials[0].legacyMain = 3
  await game.load(); await nextTick()
  await pressTwice('打造炼气阶青竹飞剑', { action: 'gear-forge', item: sword.id, realm: 0 })
  player.gear.owned.push({ id: sword.id, realm: 0 }); await save()
  await click(button('重铸升阶'))
  assert.equal(button('重铸筑基阶青竹飞剑').disabled, true)
  player.materials.push({ realm: 1, herb: 12, beast: 8, legacyMain: 0 }); player.stones = 799
  await game.load(); await nextTick()
  assert.equal(button('重铸筑基阶青竹飞剑').disabled, true, '重铸须支付目标境阶的灵石')
  player.stones = 800; await game.load(); await nextTick()
  await pressTwice('重铸筑基阶青竹飞剑', { action: 'gear-reforge', item: sword.id, realm: 1 })
  player.gear.owned.find(i => i.id === sword.id).realm = 1; await save()
  assert.match(document.querySelector('.bench-actions').textContent, /已达最高境阶/)
  assert.equal(button('装备青竹飞剑'), undefined, '打造页不改人物穿戴')
  visit('gear', sword.id); await nextTick()
  assert.match(slots(), /素纹法衣/)
  assert.equal(tile(sword.name).getAttribute('aria-pressed'), 'true')
  assert.equal(document.querySelector('.engraving, .purchase'), null)
  await pressTwice('装备青竹飞剑', { action: 'gear-equip', slot: 'weapon', item: sword.id })
  receipt.reject(new Error('确认中断')); await settle()
  const original = writes.at(-1)
  assert.equal(button('装备青竹飞剑').disabled, true)
  assert.doesNotMatch(slots(), /青竹飞剑/, '回读前仍展示服务端的装备')
  const retry = game.retry()
  assert.deepEqual(writes.at(-1), original, '人工核对沿用同一命令及幂等键')
  player.gear.equipped.weapon = sword.id
  await save(); await retry
  assert.match(slots(), /青竹飞剑/)
  assert.equal(button('卸下青竹飞剑').disabled, false)
  assert.equal(writes.length, 5)
  assert.equal(new Set(writes.map(row => row.key)).size, 4)
  catalog.gear.marks = [{ id: 'edge', name: '破锋', slot: 'weapon', description: '每三击追加伤害', realm: 0, cost: { grit: 2, marrow: 1 } }]
  game.catalog = structuredClone(catalog); await nextTick()
  visit('forge', sword.id); await nextTick()
  await click(button('镌刻器纹'))
  assert.equal(document.querySelector('.forge-cost, .roll-preview'), null, '刻纹只显示器纹材料和刻纹试打')
  assert.ok(button('材料不足').disabled)
  player.materials[0].reagents = { grit: 2, marrow: 1 }
  await game.load(); await nextTick()
  await pressTwice('消耗材料刻纹', { action: 'gear-engrave', item: sword.id, mark: 'edge' })
  player.gear.owned.find(i => i.id === sword.id).mark = 'edge'
  await save()
  assert.equal(button('消耗材料刻纹'), undefined)
  await click(button('试打刻纹前后'))
  assert.equal(button('破锋 · 刻纹前后').getAttribute('aria-pressed'), 'true')
  assert.equal(document.querySelector('[name=target]').value, 'elite')
  const bambooCrown = { ...attrs, slot: 'crown', id: 'bamboo-crown', name: '青竹冠', description: '首击追加伤害' }
  const stoneCrown = { ...bambooCrown, id: 'stone-crown', name: '凝岩冠', description: '首次反击减伤' }
  catalog.gear.items.push(bambooCrown, stoneCrown)
  Object.assign(player.gear.equipped, { crown: bambooCrown.id, bracer: '', boots: '' })
  player.gear.owned.push({ id: bambooCrown.id, realm: 0 }, { id: stoneCrown.id, realm: 0 })
  game.catalog = structuredClone(catalog); await game.load(); await nextTick()
  visit('gear'); await nextTick()
  assert.equal(document.querySelectorAll('.gear-socket').length, 6)
  await click(document.querySelector('[data-slot=crown]'))
  assert.equal(tile(sword.name), null)
  assert.ok(tile(stoneCrown.name))
  await click(tile(stoneCrown.name))
  await pressTwice('换上凝岩冠', { action: 'gear-equip', slot: 'crown', item: 'stone-crown' })
  assert.match(document.querySelector('[data-slot=crown]').textContent, /青竹冠/)
  player.gear.equipped.crown = stoneCrown.id
  await save()
  assert.match(document.querySelector('[data-slot=crown]').textContent, /凝岩冠/)
  assert.match(document.querySelector('[data-slot=weapon]').textContent, /青竹飞剑/)
  const afterSwap = writes.length
  await click(button('进入衣橱'))
  assert.equal(destination.value.area, 'wardrobe')
  assert.equal(document.querySelector('.equipped-slots'), null)
  assert.deepEqual([...document.querySelectorAll('[role=tab]')].map(el => el.textContent.trim()), ['换装', '捏脸'])
  button('换装').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await nextTick()
  assert.equal(document.activeElement, button('捏脸'))
  assert.equal(button('捏脸').getAttribute('aria-selected'), 'true')
  assert.equal(writes.length, afterSwap)
  assert.deepEqual(sparReads, [], '进试剑台、切灵宠页和选择刻纹都要等玩家点击才请求战报')
  await permanentPaths()
  await independentPieces()
  await otherSparReports()
  await strictForgeReceipt()
  await gatherForOwnedPieces()
} finally {
  app.unmount()
  delete globalThis.equipmentFixture
}
console.log('PASS 炼器与装配、图纸与成品词条、定修立道与精修、同名实例与出炉回执、重铸和刻纹备料、回坊跨阶重读')
