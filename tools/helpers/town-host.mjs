import assert from 'node:assert/strict'

export function checkHost({ home, empty, decodeTown, ApiError, panelName }, { readHost }) {
  assert.equal(panelName('host'), 'host')
  assert.equal(decodeTown(home).host, undefined)
  const read = (host, revision = 100) => decodeTown({ ...empty, host, revision }).host
  const blank = { known: [], active: null, pages: [] }
  assert.deepEqual(read(blank, 0), blank)
  const day = empty.day
  const known = ['boat', 'post', 'herb']
  // 独立列出服务端的四种请帖。穷举所有配菜和出餐次序，避免界面把座次和出餐次序混在一起。
  const hot = ['soup', 'kelp-pot'], dry = ['bread', 'pepper-skewer'], light = ['cake', 'clear-cup']
  const meals = [...hot, ...dry, ...light]
  const trios = list => list.flatMap(a => list.flatMap(b => list.map(c => [a, b, c])))
  const pages = []
  for (const [group, seats, earlier, later] of [
    ['street', [hot, dry, light], 'boat', 'post'],
    ['boat', [dry, light, hot], 'boat', 'herb'],
    ['post', [light, hot, dry], 'post', 'boat'],
    ['herb', [dry, hot, light], 'herb', 'post'],
  ]) {
    const menus = []
    const active = (menu, order = null) => readHost({ ...blank, known, active: { group, menu, order } }, day, 3).active
    for (const menu of trios(meals)) {
      const options = menu.map((dish, i) => seats[i].indexOf(dish))
      if (options.includes(-1) || new Set(options).size === 1) {
        assert.throws(() => active(menu), ApiError)
        continue
      }
      assert.deepEqual(active(menu), { group, menu, order: null })
      menus.push(menu)
    }
    assert.equal(menus.length, 6)
    const visitors = []
    for (const order of trios(known)) {
      if (new Set(order).size !== 3 || order.indexOf(earlier) > order.indexOf(later)) {
        assert.throws(() => active(menus[0], order), ApiError)
        continue
      }
      const guest = order[1]
      visitors.push(guest)
      for (const menu of menus) {
        assert.deepEqual(active(menu, order), { group, menu, order })
        const seat = known.indexOf(guest)
        for (const dish of meals) {
          const page = { group, menu, order, guest, dish, day }
          const check = () => readHost({ ...blank, known, pages: [page] }, day, 4).pages[0]
          if (seats[seat].includes(dish) && menu[seat] !== dish) {
            assert.deepEqual(check(), page)
            if (menu === menus[0]) pages.push(page)
          } else assert.throws(check, ApiError)
        }
      }
    }
    assert.deepEqual(new Set(visitors), new Set(known))
  }
  const full = { ...blank, known, pages }
  assert.equal(pages.length, 12)
  assert.deepEqual(read(full, 48), full)
  assert.throws(() => read(full, 47), ApiError)
  const page = pages[0]
  const { group, menu, order } = page
  const start = { group, menu: null, order: null }
  for (const [index, active] of [start, { ...start, menu }, { group, menu, order }].entries()) {
    const host = { ...full, active }
    assert.deepEqual(read(host, 49 + index), host)
    assert.throws(() => read(host, 48 + index), ApiError)
  }
  const result = { ...blank, pages: [page] }
  assert.deepEqual(read({ ...result, private: true, pages: [{ ...page, private: true }] }), result)
  for (const host of [
    null, {}, { ...blank, known: null }, { ...blank, pages: null }, { ...blank, active: undefined },
    ...[['post', 'boat'], ['boat', 'boat'], ['street'], ['stranger']].map(known => ({ ...blank, known })),
    ...[{ group: 'boat' }, { group: 'guest' }, { menu: menu.slice(1) }, { menu: [...menu, menu[0]] },
      { order }, { menu, order: order.slice(1) }, { menu, order: [...order, order[0]] },
      { menu: ['soup', 'pepper-skewer', 'unknown'] }].map(patch => ({ ...blank, active: { ...start, ...patch } })),
    ...[{ day: '2026-02-29' }, { day: '2999-01-01' }, { order: null }, { menu: null }, { guest: order[0] },
      { guest: order[2] }, { dish: 'unknown' }].map(patch => ({ ...blank, pages: [{ ...page, ...patch }] })),
    { ...blank, pages: [pages[3]] }, { ...blank, pages: [page, page] },
    { ...blank, pages: [page, { ...pages[1], day: '2001-01-01' }] }, { ...full, pages: [...pages, page] },
  ]) assert.throws(() => read(host), ApiError)
}
