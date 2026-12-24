import assert from 'node:assert/strict'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { JSDOM } from 'jsdom'

export async function checkTrial({ farm, home, decodeFarm, decodeTown, trialUtils, trialApi, ApiError, FarmField }) {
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
  const legacy = ({ crop, ...page }) => ({ id: crop, ...page })
  assert.deepEqual(read(trial).trial, { ...trial, expanded: false, recipes: [legacy(onion)] })
  const field = JSDOM.fragment(await renderToString(h(FarmField, { farm: read(trial), now: farm.serverNow, selected: 1 })))
  assert.equal(field.querySelectorAll('.trial-marker').length, 1)
  assert.match(field.querySelector('.farm-hit').getAttribute('aria-label'), /第 1 块地，试验田，稻香葱/)
  const tomato = { crop: 'tomato', day: home.day, servedDay: home.day, plot: 6 }
  const menu = { plot: 0, recipes: [onion, tomato], featured: 'tomato' }
  assert.deepEqual(summary({ ...menu, previous: ['rice'], hidden: 4 }), {
    ...menu, expanded: false, recipes: menu.recipes.map(legacy),
  })
  assert.deepEqual(read({ ...trial, ...menu }).trial.recipes, menu.recipes.map(legacy))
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
  // 9 种前茬各有两条路线。每种作物也恰好有两个来源，可以沿上一茬一直试下去。
  const { rotationIds, trialIds, trialPair, trialOrder } = await import(trialApi)
  const { trialGroups, heirlooms, routesFor } = await import(trialUtils)
  assert.deepEqual(routesFor(read(trial).trial), ['scallion', 'tomato'])
  assert.equal(trialResult('scallion', 'lettuce'), undefined)
  const crops = farm.crops.map(c => ({ ...c, plots: ({ berry: 9, apple: 12, goldrice: 24 })[c.id] ?? 6 }))
  const empty = { recipes: [], featured: null }
  const expanded = read({ ...trial, rotation: empty }).trial
  assert.equal(expanded.expanded, true)
  assert.equal(new Set(routesFor(expanded)).size, 18)
  assert.deepEqual(new Set(Object.keys(heirlooms)), new Set(trialIds))
  for (const field of ['dish', 'guest', 'name'])
    assert.equal(new Set(trialIds.map(id => heirlooms[id][field])).size, 18)
  for (const { id } of crops) for (const index of [0, 1]) {
    assert.equal(trialIds.filter(key => trialPair(key)[index] === id).length, 2)
  }
  for (const id of trialIds) {
    const [first, next] = trialPair(id)
    assert.equal(trialResult(first, next, true), id)
    assert.deepEqual(trialOrder(id), first === 'rice' ? { crop: next } : { rotationId: id })
  }
  for (const [plots, open] of [[6, 10], [9, 12], [12, 14], [16, 14], [20, 14], [24, 18]]) {
    const groups = trialGroups({ ...farm, crops, beds: Array(plots).fill(null) }, expanded)
    assert.equal(groups.length, 9)
    assert.equal(groups.flatMap(g => g.pairs).filter(p => !p.locked).length, open)
    assert.equal(groups.find(g => g.id === 'rice').suggested.id, 'tomato')
    assert.ok(groups.every(g => !g.suggested.locked || g.pairs.every(p => p.locked)))
  }

  // 主打在两套记录间切换，初次招待日期保留。旧客户端字段不能改变实际主打。
  const roll = { id: 'scallion-lettuce', plot: 3, day: '2026-12-19', servedDay: home.day }
  const rotation = { recipes: [{ ...roll, private: true }], featured: roll.id }
  const book = { ...trial, ...menu, rotation }
  const merged = { plot: menu.plot, expanded: true, recipes: [legacy(onion), roll, legacy(tomato)], featured: roll.id }
  assert.deepEqual(summary(book), merged)
  assert.deepEqual(read(book).trial, { ...merged, previous: trial.previous })
  assert.deepEqual(summary({ ...book, rotation: { ...rotation, featured: null } }), { ...merged, featured: 'tomato' })
  assert.equal(summary({ ...trial, rotation }).featured, roll.id)
  for (const bad of [null, {}, { ...rotation, recipes: [roll, roll] },
    { ...rotation, featured: 'constructor' }, { ...rotation, featured: null },
    ...[{ id: 'lettuce-scallion' }, { id: 'rice-tomato' }, { id: 'tomato-berry' }, { id: 'scallion' },
      { plot: 7 }, { servedDay: '2026-12-18' }, { servedDay: null }].map(update => {
      const item = { ...roll, ...update }
      return { recipes: [item], featured: item.id }
    })]) {
    const data = { ...trial, rotation: bad }
    assert.throws(() => decodeFarm({ ...farm, crops, trial: data }), ApiError)
    assert.throws(() => summary(data), ApiError)
  }
  const full = { ...book, previous: Array(24).fill('goldrice'),
    rotation: { recipes: rotationIds.map(id => ({ ...roll, id, plot: 24 })), featured: 'goldrice-apple' } }
  const all = decodeFarm({ ...farm, crops, beds: Array(24).fill(null), trial: full }).trial
  assert.equal(all.recipes.length, 18)
  assert.equal(all.featured, 'goldrice-apple')
  return trial
}
