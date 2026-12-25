import assert from 'node:assert/strict'

export function checkSeedFair({ farm, decodeFarm, fairApi, ApiError }) {
  const { seedPlots, seedCounts, seedChoices, seedCost } = fairApi
  const crops = farm.crops.map((c, i) => ({ ...c, buy: [1, 2, 3, 5, 8, 12, 16, 24, 28][i] }))
  const counts = { radish: 2, scallion: 2, lettuce: 2 }
  const sample = seedPlots(counts)
  assert.deepEqual(sample, ['scallion', 'lettuce', 'radish', 'scallion', 'lettuce', 'radish'])
  assert.deepEqual(seedCounts(sample), counts)
  assert.deepEqual(seedPlots({ rice: 3, lettuce: 1, radish: 2 }), ['lettuce', 'radish', 'rice', 'radish', 'rice', 'rice'])
  assert.deepEqual(seedChoices('rice').map(item => item.crop), ['scallion', 'tomato'])
  assert.deepEqual(seedChoices('tomato').map(item => item.crop), ['wheat'])
  assert.deepEqual(seedChoices('wheat').map(item => item.crop), ['radish'])
  const rotated = ['scallion', 'lettuce', 'scallion', 'scallion', 'lettuce', 'scallion']
  assert.equal(seedCost(crops, rotated), 8)
  assert.equal(seedCost(crops, rotated, 1, 5), 5)
  const run = { source: 'village', plots: sample, floor: 5, budget: 5, rotated }
  const first = { sample, number: 1, total: 380, active: null, pages: [], seals: [] }
  const page = { day: '2024-02-29', plots: rotated, cost: 5, gold: true, top: 1, bottom: 5 }
  const seals = [{ crop: 'scallion', gold: true }]
  const read = (fields, extras) => decodeFarm({ ...farm, crops, seedFair: { ...first, ...fields }, ...extras }).seedFair
  assert.equal(decodeFarm(farm).seedFair, undefined)
  assert.deepEqual(read({}), first)
  assert.deepEqual(read({ active: run }).active, { ...run, expired: false })
  assert.equal(read({ active: { ...run, source: 'own', rotated: null, budget: null } }).active.rotated, null)
  assert.deepEqual(read({ active: { source: 'friend', expired: true } }).active, { source: 'friend', expired: true })
  const saved = read({ pages: [{ ...page, ownerId: '1', issue: 'old' }], seals, active: { ...run, source: 'friend', name: '朋友' } })
  assert.deepEqual(saved.pages, [page])
  assert.equal(saved.active.name, undefined)
  assert.throws(() => read({ active: run }, { revision: 0 }), ApiError)
  for (const patch of [
    { number: 0 }, { number: 381 }, { total: '380' }, { sample: sample.slice(1) },
    { sample: [...sample].reverse() }, { sample: Array(6).fill('rice') },
    { sample: Array(6).fill('berry') }, { seals }, { pages: [page] }, { pages: [page], seals: [...seals, ...seals] },
    { seals, pages: Array(7).fill(page) }, { active: { ...run, source: 'friend', expired: true } },
    { active: { source: 'own', expired: true } }, { active: { ...run, source: 'friend', floor: 6 } },
    { active: { ...run, budget: 6 } }, { active: { ...run, rotated: null } },
    { active: { ...run, rotated: sample } }, { active: { ...run, rotated: rotated.with(0, 'scallion').with(2, 'tomato') } },
    { active: { ...run, rotated: rotated.with(2, 'radish'), budget: 6 } },
  ]) assert.throws(() => read(patch), ApiError)
  for (const patch of [
    { day: '2026-02-29' }, { day: '2999-06-10' }, { top: 2, cost: 4 }, { top: 1, bottom: 6, cost: 6 },
    { bottom: 7 }, { cost: 6 }, { plots: sample }, { gold: 1 },
  ]) assert.throws(() => read({ pages: [{ ...page, ...patch }], seals }), ApiError)
  console.log('邻里种子会的摆盘、轮作、留种、收回和手记校验通过')
}
