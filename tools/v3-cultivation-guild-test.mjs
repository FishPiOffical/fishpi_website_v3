import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<dialog open><main id="app"></main><div id="hints"></div></dialog>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'MutationObserver', 'AbortController', 'innerWidth', 'innerHeight']) {
  globalThis[key] = window[key]
}
const { createApp, h, nextTick, reactive, ref } = await import('vue')
const file = name => 'src/components/cultivation/' + name
const material = { './materialDescription': await moduleFrom(file('materialDescription.ts')), './WorkshopTabs.vue': await moduleFrom(file('WorkshopTabs.vue')) }
const Guild = (await import(await moduleFrom(file('GuildPanel.vue'), material))).default
const Hint = (await import(await moduleFrom(file('CultivationItemHint.vue')))).default
const themes = [
  { id: 0, name: '百草堂', recipe: '青叶留香丹' },
  { id: 1, name: '听涛阁', recipe: '沧浪凝珠丹' },
  { id: 2, name: '观星台', recipe: '星纹夜明丹' },
].map(row => ({ ...row, costHerb: 48, costBeast: 24, feeUnits: row.id === 1 ? 23 : 24 }))
const realms = [
  { id: 0, name: '炼气', herbName: '青节竹髓', beastName: '青狼牙', stoneRate: 100 },
  { id: 1, name: '筑基', herbName: '卧云芝', beastName: '云纹灵骨', stoneRate: 200 },
  { id: 2, name: '结丹', herbName: '赤霞果', beastName: '火狐尾', stoneRate: 400 },
]
const catalog = reactive({ realms, world: { themes, regions: ['青竹谷', '云栖山', '赤霞岭'].map((name, id) => ({ id, name })) } })
const guild = { id: '90172', name: '望海', theme: 1, members: 3 }
const old = { realm: 0, theme: 0, name: '旧名青叶丹' }
const player = ref({
  realm: 1, stones: 4600,
  materials: realms.map(({ id }) => ({ realm: id, herb: 47, beast: 23, legacyMain: 1 })),
  world: { guild, guilds: [guild], collection: [old] },
})
const locked = ref(false), writes = [], trips = []
const app = createApp(() => h(Guild, { player: player.value, catalog, locked: locked.value,
  onCommand: input => writes.push(input), onShowRegion: (region, theme) => trips.push([region, theme]) }))
app.mount('#app')
const hints = createApp(() => h(Hint, { host: document.getElementById('app') }))
hints.mount('#hints')
await nextTick()
const panel = document.querySelector('#app')
const button = name => [...panel.querySelectorAll('button')].find(el => el.textContent.trim() === name)
async function click(el) {
  assert.ok(el, '操作控件已显示')
  el.click()
  await nextTick()
}
async function fill(el, value) {
  assert.ok(el)
  el.value = value
  el.dispatchEvent(new window.Event(el.matches('select') ? 'change' : 'input', { bubbles: true }))
  await nextTick()
}
async function showHint(item, byKeyboard) {
  assert.ok(item, '对应图标可见')
  assert.ok(item.querySelector('img,svg'), '有可辨认的物品图标')
  // jsdom 无排版，仅为实际挂载的提示点提供可见几何信息。
  item.getClientRects = () => item.isConnected ? [item.getBoundingClientRect()] : []
  if (byKeyboard) {
    item.focus()
    assert.equal(document.activeElement, item)
  } else {
    item.dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
    await new Promise(resolve => setTimeout(resolve, 220))
  }
  await nextTick()
  const tip = document.querySelector('[role=tooltip]')
  assert.notEqual(tip.style.display, 'none')
  return tip.textContent
}

try {
  const recipes = () => panel.querySelector('[aria-label="宗门丹方"]')
  const shelf = () => panel.querySelector('[aria-label="我的宗门收藏"]')
  const recipe = id => recipes().querySelector('[data-item-name="' + themes[id].recipe + '"]')
  const craft = () => button('炼制宗门收藏')
  assert.match(panel.textContent, /望海/)
  assert.equal(shelf(), null, '入宗后先看丹坊')
  assert.equal(recipes().querySelectorAll('button[data-item-name]').length, themes.length)
  assert.equal(recipe(1).getAttribute('aria-pressed'), 'true')
  assert.doesNotMatch(recipes().textContent, /卧云芝/, '用料弹出后再读')
  const detail = await showHint(recipe(1), false)
  assert.match(detail, /听涛阁/)
  assert.match(detail, /收藏/)
  assert.match(detail, /卧云芝/)
  assert.match(detail, /云纹灵骨/)
  assert.match(detail, /4,?600/, '炉费按目录下发的丹方倍率和所选境阶计算')
  await click(button('去云栖山备料'))
  assert.deepEqual(trips, [[1, 1]])
  assert.deepEqual(writes, [], '查看物产不开始巡猎、不扣材料')
  await click(button('藏阁'))
  assert.match(shelf().textContent, /旧名青叶丹/, '即使已换门派，仍能看到本人收藏中的原名')
  const oldItem = shelf().querySelector('li[data-item-name]')
  const oldDetail = await showHint(oldItem, true)
  assert.match(oldDetail, /旧名青叶丹/)
  assert.match(oldDetail, /百草堂/)
  assert.match(oldDetail, /炼气/)

  const missingRecipe = () => panel.querySelector('[aria-label="筑基阶沧浪凝珠丹，查看丹方"]')
  const progress = () => [...panel.querySelectorAll('[aria-label="各门收录进度"] details')].find(el => el.querySelector('summary').textContent.includes('听涛阁'))
  assert.match(progress().querySelector('summary').textContent, /0\s*\/\s*2 境/)
  await click(progress().querySelector('summary'))
  await click(missingRecipe())
  const chooseRealm = value => click(panel.querySelector('.realm-picker input[value="' + value + '"]'))
  assert.equal(panel.querySelector('.realm-picker input:checked').value, '1')
  assert.deepEqual([...panel.querySelectorAll('.realm-picker input')].map(option => option.value), ['0', '1'], '只提供已解锁的收藏境阶')
  await click(craft())
  assert.deepEqual(writes, [], '旧主材不足以填补两份缺口')
  player.value.materials[1].legacyMain = 2
  player.value.stones--
  await nextTick()
  await click(craft())
  assert.deepEqual(writes, [], '按当前选择的境阶计算灵石，差一枚也不能炼制')
  player.value.stones++
  await nextTick()
  await click(recipe(2))
  assert.ok(!craft() || craft().disabled, '查看其他主题丹方不会切换宗门或取得炼制权限')
  await click(recipe(1))
  await chooseRealm('0')
  assert.match(await showHint(recipe(1), true), /青节竹髓/)
  await chooseRealm('1')
  locked.value = true
  await nextTick()
  await click(craft())
  assert.deepEqual(writes, [], '切换、查看条件及待确认时都不会发出炼制')
  locked.value = false
  await nextTick()
  await click(craft())
  assert.deepEqual(writes, [{ action: 'guild-craft', realm: 1 }])
  assert.equal(shelf(), null, '发出炼制命令后仍留在丹坊')
  async function receiveCollection(collection) {
    player.value = { ...player.value, world: { ...player.value.world, collection } }
    await nextTick()
  }
  await receiveCollection([{ ...old }])
  assert.equal(shelf(), null, '回读的旧藏不能确认本次炼制')
  const otherItems = [old, { realm: 1, theme: 2, name: themes[2].recipe }, { realm: 0, theme: 1, name: themes[1].recipe }]
  await receiveCollection(otherItems)
  assert.equal(shelf(), null, '同阶异主题、同主题异阶的新增收藏都不能确认本次炼制')
  await receiveCollection([...otherItems, { realm: 1, theme: 1, name: themes[1].recipe }])
  assert.ok(shelf(), '回读确认本次主题和境阶后自动回到藏阁')
  assert.equal(shelf().querySelectorAll('li[data-item-name]').length, 4)
  assert.match(shelf().textContent, /旧名青叶丹/)
  assert.match(progress().querySelector('summary').textContent, /2\s*\/\s*2 境/)
  assert.equal(missingRecipe(), null, '回读后已收录的境阶从缺藏清单移除')
  await click(button('丹坊'))
  assert.ok(button('本境已收藏').disabled)
  await click(button('本境已收藏'))
  assert.equal(writes.length, 1)

  await click(button('宗务'))
  await click(button('退出宗门'))
  assert.equal(writes.length, 1, '退出需要明确确认')
  const beforeLastMember = button('确认退出')
  await click(beforeLastMember)
  assert.deepEqual(writes.pop(), { action: 'guild-leave', guildId: guild.id, confirmDissolve: false })
  player.value.world.guild.members = 1
  await nextTick()
  await click(beforeLastMember)
  assert.equal(writes.length, 1, '人数变化使普通退出变成解散宗门时，旧确认不能提交')
  await click(button('退出宗门'))
  assert.match(panel.textContent, /最后一位成员，宗门将解散/)
  await click(button('确认解散宗门'))
  assert.deepEqual(writes.pop(), { action: 'guild-leave', guildId: guild.id, confirmDissolve: true })
  player.value.world.guild = null
  await nextTick()
  await click(button('藏阁'))
  assert.match(shelf().textContent, /旧名青叶丹/)
  assert.match(shelf().textContent, /沧浪凝珠丹/)
  assert.ok(!craft() || craft().disabled, '离开宗门后能看旧藏，不能再用原宗门炼制')

  player.value.world.collection = realms.flatMap(r => themes.map(t => ({ realm: r.id, theme: t.id, name: r.name + t.recipe })))
  await nextTick()
  assert.equal(shelf().querySelectorAll('li[data-item-name]').length, 6)
  await click(button('下一页'))
  assert.equal(shelf().querySelectorAll('li[data-item-name]').length, 3)
  assert.match(shelf().textContent, /炼气青叶留香丹/)
  assert.ok(button('下一页').disabled)
  player.value.world.collection = [old]
  await nextTick()
  assert.match(shelf().textContent, /旧名青叶丹/, '回读后只剩一页时位置随当前收藏调整')

  await click(button('宗务'))
  assert.ok(button('创建宗门').disabled)
  await click(button('创建宗门'))
  assert.equal(panel.querySelector('input[name=guildName]'), null)
  await click(button('加入宗门'))
  await fill(panel.querySelector('input[name=guildId]'), '12345678901234567890')
  await click(button('按号加入'))
  assert.equal(writes.length, 1, '超长宗门号不能截断后加入其他宗门')
  await fill(panel.querySelector('input[name=guildId]'), ' 85001 ')
  await click(button('按号加入'))
  assert.deepEqual(writes.pop(), { action: 'guild-join', guildId: '85001' })
  await click(button('加入'))
  assert.deepEqual(writes.pop(), { action: 'guild-join', guildId: guild.id })
  await click(button('返回宗务'))
  player.value.realm = 2
  // 新目录使用服务端门槛；旧目录沿用首版的结丹开放规则。
  catalog.world.guildCreateRealm = 3
  await nextTick()
  assert.ok(button('创建宗门').disabled)
  catalog.world.guildCreateRealm = 2
  await nextTick()
  await click(button('创建宗门'))
  await fill(panel.querySelector('input[name=guildName]'), '云水')
  await click(panel.querySelector('.choose-school button[data-item-name="星纹夜明丹"]'))
  await click(button('藏阁'))
  player.value.world.collection = []
  await nextTick()
  assert.equal(shelf().querySelectorAll('li[data-item-name]').length, 0)
  assert.match(shelf().textContent, /还没有|尚无|暂无|尚未/)
  await click(button('宗务'))
  await click(button('创建宗门'))
  assert.equal(panel.querySelector('input[name=guildName]').value, '云水', '查看收藏后保留建宗草稿')
  assert.equal(panel.querySelector('.choose-school [aria-pressed=true]').dataset.itemName, '星纹夜明丹')
  await fill(panel.querySelector('input[name=guildName]'), '云 水')
  assert.ok(button('创建').disabled, '宗门名中间的空格仍然无效')
  await fill(panel.querySelector('input[name=guildName]'), ' 云水 ')
  await click(button('创建'))
  assert.deepEqual(writes.pop(), { action: 'guild-create', name: '云水', theme: 2 })
  player.value.world.guild = { ...guild, theme: 9 }
  player.value.world.collection = [{ realm: 4, theme: 9, name: '旧藏残卷' }]
  await nextTick()
  assert.match(panel.textContent, /望海/)
  assert.ok(!button('加入宗门') && !craft(), '目录未识别的主题仍属于已加入的宗门')
  await click(button('藏阁'))
  assert.match(shelf().textContent, /旧藏残卷/)
  assert.equal(shelf().querySelector('img'), null, '未识别的旧藏保留原名，不借用其他主题的图')
  assert.match(shelf().querySelector('li').getAttribute('aria-description'), /目录未提供/)
  assert.equal(writes.length, 1)
} finally {
  hints.unmount()
  app.unmount()
  window.close()
}
console.log('PASS 宗门丹坊、藏阁缺项选方、按图备料、结丹建宗、低境入宗与确认退宗')
