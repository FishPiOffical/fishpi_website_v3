import assert from 'node:assert/strict'

// 验算用独立的四个可变格，两格招牌各占一格。不依赖客户端的提示算法。
const weights = { scallion: 1, lettuce: 2, radish: 3, tomato: 5, wheat: 8, rice: 12 }
const ids = Object.keys(weights)
const groups = [], solutions = []
for (const kinds of [3, 4, 5]) {
  for (const [index, left] of ids.entries()) {
    for (const right of ids.slice(index + 1)) {
      const ways = new Map()
      for (const a of ids) for (const b of ids) for (const c of ids) for (const d of ids) {
        const line = [left, right, a, b, c, d]
        if (new Set(line).size !== kinds) continue
        const n = line.reduce((sum, crop) => sum + weights[crop], 0)
        if (!ways.has(n)) ways.set(n, new Set())
        ways.get(n).add(line.sort().join('+'))
      }
      const totals = [...ways.keys()].filter(n => ways.get(n).size > 1).sort((a,b) => a-b)
      groups.push({ kinds, pair: [left, right], totals, done: [] })
      solutions.push(totals.map(n => ways.get(n).size))
    }
  }
}

export function shopFixture() {
  return { weights: { ...weights }, menu: structuredClone(groups), active: null, pages: [] }
}

export function checkShop({ farm, decodeFarm, ApiError }, { shopHint, sameRecipe, shopWeight }) {
  assert.equal(decodeFarm(farm).oldShop, undefined)
  const read = (fields = {}, revision = 1) => decodeFarm({ ...farm, revision, oldShop: { ...shopFixture(), ...fields } }).oldShop
  const shop = read()
  assert.equal(shop.total, 487)
  assert.deepEqual(shop.menu.map(group => group.solutionCounts), solutions)
  assert.deepEqual([3, 4, 5].map(kinds => shop.menu.filter(g => g.kinds === kinds).flatMap(g => g.totals).length), [153, 274, 60])
  assert.equal(shop.completed, 0)
  assert.equal(read({}, 0).active, null)
  const order = { kinds: 3, pair: ['scallion', 'lettuce'], total: 11 }
  const first = { scallion: 4, lettuce: 1, tomato: 1 }
  const second = { scallion: 3, lettuce: 1, radish: 2 }
  const page = { ...order, day: '2026-12-21', first, second }
  const menu = structuredClone(groups)
  menu[0].done.push(11)
  const active = { ...order, first }
  assert.deepEqual(read({ active }).active, active)
  assert.deepEqual(read({ menu, pages: [page] }).pages, [page])
  for (const fields of [{ weights: { ...weights, rice: 0 } }, { weights: { ...weights, apple: 5 } },
    { menu: [] }, { menu: groups.slice(1) }, { menu: [groups[1], ...groups.slice(1)] },
    { active: order }, { active: { ...active, first: { scallion: 2, lettuce: 2, radish: 2 } } },
    { active: { ...active, first: { scallion: 5, lettuce: 1 } } }, { active: { ...active, total: 10, first: null } },
    { active: { ...active, pair: ['lettuce', 'scallion'] } }, { active: { ...active, kinds: 4 } },
    { menu }, { pages: [page] }, { menu, pages: [{ ...page, second: first }] },
    { menu, pages: [{ ...page, day: '2026-02-30' }] }, { menu, pages: [{ ...page, second: { lettuce: 5, rice: 1 } }] }]) {
    assert.throws(() => read(fields), ApiError)
  }
  for (const broken of [{ done: [10] }, { done: [11, 11] }, { totals: [10] }, { totals: [11, 11] },
    { totals: [12, 11] }, { pair: ['scallion', 'scallion'] }, { pair: ['apple', 'rice'] }]) {
    assert.throws(() => read({ menu: [{ ...groups[0], ...broken }, ...groups.slice(1)] }), ApiError)
  }
  assert.throws(() => read({ active }, 0), ApiError)
  // 从仅有两格招牌到第一解，再从第一解开始换种，每个提示都必须可执行且最终收敛。
  for (const { kinds, pair, totals } of shop.menu) for (const total of totals) {
    const order = { kinds, pair, total }
    const draft = { [pair[0]]: 1, [pair[1]]: 1 }
    let previous = null
    for (let round = 0; round < 2; round++) {
      let n = 0
      for (;;) {
        const hint = shopHint(shop.weights, order, draft, previous)
        if (!hint) break
        assert.ok(++n <= 8)
        if (hint.remove) {
          assert.ok(draft[hint.remove] > Number(pair.includes(hint.remove)))
          if (!--draft[hint.remove]) delete draft[hint.remove]
        }
        if (hint.add) draft[hint.add] = (draft[hint.add] ?? 0) + 1
        assert.ok(Object.values(draft).reduce((sum, value) => sum + value, 0) <= 6)
      }
      assert.equal(Object.values(draft).reduce((sum, value) => sum + value, 0), 6)
      assert.equal(Object.keys(draft).length, kinds)
      assert.equal(shopWeight(shop.weights, draft), total)
      if (previous) assert.equal(sameRecipe(previous, draft), false)
      previous = { ...draft }
    }
  }
  console.log('老铺 487 单两解提示、格重、历史配比、无效目录和旧存档校验通过')
}
