import assert from 'node:assert/strict'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { JSDOM } from 'jsdom'

export async function checkTrial({ farm, home, decodeFarm, decodeTown, trialUtils, ApiError, FarmField }) {
  const { trialResult } = await import(trialUtils)
  assert.equal(trialResult('rice', 'scallion'), 'scallion')
  assert.equal(trialResult('rice', 'tomato'), 'tomato')
  assert.equal(trialResult('goldrice', 'tomato'), undefined)
  assert.equal(trialResult('rice', 'wheat'), undefined)
  assert.equal(trialResult('scallion', 'rice'), undefined)

  const onion = { crop: 'scallion', day: '2026-12-18', servedDay: null, plot: 1 }
  const trial = { plot: 1, recipes: [onion], featured: null, previous: ['rice', null, null, null, null, null] }
  const read = value => decodeFarm({ ...farm, trial: value })
  const summary = value => decodeTown({ ...home, farm: { ...home.farm, trial: value } }).farm.trial
  assert.equal(decodeFarm(farm).trial, undefined)
  assert.equal(home.farm.trial, undefined)
  assert.deepEqual(read(trial).trial, trial)
  const field = JSDOM.fragment(await renderToString(h(FarmField, { farm: read(trial), now: farm.serverNow, selected: 1 })))
  assert.equal(field.querySelectorAll('.trial-marker').length, 1)
  assert.match(field.querySelector('.farm-hit').getAttribute('aria-label'), /第 1 块地，试验田，稻香葱/)
  const tomato = { crop: 'tomato', day: home.day, servedDay: home.day, plot: 6 }
  const menu = { plot: 0, recipes: [onion, tomato], featured: 'tomato' }
  assert.deepEqual(summary({ ...menu, previous: ['rice'], hidden: 4 }), menu)
  assert.deepEqual(read({ ...trial, ...menu }).trial.recipes, menu.recipes)
  // 不接受缺字段、重复领悟、未解锁或未接待的主打菜。小镇摘要和完整手记规则一致。
  for (const value of [null, {}, { plot: -1 }, { plot: 7 }, { plot: '2' }, { recipes: null },
    { recipes: [onion, onion] }, { recipes: [{ ...onion, crop: 'goldrice' }] },
    { recipes: [{ ...onion, plot: 0 }] }, { recipes: [{ ...onion, plot: 7 }] },
    { recipes: [{ ...onion, day: '2026-02-29' }] }, { recipes: [{ ...onion, servedDay: '2026-12-17' }] },
    { recipes: [tomato] }, { featured: 'scallion' }, { featured: 'tomato' }, { featured: 'constructor' }]) {
    const data = value && Object.keys(value).length ? { ...trial, ...value } : value
    assert.throws(() => read(data), ApiError)
    assert.throws(() => summary(data), ApiError)
  }
  for (const previous of [null, [], ['rice'], [...trial.previous, null], Array(6).fill('onion'), Array(6).fill(0)])
    assert.throws(() => read({ ...trial, previous }), ApiError)
  assert.throws(() => decodeFarm({ ...farm, crops: farm.crops.map(c => c.id === 'rice' ? { ...c, plots: 12 } : c), trial }), ApiError)
  return trial
}
