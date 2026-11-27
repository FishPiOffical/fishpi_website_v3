import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { moduleFrom, moduleUrl } from './helpers/cultivation-ui-fixture.mjs'

const { window } = new JSDOM('<main id="app"></main>')
for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement']) globalThis[key] = window[key]
const { createApp, h, nextTick, ref } = await import('vue')
const file = name => new URL('../src/components/cultivation/' + name, import.meta.url).pathname
const description = await moduleFrom(file('paperDoll.ts'))
const directions = moduleUrl("export const avatarDirections = ['s','se','e','ne','n','nw','w','sw']")
const avatar = moduleUrl(`
  import { h } from '${import.meta.resolve('vue')}'
  export default { props: ['look', 'dye', 'direction', 'walking'], setup: props => () => h('canvas', {
    'data-layers': ['robe','hat','basket','sword'].filter(key => props.look[key]).join(' '), 'data-dye': props.dye,
    'data-walking': String(!!props.walking), 'data-direction': props.direction,
  }) }
`)
const component = await moduleFrom(file('PaperDollWardrobe.vue'), {
  './CultivationAvatar.vue': avatar, './qAvatar': directions,
  './itemArt': await moduleFrom(file('itemArt.ts')), './paperDoll': description,
})
const Wardrobe = (await import(component)).default
const catalog = { gear: { items: [{ id: 'fisher', name: '烟波钓客' }, { id: 'tide-sword', name: '潮生剑' }] }, journey: { seeds: [] } }
const startingGear = { equipped: { outfit: '', dye: '' }, owned: [], paperDoll: null }
const gear = ref(startingGear), owner = ref('A'), locked = ref(false), commands = []
const app = createApp({ render: () => h(Wardrobe, {
  key: owner.value, catalog, gear: gear.value, locked: locked.value, onCommand: command => commands.push(command),
}) })
app.mount('#app')
const button = label => [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent) === label)
const press = async label => { button(label).click(); await nextTick() }
const worn = () => [...document.querySelectorAll('.pieces [aria-pressed=true]')].map(b => b.getAttribute('aria-label'))
const hint = () => document.querySelector('[role=status]').textContent
const clothingLayers = selector => document.querySelector(selector + ' canvas').dataset.layers.split(' ')
  .filter(name => ['basket', 'sword', 'robe', 'hat'].includes(name))
const selectedFace = () => [...document.querySelectorAll('.features :checked')].map(input => input.value)
const choose = async value => { document.querySelector('.features input[value="' + value + '"]').click(); await nextTick() }

try {
  assert.deepEqual(worn(), ['素色道袍'])
  assert.equal(button('保存装扮').disabled, false, '整套装扮可显式切换成相同衣件的 Q 版造型')
  const stage = document.querySelector('.mirror-stage canvas')
  await press('向左转')
  assert.equal(stage.dataset.direction, 's')
  await press('向右转')
  assert.equal(stage.dataset.direction, 'sw')
  await press('试走')
  assert.equal(stage.dataset.walking, 'true')
  await press('停下')
  assert.equal(stage.dataset.walking, 'false')
  assert.deepEqual(commands, [], '查看动作不改变角色存档')
  await press('试穿全套')
  assert.deepEqual(worn(), ['素色道袍', '斗笠', '鱼篓', '潮生剑'])
  assert.deepEqual(clothingLayers('.mirror-stage').sort(), ['basket', 'hat', 'robe', 'sword'])
  assert.equal(clothingLayers('.face-mirror').includes('hat'), false, '戴笠仍能细看脸型和头发')
  assert.equal(button('保存装扮').disabled, true)
  assert.match(hint(), /烟波钓客.*潮生剑/)
  await press('保存装扮')
  assert.deepEqual(commands, [])
  assert.deepEqual(selectedFace(), ['oval', 'wheat', 'knot', 'calm'])
  for (const value of ['square', 'umber', 'silver', 'keen']) await choose(value)
  await press('试穿全套')
  assert.deepEqual(selectedFace(), ['square', 'umber', 'silver', 'keen'], '试穿全套保留自选面容')
  gear.value = { ...startingGear, owned: [{ id: 'fisher', realm: 0 }] }
  await nextTick()
  assert.deepEqual(worn(), ['素色道袍', '斗笠', '鱼篓', '潮生剑'], '重读库存不应抹掉试穿')
  await press('潮生剑')
  await press('鱼篓')
  assert.equal(button('保存装扮').disabled, false)
  locked.value = true
  await nextTick()
  await press('保存装扮')
  assert.deepEqual(commands, [], '等待原回执时不能再提交')
  locked.value = false
  await nextTick()
  await press('保存装扮')
  const face = { shape: 'square', skin: 'umber', hair: 'silver', eyes: 'keen' }
  const confirmed = { robe: true, hat: true, basket: false, sword: false, face }
  assert.deepEqual(commands, [{ action: 'gear-look', ...confirmed }])
  assert.equal(button('穿回整套时装'), undefined, '仅发送命令不等于已穿上')
  await choose('fair')
  gear.value = { ...gear.value, paperDoll: confirmed }
  await nextTick()
  assert.deepEqual(selectedFace(), ['square', 'fair', 'silver', 'keen'], '回读上一次装扮不能覆盖中途新选的肤色')
  await press('撤销试穿')
  assert.equal(button('保存装扮').disabled, true)
  await press('素色道袍')
  assert.deepEqual(clothingLayers('.mirror-stage'), ['hat'])
  await choose('fair')
  await press('撤销试穿')
  assert.deepEqual(worn(), ['素色道袍', '斗笠'])
  assert.deepEqual(selectedFace(), ['square', 'umber', 'silver', 'keen'])
  await choose('short')
  assert.equal(button('保存装扮').disabled, false, '只改发型也可保存')
  await press('穿回整套时装')
  assert.deepEqual(commands[1], { action: 'gear-look', reset: true })
  gear.value = { ...gear.value, equipped: { outfit: 'fisher', dye: 'leaf-dye' }, paperDoll: null, face }
  await nextTick()
  assert.deepEqual(worn(), ['素色道袍', '斗笠', '鱼篓'])
  assert.deepEqual(selectedFace(), ['square', 'umber', 'silver', 'keen'], '穿回整套手绘保留上次保存的面容')
  assert.equal(stage.dataset.dye, '#588260')
  await choose('calm')
  await press('保存装扮')
  assert.deepEqual(commands[2], { action: 'gear-look', robe: true, hat: true, basket: true, sword: false, face: { ...face, eyes: 'calm' } })
  await press('试穿全套')
  owner.value = 'B'
  gear.value = { equipped: startingGear.equipped, owned: [] }
  await nextTick()
  assert.deepEqual(worn(), ['素色道袍'], '换号丢弃前一账号的试穿和配色')
  assert.equal(document.querySelector('.mirror-stage canvas').dataset.dye, undefined)
  assert.match(hint(), /仅支持试穿/)
  assert.equal(button('保存装扮').disabled, true)
  await press('潮生剑')
  await choose('umber')
  assert.deepEqual(worn(), ['素色道袍', '潮生剑'])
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
} finally {
  app.unmount()
  window.close()
}
console.log('PASS 衣橱分件试穿、持有校验、回读保存、整套复原和旧版兼容')
