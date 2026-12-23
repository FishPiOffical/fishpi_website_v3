import assert from 'node:assert/strict'
import { moduleFrom } from './cultivation-ui-fixture.mjs'

export async function checkPlanting(farm, decodeFarm, mixApi, ApiError) {
  const mixed = await moduleFrom('src/components/farm/mix.ts')
  const { bestSale, forecast, placement } = await import(mixed)
  const { conditions, suggestions } = await import(await moduleFrom('src/components/farm/supper.ts', {
    './mix': mixed, '@/api/v3-farm-mix': mixApi,
  }))
  const minutes = [10, 30, 60, 120, 240, 480, 720, 1440, 720]
  const buy = [1, 2, 3, 5, 8, 12, 16, 24, 28], sell = [2, 4, 6, 10, 16, 25, 33, 52, 48]
  const crops = farm.crops.map((crop, i) => ({ ...crop, minutes: minutes[i], buy: buy[i], sell: sell[i],
    plots: [6, 6, 6, 6, 6, 6, 9, 12, 24][i], seeds: i ? 6 : 12 }))
  const plans = [{ scallion: 1, rice: 2 }, null, null]
  const supper = { journey: null, opened: {}, display: null }
  const mix = { plans, supper }
  const now = farm.serverNow
  const small = { ...farm, crops, weather: 'sun', nextDay: now + 12 * 3600000, mix }
  assert.deepEqual(decodeFarm(small).mix, mix)
  assert.equal(decodeFarm(farm).mix, undefined)
  const batch = { scallion: 2, lettuce: 2, radish: 2 }
  const pending = { counts: batch, plots: [1], plantedAt: now }
  const journey = { route: 'takeout', rounds: [], pending }
  const read = journey => decodeFarm({ ...small, mix: { plans, supper: { ...supper, journey } } })
  assert.equal(read(journey).mix.supper.journey.pending.changed, false)
  assert.equal(read({ ...journey, pending: { ...pending, plots: [2] } }).mix.supper.journey.pending.changed, true)
  for (const invalid of [null, { plans: [], supper }, ...[{}, { rice: 0 }, { rice: 5, wheat: 2 }, { berry: 1 }, { rice: '1' },
    { rice: 1.5 }, { notACrop: 1 }, { constructor: 1 }].map(p => ({ plans: [p, null, null], supper })),
    { plans, supper: { ...supper, display: 'table' } }, { plans, supper: { ...supper, opened: { other: {} } } }]) {
    assert.throws(() => decodeFarm({ ...small, mix: invalid }), ApiError)
  }
  for (const bad of [{ route: 'lost' }, { pending: null }, { rounds: [batch, batch, batch] }, { rounds: [{ rice: 9 }] },
    { pending: { ...pending, plots: [1, 1] } }, { pending: { ...pending, plantedAt: now + 1 } }]) {
    assert.throws(() => read({ ...journey, ...bad }), ApiError)
  }
  const state = decodeFarm(small)
  assert.deepEqual(placement(state, { rice: 2, lettuce: 1 }), { 2: 'lettuce', 3: 'rice', 4: 'rice' })
  assert.deepEqual(placement(state, batch), {})
  const full = decodeFarm({ ...small, beds: Array(24).fill(null), waterPercent: 15 })
  const rice = forecast(full, { rice: 24 }, now)
  assert.deepEqual([rice.cost, rice.income, rice.leftover, rice.shortage, rice.delay], [288, 350, 10, 216, 408 * 60000])
  const split = forecast(full, { rice: 12, radish: 6, lettuce: 6 }, now)
  assert.deepEqual([split.cost, split.income, split.leftover, split.missing], [174, 360, 0, { rice: 6 }])
  const tight = { ...state, nextDay: now + 3600000, sales: 355, tomorrow: 'rain' }
  const before = forecast(tight, { lettuce: 3 }, now)
  assert.deepEqual([before.quota, before.income, before.leftover, before.tomorrow], [5, 4, 2, false])
  const after = forecast(tight, { rice: 6 }, now)
  assert.deepEqual([after.quota, after.income, after.tomorrow, after.delay], [360, 150, true, 432 * 60000])
  assert.equal(forecast(tight, { radish: 1 }, now).tomorrow, true)
  assert.equal(forecast({ ...state, weather: 'rain' }, batch, now).delay, 54 * 60000)
  assert.deepEqual(bestSale([{ sell: 6 }, { sell: 4 }, { sell: 4 }], 8), { income: 8, leftover: 1 })
  assert.deepEqual(bestSale([{ sell: 6 }, { sell: 2 }, { sell: 4 }], 6), { income: 6, leftover: 1 })
  assert.deepEqual(bestSale([{ sell: 2 }], 0), { income: 0, leftover: 1 })

  for (const route of ['takeout', 'table']) {
    let count = 0
    const start = suggestions(route, [], crops)
    assert.equal(start.length, 6)
    for (const a of start) {
      const next = suggestions(route, [a], crops)
      assert.equal(next.length, route === 'takeout' ? 3 : 9)
      for (const b of next) {
        const left = crops.map(c => ({ ...c, seeds: c.seeds - (a[c.id] ?? 0) - (b[c.id] ?? 0) }))
        const final = suggestions(route, [a, b], left)
        assert.ok(final.length)
        assert.equal(forecast({ ...state, crops: left }, final[0], now).shortage, 0)
        for (const c of final) {
          assert.ok(conditions(route, [a, b], c, crops).every(test => test.met))
          if (left.every(item => item.seeds >= (c[item.id] ?? 0))) count++
        }
      }
    }
    assert.equal(count, route === 'takeout' ? 129 : 150)
  }
  console.log('混种解码、空地排序、收购估算、自动浇水、跨日和渡口两条路线的赠种解法通过')
}
