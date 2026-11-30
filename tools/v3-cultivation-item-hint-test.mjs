import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { JSDOM } from 'jsdom'
import { moduleFrom } from './helpers/cultivation-ui-fixture.mjs'
import { itemHintAttributes } from '../src/components/cultivation/itemHint.ts'

const { window } = new JSDOM('<dialog open><section></section><div id="mount"></div></dialog>', { pretendToBeVisual: true })
for (const name of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'MutationObserver', 'AbortController']) {
  globalThis[name] = window[name]
}
globalThis.innerWidth = 320
globalThis.innerHeight = 240
const { createApp, h, nextTick, ref, shallowRef } = await import('vue')
const path = new URL('../src/components/cultivation/CultivationItemHint.vue', import.meta.url).pathname
const Hint = (await import(await moduleFrom(path))).default
const { gearHint } = await import(await moduleFrom('src/components/cultivation/gearDetails.ts', {
  './materialDescription': await moduleFrom('src/components/cultivation/materialDescription.ts'),
}))
const dialog = document.querySelector('dialog')
const host = shallowRef(dialog.querySelector('section')), owner = ref('甲')
const writes = []
dialog.addEventListener('click', event => writes.push(event.type))
dialog.addEventListener('change', event => writes.push(event.type))
let escaped = 0
dialog.addEventListener('keydown', event => { if (event.key === 'Escape') escaped++ })

function fixtures(parent, who) {
  const button = document.createElement('button')
  button.dataset.itemName = who + '的青狼牙'
  button.setAttribute('aria-description', '基础掉落')
  const icon = button.appendChild(document.createElement('span'))
  const label = document.createElement('label')
  label.dataset.itemName = who + '的药引'
  const radio = label.appendChild(document.createElement('input'))
  radio.type = 'radio'
  radio.setAttribute('aria-description', '成丹保底中品')
  parent.append(button, label)
  // jsdom 没有排版。用右下角的两个实物检查翻边，仅已挂载的可见触发点有几何信息。
  for (const el of [button, label]) {
    el.getBoundingClientRect = () => new window.DOMRect(240, 178, 68, 35)
    el.getClientRects = () => el.isConnected && !el.closest('[hidden],dialog:not([open])') ? [el.getBoundingClientRect()] : []
  }
  return { button, icon, radio }
}
const tip = () => dialog.querySelector('[role="tooltip"]')
const heading = () => tip().querySelector('strong')?.textContent
const pointer = (el, type, relatedTarget = null) => el.dispatchEvent(new window.PointerEvent(type, {
  bubbles: true, pointerType: 'mouse', relatedTarget,
}))
const escape = el => el.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
async function flush() { await nextTick(); await new Promise(resolve => setImmediate(resolve)); await nextTick() }
async function settleHover() { mock.timers.tick(1000); await flush() }
function hidden() {
  assert.equal(tip().style.display, 'none')
  assert.equal(tip().textContent, '')
}

const first = fixtures(host.value, owner.value)
const app = createApp(() => h(Hint, { host: host.value, key: owner.value }))
app.mount('#mount')
mock.timers.enable({ apis: ['setTimeout'] })
try {
  await flush()
  hidden()
  tip().getBoundingClientRect = () => new window.DOMRect(0, 0, 128, 64)
  // The shelf can finish scrolling after pointerover even when the mouse is still on this item.
  const hover = mock.method(first.button, 'matches', selector => selector === ':hover')
  pointer(first.icon, 'pointerover')
  host.value.dispatchEvent(new window.Event('scroll'))
  await settleHover()
  assert.equal(heading(), '甲的青狼牙')
  hover.mock.restore()
  host.value.dispatchEvent(new window.Event('scroll'))
  await flush()
  hidden()
  pointer(first.icon, 'pointerover')
  pointer(first.icon, 'pointerout', first.radio)
  pointer(first.radio, 'pointerover', first.icon)
  await settleHover()
  assert.equal(heading(), '甲的药引', '快速移过物品只应打开最后一个')
  assert.ok(tip().textContent.includes('成丹保底中品'), '读取标签内原生控件的描述')
  const left = parseFloat(tip().style.left), top = parseFloat(tip().style.top)
  assert.ok(left >= 0 && left + 128 <= innerWidth && top >= 0 && top + 64 <= 178, '右下方的提示向上展开并留在视口内')

  first.button.dataset.hintGroup = 'beside'
  const originalRect = first.button.getBoundingClientRect
  first.button.getBoundingClientRect = () => new window.DOMRect(168, 20, 68, 35)
  pointer(first.icon, 'pointerover', first.radio)
  await settleHover()
  assert.ok(parseFloat(tip().style.left) + 128 < 168, '概率栏上方不足时，文字说明也应让出下面的开炉按钮')
  delete first.button.dataset.hintGroup
  first.button.getBoundingClientRect = originalRect
  pointer(first.icon, 'pointerout')
  await settleHover()

  tip().getBoundingClientRect = () => new window.DOMRect(0, 0, 128, 210)
  first.button.focus()
  await flush()
  assert.equal(heading(), '甲的青狼牙')
  assert.ok(parseFloat(tip().style.left) + 128 < 240, '长提示在有空间时放到物品旁边')
  assert.equal(escape(first.button), false)
  await flush()
  hidden()
  assert.equal(escaped, 0, '第一个 Escape 不应传到外层弹窗')
  assert.equal(document.activeElement, first.button)
  assert.equal(escape(first.button), true)
  assert.equal(escaped, 1, '已无提示时 Escape 交给弹窗')

  first.radio.focus()
  await flush()
  first.radio.setAttribute('aria-description', '成丹保底上品')
  await flush()
  assert.ok(tip().textContent.includes('成丹保底上品'), '刷新目录后更新当前悬停项')
  const grades = ['下品', '中品', '上品', '极品']
  const groups = [{ title: '品级药效', rows: grades.map((label, grade) => ({ label, grade, text: (grade + 1) * 0.25 + '%' })) }]
  for (const [attribute, value] of Object.entries(itemHintAttributes(groups))) first.radio.setAttribute(attribute, value)
  await flush()
  assert.equal(tip().querySelector('.hint-section-title').textContent, '品级药效')
  assert.deepEqual([...tip().querySelectorAll('[data-grade]')].map(el => [el.textContent, el.dataset.grade]),
    grades.map((grade, i) => [grade, String(i)]))
  assert.match(first.radio.getAttribute('aria-description'), /极品 · 1%/)
  first.radio.removeAttribute('data-item-sections')
  await flush()
  assert.match(tip().querySelector('.hint-detail').textContent, /极品 · 1%/, '纯文本提示仍可用')
  const sword = { id: 'sword', name: '青竹飞剑', source: 'craft', slot: 'weapon', description: '增加出招伤害' }
  const gearCatalog = { realms: [{ id: 0, name: '炼气' }], gear: { items: [sword] } }
  first.radio.parentElement.dataset.itemName = sword.name
  for (const grade of [2, 3, undefined]) {
    const attrs = gearHint(gearCatalog, { gear: {} }, sword, { realm: 0, grade })
    for (const [attribute, value] of Object.entries(attrs)) first.radio.setAttribute(attribute, value)
    await flush()
    const title = tip().querySelector('.hint-name')
    assert.equal(title.textContent, sword.name)
    assert.match(tip().textContent, /炼气阶/)
    if (grade === undefined) {
      assert.equal(tip().querySelector('.hint-label[data-grade]'), null, '旧武器缺品质时不能沿用上一把的品级')
    } else {
      const badge = title.nextElementSibling
      assert.ok(badge?.matches('.hint-label[data-grade]'))
      assert.equal(badge.dataset.grade, String(grade))
      assert.equal(badge.textContent, grades[grade])
      assert.equal(tip().textContent.split(grades[grade]).length - 1, 1)
    }
  }
  first.radio.parentElement.remove()
  await flush()
  hidden()
  assert.equal(first.radio.checked, false)

  // 切换归属时即使旧宿主和旧按钮仍挂载，迟到的悬停也不能借用新身份。
  pointer(first.icon, 'pointerover')
  const newHost = dialog.insertBefore(document.createElement('section'), document.querySelector('#mount'))
  const second = fixtures(newHost, '乙')
  host.value = newHost
  owner.value = '乙'
  await flush()
  pointer(first.icon, 'pointerover')
  await settleHover()
  hidden()
  second.button.focus()
  await flush()
  assert.equal(heading(), '乙的青狼牙')
  newHost.dispatchEvent(new window.Event('scroll'))
  await flush()
  hidden()
  pointer(second.icon, 'pointerover')
  await settleHover()
  assert.equal(heading(), '乙的青狼牙')
  assert.deepEqual(writes, [], '悬停、改选焦点及关闭说明不触发商品或装备操作')
  second.button.dataset.dismissHint = ''
  second.icon.click()
  await flush()
  hidden()
  pointer(second.icon, 'pointerover', second.button)
  await settleHover()
  hidden() // 在同一件已选装备上移动，不能重新遮住操作区。
  pointer(second.icon, 'pointerout', newHost)
  pointer(second.icon, 'pointerover', newHost)
  await settleHover()
  assert.equal(heading(), '乙的青狼牙', '离开后再悬停可重新核对材料')
  pointer(second.icon, 'pointerout', newHost)
  await settleHover()
  pointer(second.icon, 'pointerover', newHost)
  second.button.click()
  await settleHover()
  hidden()
  app.unmount()
  pointer(second.icon, 'pointerover')
  await settleHover()
  assert.equal(tip(), null)
  assert.equal(escape(second.button), true, '卸载后旧监听不能继续截留 Escape')
  assert.equal(escaped, 2)
  assert.deepEqual(writes, ['click', 'click'], '选中后收起提示只响应实际点击')
} finally {
  mock.timers.reset()
  window.close()
}
console.log('PASS 修仙物品悬停、原生控件聚焦、Escape 分层、节点更新与归属清理')
