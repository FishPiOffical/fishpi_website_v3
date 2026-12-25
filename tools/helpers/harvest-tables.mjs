import assert from 'node:assert/strict'

export async function checkTables({ tablesApi, tableUtils, farm, home, handcart, decodeTown, decodeFarm, ApiError }) {
  const { tableSolution } = await import(tablesApi)
  const { servedDishes, previousDish } = await import(tableUtils)
  const progress = (tablePrep, revision = 3) => decodeFarm({ ...farm, tablePrep, revision }).tablePrep
  const prep = { story: 'swap', plots: [2, 4, 3] }
  assert.equal(decodeFarm(farm).tablePrep, undefined)
  assert.equal(progress(null), null)
  assert.deepEqual(progress({ ...prep, extra: 2 }), prep)
  assert.throws(() => progress({ story: 'swap', plots: [] }, 0), ApiError)
  for (const invalid of [{ plots: [2, 2] }, { plots: [0] }, { plots: ['1'] }, { plots: [7] }, { story: 'secret' }])
    assert.throws(() => progress({ ...prep, ...invalid }), ApiError)

  const read = (active, memories = [], state = home) => decodeTown({
    ...state, harvest: { ...handcart, tables: { active, memories } },
  }).harvest.tables
  const harvest = [1, 2, 3, 4, 5, 6].map(plot => ({ crop: 'scallion', plot }))
  const front = { guest: 'boat', courses: [[1, 2], [3, 4], [5, 6]], served: [] }
  const back = { guest: 'post', courses: [[1, 2], [4], [5, 6]], served: [] }
  const active = { story: 'swap', harvest, orders: [front, back] }
  const served = { ...front, served: [1, 3, 5] }
  const memory = { ...active, day: home.day, orders: [served, { ...back, served: [2, 4, 6] }] }
  assert.deepEqual(read(null, [], { ...home, farm: null }), { active: null, memories: [] })
  assert.deepEqual(read({ ...active, secret: 99 }).active, active)
  assert.deepEqual(read(null, [memory]).memories, [memory])
  assert.equal(servedDishes(memory, served.served), '葱油旋饼 × 3')
  assert.equal(previousDish([memory], 'boat').name, '葱油旋饼')
  assert.equal(previousDish([memory], 'herb'), undefined)
  const later = { ...memory, harvest: harvest.map(h => h.plot === 1 ? { ...h, crop: 'radish' } : h) }
  assert.equal(servedDishes(later, served.served), '白玉萝卜汤、葱油旋饼 × 2')
  assert.equal(previousDish([memory, later], 'boat').name, '白玉萝卜汤')
  const next = read({ ...active, orders: [served, back] }).active
  assert.deepEqual(tableSolution(next.orders), [2, 4, 6])
  assert.deepEqual(tableSolution(active.orders, [2]), [2, 3, 5, 1, 4, 6])
  assert.equal(tableSolution(active.orders, [2, 4]), undefined)
  assert.equal(tableSolution(next.orders, [1]), undefined)
  assert.equal(tableSolution(active.orders, [3]), undefined)
  assert.equal(tableSolution([]), undefined)
  const partial = { ...active, harvest: harvest.slice(0, 5), orders: [] }
  assert.deepEqual(read(partial).active, partial)
  assert.throws(() => read(partial, [], { ...home, farm: null }), ApiError)
  for (const invalid of [
    { story: 'taste' }, { story: 'none' }, { harvest: partial.harvest },
    { harvest: [...partial.harvest, harvest[0]] }, { harvest: [...partial.harvest, { plot: 6, crop: 'berry' }] },
    { orders: [back] }, { orders: [front, front] }, { orders: [front, { ...back, guest: 'herb' }] },
    { orders: [front, { ...back, courses: [[4], [4], [5]] }] }, { orders: [front, { ...back, courses: [[7], [4], [6]] }] },
    { orders: [{ ...served, served: [1, 4, 5] }, back] }, { orders: [{ ...served, served: [1, 3] }, back] },
    { orders: [front, memory.orders[1]] }, { orders: memory.orders },
  ]) assert.throws(() => read({ ...active, ...invalid }), ApiError)
  for (const pages of [[memory, memory], [{ ...memory, day: '2026-02-30' }], [{ ...memory, day: '2031-12-21' }],
    [{ ...memory, orders: [served, back] }], [{ ...memory, orders: [served, { ...back, served: [1, 4, 6] }] }]])
    assert.throws(() => read(null, pages), ApiError)
  const circle = [{ ...back, guest: 'herb', courses: [[2, 3], [4, 5], [1, 6]] }, front]
  assert.equal(tableSolution(circle, [3, 4]), undefined)
  assert.deepEqual(tableSolution(circle, [3]), [3, 5, 1, 2, 4, 6])
  console.log('丰收换桌六块田去重、锁席、两桌配菜、跨桌续玩和私人纪念解码通过')
}
