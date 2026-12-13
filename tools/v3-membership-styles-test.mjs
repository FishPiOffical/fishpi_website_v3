import assert from 'node:assert/strict'
import { fixture } from './helpers/membership-style-fixture.mjs'
const f = await fixture(), { api, state, helper, token, tick } = f
try {
  const initial = await api.fetchV3MembershipStyles()
  assert.equal(state.requests.at(-1), '/api/v3/membership/nickname-styles')
  assert.equal(initial.list[0].style.color, 'rainbow')
  assert.deepEqual(await api.fetchV3MembershipStyles(initial.version), { version: state.version, unchanged: true, maxAgeMs: 30_000 })
  assert.ok(state.requests.at(-1).endsWith('?version=' + state.version))
  const normalDispatch = state.dispatch
  for (const data of [
    { version: state.version, unchanged: true, maxAgeMs: 30000, list: [] },
    { version: 'x', unchanged: false, maxAgeMs: 30000, list: [] },
    { version: state.version, unchanged: false, maxAgeMs: 300001, list: [] },
    ...[null, '[]', '{"secret":true}', '{"bold":"true"}', '{"color":"#123"}'].filter(v => v !== null).map(configJson => ({ version: state.version, unchanged: false, maxAgeMs: 30000, list: [{ userId: '1', configJson }] })),
    { version: state.version, unchanged: false, maxAgeMs: 30000, list: [{ userId: '1', configJson: '{}' }, { userId: '1', configJson: '{}' }] },
  ]) { state.dispatch = async () => ({ code: 0, data }); await assert.rejects(api.fetchV3MembershipStyles(), /格式/) }
  state.dispatch = normalDispatch
  await assert.rejects(api.fetchV3MembershipStyles('bad'), /版本/)
  state.rows = [{ userId: '1', configJson: null }, { userId: '2', configJson: '{}' }]
  assert.deepEqual((await api.fetchV3MembershipStyles()).list, [{ userId: '1', style: null }, { userId: '2', style: {} }])
  assert.equal(api.membershipUserId(Number.MAX_SAFE_INTEGER + 1), '')
  assert.equal(api.membershipUserId('1234567890123456789'), '1234567890123456789')
  console.log('PASS snapshot API 1 full/unchanged envelopes, normalized three-field config, nullable unknowns, version/size/duplicate/type rejection and exact string IDs')

  state.rows = [{ userId: '1', configJson: '{"color":"#112233"}' }, { userId: '42', configJson: '{"color":"galaxy"}' }, { userId: '77', configJson: null }]
  state.calls.length = 0
  assert.equal((await helper.loadVipName(undefined, 'Alice')).isVip, false)
  assert.equal(state.lookups.length, 0)
  const results = await Promise.all(Array.from({ length: 500 }, (_, i) => helper.loadVipName(String(i + 1))))
  assert.equal(state.calls.length, 1); assert.equal(results[0].color, '#112233'); assert.equal(results[41].effect, 'galaxy')
  await helper.loadVipName('99999'); await helper.loadVipName('77'); assert.equal(helper.cachedVipName('77'), undefined); assert.equal(state.calls.length, 1)
  token('A')
  const alias = await helper.loadVipName(undefined, 'Alice'); assert.equal(alias.color, '#112233')
  const lookups = state.lookups.length; await helper.loadVipName(undefined, 'ALICE'); assert.equal(state.lookups.length, lookups)
  assert.equal(helper.cachedVipName('99', 'Alice').isVip, false)
  console.log('PASS snapshot API 2 500 visible users plus unseen IDs share one full directory; missing IDs never cause individual membership reads and verified name aliases remain isolated')

  token('B')
  assert.equal(helper.cachedVipName(undefined, 'Alice'), undefined)
  assert.equal(helper.cachedVipName('1').color, '#112233')
  const lookup = Promise.withResolvers()
  state.lookup = () => lookup.promise
  const pendingName = helper.loadVipName(undefined, 'Alice')
  token('C')
  lookup.resolve({ id: '1', userName: 'Alice' })
  await pendingName
  assert.equal(helper.cachedVipName(undefined, 'Alice'), undefined)
  state.ssr = true
  assert.equal(helper.cachedVipName('1'), undefined)
  assert.equal((await helper.loadVipName('1')).isVip, false)
  state.ssr = false
  token(null)
  assert.equal(helper.cachedVipName('1').color, '#112233')
  assert.equal(state.calls.length, 1)
  console.log('PASS public colors survive account changes, late aliases are discarded and SSR never uses browser state')

  helper.invalidateVipName()
  const finish = helper.hydrateVipNames({
    version: state.version, maxAgeMs: 2500,
    styles: { '1': { color: 'rainbow' }, '2': null },
  })
  assert.equal(helper.cachedVipName('1').effect, 'rainbow')
  finish(500)
  assert.equal((await helper.loadVipName('2')).isVip, false)
  assert.equal(state.calls.length, 1)
  await f.advance(2000)
  assert.equal(helper.cachedVipName('1'), undefined)
  const conditional = Promise.withResolvers()
  state.dispatch = version => version ? conditional.promise : normalDispatch()
  const known = helper.loadVipName('1')
  const extra = helper.loadVipName('42')
  assert.equal(state.calls.at(-1), state.version)
  conditional.resolve({ code: 0, data: { version: state.version, unchanged: true, maxAgeMs: 300000 } })
  await Promise.all([known, extra]); await tick()
  assert.deepEqual(state.calls, [undefined, state.version, undefined])
  assert.equal(helper.cachedVipName('42').effect, 'galaxy')
  console.log('PASS hydrated subset validates by version, never turns missing users into negative cache hits, and fills new IDs once')
  helper.invalidateVipName()
  assert.equal(helper.hydrateVipNames({ version: state.version, maxAgeMs: 100, styles: { '1': { color: 'url(bad)' } } }), undefined)
  assert.equal(helper.cachedVipName('1'), undefined)
  const expired = helper.hydrateVipNames({ version: state.version, maxAgeMs: 80, styles: { '1': { color: 'fire' } } })
  assert.equal(helper.cachedVipName('1').effect, 'fire')
  expired(81)
  assert.equal(helper.cachedVipName('1'), undefined)
  console.log('PASS invalid boot styles are rejected, in-transit expiry clears immediately after matching the server frame')
  helper.invalidateVipName()
  const direct = state.calls.length
  let homeReads = 0
  const home = {
    active: () => true,
    async names() {
      homeReads++
      return { version: state.version, maxAgeMs: 2000, styles: { 1: { color: 'rainbow' }, 2: null } }
    },
  }
  await Promise.all(['1', '2'].map(id => helper.loadVipName(id, undefined, home)))
  assert.equal(homeReads, 1)
  assert.equal(state.calls.length, direct)
  assert.equal(helper.cachedVipName('1').effect, 'rainbow')
  assert.equal(helper.cachedVipName('42'), undefined)
  await f.advance(2000)
  assert.equal(helper.cachedVipName('1'), undefined)
  await helper.loadVipName('42', undefined, home)
  assert.equal(homeReads, 2)
  assert.equal(state.calls.length, direct)
  assert.equal(helper.cachedVipName('42'), undefined)
  assert.equal(helper.cachedVipName('1').effect, 'rainbow')
  console.log('PASS guest ranking previews use the SSR subset and never infer a missing user after the ranking changes')
} finally { f.cleanup() }
