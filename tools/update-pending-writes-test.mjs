import assert from 'node:assert/strict'
import { createPinia, defineStore, disposePinia } from 'pinia'
import { computed, createSSRApp, ref } from 'vue'
import { pendingWriteReason, trackPendingWrites } from '../src/updates/pendingWrites.ts'

function setup() {
  const pinia = createPinia().use(trackPendingWrites)
  createSSRApp({}).use(pinia)
  return pinia
}

const pinia = setup()
const states = pinia.state.value
const reason = () => pendingWriteReason(pinia)
assert.equal(reason(), null)
assert.deepEqual(Object.keys(states), [])
states['client-startup'] = { pending: true }
states.auth = { membershipPending: true }
states.pets = { loading: true, state: { pending: true }, refreshNeeded: true }
states['v3-chat-red-packets'] = { reading: true, receipt: { id: '1' } }
states['v3-article-admin'] = { pending: new Map(), busy: new Set() }
states['v3-reactions'] = { commands: {} }
assert.equal(reason(), null)

for (const [id, state, expected] of [
  ['auth', { logoutPending: true }, /退出登录/],
  ['v3-finance', { transferPending: { key: 'private' } }, /核对.*转账/],
  ['v3-finance', { invitationBusy: true }, /稍后/],
  ['v3-chat-red-packets', { pending: { key: 'private' } }, /核对.*红包/],
  ['v3-article-interactions', { commands: { 'thanks:1': { busy: false } } }, /核对.*互动/],
  ['v3-posts', { confirming: true }, /取消/],
  ['v3-article-admin', { pending: new Map([['1', {}]]) }, /核对/],
  ['v3-post-export', { pendingKey: 'private' }, /核对.*导出/],
  ...['appearance-shop', 'v3-inventory', 'v3-comments', 'pets', 'parking', 'partners', 'garden', 'cultivation']
    .map(id => [id, { pending: { key: 'private' } }, /核对/]),
]) {
  states[id] = state
  assert.match(reason(), expected, id)
  assert.doesNotMatch(reason(), /private/)
  delete states[id]
  assert.equal(reason(), null)
}

// 计算属性不在 pinia.state 中，须读取对应实例，并且不能跨应用或在实例销毁后继续拦截。
const other = setup()
for (const [id, field] of [['pointRewards', 'pendingDate'], ['v3-contests', 'pending']]) {
  const unresolved = ref(false)
  const store = defineStore(id, () => ({
    [field]: computed(() => unresolved.value ? 'private' : null),
  }))(pinia)
  assert.equal(reason(), null)
  unresolved.value = true
  assert.equal(states[id][field], undefined)
  assert.match(reason(), /核对/)
  assert.equal(pendingWriteReason(other), null)
  unresolved.value = false
  assert.equal(reason(), null)
  unresolved.value = true
  store.$dispose()
  assert.equal(reason(), null)
}
disposePinia(other)
disposePinia(pinia)
console.log('PASS update guard for pending writes')
