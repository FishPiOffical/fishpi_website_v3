import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>')
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick, reactive, ref } = await import('vue')
const file = name => new URL('../src/components/cultivation/' + name, import.meta.url).pathname
const description = await moduleFrom(file('paperDoll.ts'))
const directions = moduleUrl("export const avatarDirections = ['s','se','e','ne','n','nw','w','sw']")
const avatar = moduleUrl(`
  import { h } from '${import.meta.resolve('vue')}'
  export default { props: ['look', 'dye', 'direction', 'walking', 'relic'], setup: props => () => h('canvas', {
    'data-layers': ['robe','hat','basket','sword'].filter(key => props.look[key]).join(' '), 'data-dye': props.dye, 'data-relic': props.relic,
    'data-walking': String(!!props.walking), 'data-direction': props.direction,
    'data-hair-color': props.look.face?.hairColor, 'data-iris-color': props.look.face?.irisColor,
  }) }
`)
const component = await moduleFrom(file('PaperDollWardrobe.vue'), {
  './CultivationAvatar.vue': avatar, './qAvatar': directions,
  './faceColors': await moduleFrom(file('faceColors.ts')),
  './itemArt': await moduleFrom(file('itemArt.ts')), './paperDoll': description,
})
const Wardrobe = (await import(component)).default
const catalog = reactive({ gear: { items: [{ id: 'fisher', name: '烟波钓客', slot: 'outfit' }, { id: 'tide-sword', name: '潮生剑', slot: 'weapon' }, { id: 'leaf-dye', name: '竹青', slot: 'dye', requires: 'fisher' }] }, journey: { seeds: [] } })
const startingGear = { equipped: { outfit: '', dye: '' }, owned: [], paperDoll: null }
const gear = ref(startingGear), owner = ref('A'), locked = ref(false), commands = []
const view = ref('outfit'), initialItem = ref()
const app = createApp({ render: () => h(Wardrobe, {
  key: owner.value, catalog, view: view.value, initialItem: initialItem.value, gear: gear.value, locked: locked.value, onCommand: command => commands.push(command),
}) })
app.mount('#app')
const button = label => [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent) === label)
const press = async label => { button(label).click(); await nextTick() }
const worn = () => [...document.querySelectorAll('.outfit-options :checked')].map(input => input.getAttribute('aria-label'))
async function wear(name) {
  view.value = 'outfit'; await nextTick()
  document.querySelector('input[aria-label="' + name + '"]').click()
  await nextTick()
}
const hint = () => document.querySelector('[role=status]').textContent
const clothingLayers = selector => document.querySelector(selector + ' canvas').dataset.layers.split(' ')
  .filter(name => ['basket', 'sword', 'robe', 'hat'].includes(name))
const selectedFace = () => [...document.querySelectorAll('.features :checked')].map(input => input.value)
const choose = async value => { view.value = 'face'; await nextTick(); document.querySelector('.features input[value="' + value + '"]').click(); await nextTick() }

try {
  assert.deepEqual(worn(), ['素色道袍'])
  assert.equal(button('保存装扮').disabled, false, '整套装扮可显式切换成相同衣件的 Q 版造型')
  const stage = () => document.querySelector('.mirror-stage canvas')
  await press('向左转')
  assert.equal(stage().dataset.direction, 's')
  await press('向右转')
  assert.equal(stage().dataset.direction, 'sw')
  await press('试走')
  assert.equal(stage().dataset.walking, 'true')
  await press('停下')
  assert.equal(stage().dataset.walking, 'false')
  assert.deepEqual(commands, [], '查看动作不改变角色存档')
  await wear('烟波钓客')
  assert.deepEqual(worn(), ['烟波钓客'])
  assert.deepEqual(clothingLayers('.mirror-stage').sort(), ['basket', 'hat', 'robe'])
  view.value = 'face'; await nextTick()
  assert.equal(document.querySelector('.mirror'), null)
  assert.equal(document.querySelector('.outfit-picker'), null, '捏脸时不重画隐藏的四套试穿缩略图')
  assert.deepEqual(clothingLayers('.face-mirror').sort(), ['basket', 'hat', 'robe'], '捏脸近景沿用钓客整套穿戴，使披肩和试衣镜一致')
  assert.equal(button('保存装扮').disabled, true)
  assert.match(hint(), /烟波钓客/)
  assert.doesNotMatch(hint(), /潮生剑/, '试穿时装不要求买佩剑')
  assert.equal(document.querySelector('input[aria-label="潮生剑"]'), null)
  await press('保存装扮')
  assert.deepEqual(commands, [])
  assert.deepEqual(selectedFace(), ['oval', 'wheat', 'knot', 'calm'])
  for (const value of ['square', 'umber', 'silver', 'keen']) await choose(value)
  await wear('练功短衫')
  assert.deepEqual(worn(), ['练功短衫'])
  await wear('烟波钓客')
  assert.deepEqual(selectedFace(), ['square', 'umber', 'silver', 'keen'], '试穿全套保留自选面容')
  gear.value = { ...startingGear, owned: [{ id: 'fisher', realm: 0 }] }
  await nextTick()
  assert.deepEqual(worn(), ['烟波钓客'], '重读库存不应抹掉试穿')
  assert.equal(button('保存装扮').disabled, false)
  locked.value = true
  await nextTick()
  await press('保存装扮')
  assert.deepEqual(commands, [], '等待原回执时不能再提交')
  locked.value = false
  await nextTick()
  await press('保存装扮')
  const face = { shape: 'square', skin: 'umber', hair: 'silver', eyes: 'keen' }
  const confirmed = { robe: true, hat: true, basket: true, sword: false, face }
  assert.deepEqual(commands, [{ action: 'gear-look', ...confirmed }])
  assert.equal(button('使用固定立绘'), undefined, '仅发送命令不等于已穿上')
  await choose('fair')
  gear.value = { ...gear.value, paperDoll: confirmed }
  await nextTick()
  assert.deepEqual(selectedFace(), ['square', 'fair', 'silver', 'keen'], '回读上一次装扮不能覆盖中途新选的肤色')
  await press('撤销试穿')
  assert.equal(button('保存装扮').disabled, true)
  await wear('素色道袍')
  assert.deepEqual(clothingLayers('.mirror-stage'), ['robe'])
  await choose('fair')
  await press('撤销试穿')
  assert.deepEqual(selectedFace(), ['square', 'umber', 'silver', 'keen'])
  view.value = 'outfit'; await nextTick()
  assert.deepEqual(worn(), ['烟波钓客'])
  await choose('short')
  assert.equal(button('保存装扮').disabled, false, '只改发型也可保存')
  await press('使用固定立绘')
  assert.deepEqual(commands[1], { action: 'gear-look', reset: true })
  gear.value = { ...gear.value, equipped: { outfit: 'fisher', dye: 'leaf-dye' }, paperDoll: null, face }
  await nextTick()
  assert.deepEqual(selectedFace(), ['square', 'umber', 'silver', 'keen'], '穿回整套手绘保留上次保存的面容')
  view.value = 'outfit'; await nextTick()
  assert.deepEqual(worn(), ['烟波钓客'])
  assert.equal(stage().dataset.dye, '#588260')
  await choose('calm')
  await press('保存装扮')
  assert.deepEqual(commands[2], { action: 'gear-look', robe: true, hat: true, basket: true, sword: false, face: { ...face, eyes: 'calm' } })
  await wear('素色道袍')
  assert.equal(stage().dataset.dye, undefined, '脱下钓客服时同步去掉专属染色预览')
  owner.value = 'B'
  gear.value = { equipped: startingGear.equipped, owned: [] }
  await nextTick()
  assert.deepEqual(worn(), ['素色道袍'], '换号丢弃前一账号的试穿和配色')
  assert.equal(document.querySelector('.mirror-stage canvas').dataset.dye, undefined)
  assert.match(hint(), /暂未开放 Q 版装扮保存/)
  assert.equal(button('保存装扮').disabled, true)
  await choose('umber')
  assert.deepEqual(clothingLayers('.face-mirror'), ['robe'])
  assert.deepEqual(selectedFace(), ['oval', 'umber', 'knot', 'calm'])
  assert.equal(button('保存装扮').disabled, true)
  assert.equal(commands.length, 3)
  owner.value = 'C'
  gear.value = { ...startingGear }
  await nextTick()
  await press('发型')
  await choose('twin')
  assert.equal(button('保存装扮').disabled, true, '旧目录允许预览新发型并阻止无效保存')
  assert.match(hint(), /暂未开放这款面容/)
  await press('撤销试穿')
  assert.equal(button('保存装扮').disabled, false)
  const colorInput = label => document.querySelector('input[type=color][aria-label="' + label + '"]')
  async function tint(label, value) {
    const input = colorInput(label)
    input.value = value
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
    await nextTick()
  }
  const portrait = () => document.querySelector('.face-mirror canvas').dataset
  await tint('自选发色', '#197b90')
  assert.equal(portrait().hairColor, '#197b90', '旧目录也可本地试色')
  assert.equal(button('保存装扮').disabled, true)
  assert.match(hint(), /暂未开放.*调色/)
  catalog.gear.customFaceColors = true
  await nextTick()
  await choose('silver')
  assert.equal(colorInput('自选发色').value, '#197b90', '更换发型沿用指定发色')
  await press('眼神')
  await tint('自选瞳色', '#ad769e')
  await choose('keen')
  assert.equal(portrait().irisColor, '#ad769e', '更换眼型保留瞳色')
  const countBeforeSave = commands.length
  await press('保存装扮')
  assert.equal(commands.length, countBeforeSave + 1)
  const colored = commands.at(-1).face
  assert.deepEqual(colored, { shape: 'oval', skin: 'wheat', hair: 'silver', eyes: 'keen', hairColor: '#197b90', irisColor: '#ad769e' })
  gear.value = { ...gear.value, paperDoll: { robe: true, hat: false, basket: false, sword: false, face: colored } }
  await nextTick()
  assert.equal(button('保存装扮').disabled, true, '写后回读了相同颜色')
  await press('恢复原瞳色')
  assert.equal(portrait().irisColor, undefined)
  assert.equal(portrait().hairColor, '#197b90', '瞳色还原独立于发色')
  await press('保存装扮')
  assert.equal(commands.at(-1).face.irisColor, null, '显式清除覆盖色，旧版请求可继续省略颜色')
  await press('撤销试穿')
  assert.equal(portrait().irisColor, '#ad769e', '撤销以最后一次权威回读为准')
  await press('发型')
  await press('恢复原发色')
  assert.equal(portrait().hairColor, undefined)
  assert.equal(portrait().irisColor, '#ad769e')
  const traveler = 'bamboo-traveler'
  view.value = 'outfit'; await nextTick()
  assert.equal(document.querySelector('input[value="bamboo-traveler"]'), null, '旧目录不显示寻宝时装')
  owner.value = 'D'
  catalog.gear.items.push({ id: traveler, name: '青篁行者', slot: 'outfit' })
  gear.value = { ...startingGear, face: colored }
  initialItem.value = traveler
  view.value = 'outfit'
  await nextTick()
  assert.deepEqual(worn(), ['青篁行者'], '从寻宝入口直接试穿')
  assert.equal(button('保存装扮').disabled, true, '免费试穿不能提前保存未获时装')
  gear.value = { ...gear.value, owned: [{ id: traveler, realm: 0 }] }
  await nextTick()
  await press('保存装扮')
  assert.equal(commands.at(-1).outfit, traveler)
  assert.equal(commands.at(-1).hat, false)
  assert.equal(commands.at(-1).basket, false)
  gear.value = { ...gear.value, equipped: { outfit: traveler, dye: '' }, paperDoll: null }
  await nextTick()
  assert.deepEqual(worn(), ['青篁行者'], '固定立绘也能从穿戴槽恢复行者时装')
  const paperDoll = { robe: true, hat: false, basket: false, sword: true, outfit: traveler, face: colored }
  gear.value = { ...gear.value, equipped: { outfit: traveler, dye: '', relic: 'mist-bell' }, paperDoll }
  await nextTick()
  assert.equal(button('保存装扮').disabled, true)
  await wear('素色道袍')
  assert.equal(document.querySelector('.mirror-stage canvas').dataset.irisColor, colored.irisColor)
  await press('保存装扮')
  assert.equal(commands.at(-1).outfit, '', '换回普通套装时明确清除新衣装')
  assert.equal(commands.at(-1).sword, false, '旧剑标记缺少对应持有物时仍可保存外观')
  assert.equal(document.querySelector('.mirror-stage canvas').dataset.relic, 'mist-bell')
  assert.doesNotMatch(document.querySelector('.mirror figcaption').textContent, /潮生剑/)
  gear.value = { ...gear.value, owned: [...gear.value.owned, { id: 'tide-sword', realm: 0 }] }
  await nextTick()
  await press('保存装扮')
  assert.equal(commands.at(-1).sword, true, '持有的旧版剑标记随外观命令无损回写')
  assert.equal('relic' in commands.at(-1), false, '衣橱试穿不修改战斗装配')

  owner.value = 'E'
  initialItem.value = 'leaf-dye'
  gear.value = { equipped: { outfit: '', dye: '' }, owned: [{ id: 'fisher', realm: 0 }, { id: 'leaf-dye', realm: 0 }] }
  const savedCount = commands.length
  await nextTick()
  assert.deepEqual(worn(), ['烟波钓客'], '从已持有的专属配色直接试穿整套')
  assert.equal(document.querySelector('.mirror-stage canvas').dataset.dye, '#588260')
  await press('撤销试穿')
  assert.deepEqual(worn(), ['素色道袍'])
  assert.equal(document.querySelector('.mirror-stage canvas').dataset.dye, undefined)
  await wear('烟波钓客')
  await press('竹青')
  assert.ok(button('先穿上对应时装').disabled)
  assert.ok(button('保存装扮').disabled)
  assert.equal(commands.length, savedCount, '从坊市进入衣橱只预览')
  await press('换上固定立绘')
  assert.deepEqual(commands.at(-1), { action: 'gear-equip', slot: 'outfit', item: 'fisher' }, '仅支持固定立绘的旧服仍能换装')
  assert.ok(button('先穿上对应时装').disabled)
  gear.value.equipped.outfit = 'fisher'
  await nextTick()
  await press('应用配色')
  assert.deepEqual(commands.at(-1), { action: 'gear-equip', slot: 'dye', item: 'leaf-dye' })
  gear.value.equipped.dye = 'leaf-dye'
  await nextTick()
  await press('原色')
  await press('应用配色')
  assert.deepEqual(commands.at(-1), { action: 'gear-equip', slot: 'dye', item: '' })
  await wear('素色道袍')
  await press('换上固定立绘')
  assert.deepEqual(commands.at(-1), { action: 'gear-equip', slot: 'outfit', item: '' })
} finally {
  app.unmount()
  window.close()
}
console.log('PASS 衣橱整套试穿、本命法宝、旧佩剑存档、持有校验、回读保存和旧版兼容')
