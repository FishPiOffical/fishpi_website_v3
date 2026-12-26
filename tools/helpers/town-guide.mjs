import assert from 'node:assert/strict'

export function checkGuide({ home, empty, decodeTown, ApiError, panelName }, paths, itinerary) {
  const { details, echo, walkType, suggestions, trace } = itinerary
  assert.equal(panelName('guide'), 'guide')
  assert.equal(decodeTown(home).guide, undefined)
  const blank = { done: [], active: null, pages: [] }
  const read = (guide, revision = 600) => decodeTown({ ...empty, guide, revision }).guide
  assert.deepEqual(read(blank, 0), blank)
  const choices = suggestions([])
  assert.deepEqual(choices.map(c => c.total), [24, 40, 40, 16])
  const done = choices.flatMap(c => c.options)
  assert.equal(new Set(done.map(stops => stops.join('/'))).size, 120)
  for (const [index, group] of choices.entries()) {
    for (const stops of group.options) {
      assert.equal(new Set(stops).size, 3)
      assert.equal(walkType(stops), index)
      const line = trace(stops)
      assert.deepEqual(line[0], paths.square)
      let position = 0
      for (const stop of stops) {
        position = line.findIndex((pt, i) => i > position && paths.distance(pt, paths.doors[stop]) < .001)
        assert.ok(position > 0)
      }
      assert.deepEqual(line.at(-1), paths.doors[stops[2]])
    }
    const remaining = suggestions(group.options.slice(0, -1))[index]
    assert.deepEqual(remaining.options, group.options.slice(-1))
    assert.equal(remaining.count, group.total - 1)
    assert.deepEqual(suggestions(done)[index].options, group.options)
  }
  const base = { page: 'foot', borrowed: true, stops: done[0] }
  const trip = { ...base, signal: 'WL', marks: [], detail: null }
  const page = { ...base, found: base.stops[2], day: home.day, detail: 1 }
  const full = { active: null, done, pages: done.slice(-6).map(stops => ({ ...page, stops, found: stops[2] })) }
  assert.deepEqual(read(full), full)
  for (const image of ['foot', 'pet', 'cart']) {
    assert.equal(new Set(details[image].map(d => d.clue)).size, 3)
    for (const borrowed of [true, false]) {
      const held = { ...trip, page: image, borrowed }
      for (const abc of ['WLB', 'WBL', 'LWB', 'LBW', 'BWL', 'BLW']) {
        for (const [step, expected] of [abc.slice(0, 2), abc[1] + abc[0], abc.slice(1) + abc[0]].entries()) {
          const signal = step === 2 ? abc : abc.slice(0, 2)
          const active = { ...held, signal, marks: [2, 0].slice(0, step) }
          const result = read({ ...blank, active }, step + 1).active
          assert.deepEqual(result, { ...active, signal: [...signal] })
          assert.equal(echo(result.signal, step), expected)
        }
      }
      for (const detail of [0, 1, 2]) {
        const active = { ...held, marks: [2, 0, 1], signal: null, detail }
        // 出发后本人的画页可以变化。借来的题面不能绑定当前收藏。
        assert.deepEqual(decodeTown({ ...home, guide: { ...blank, active } }).guide.active, active)
      }
    }
  }
  const complete = { done: [page.stops], active: null, pages: [page] }
  assert.throws(() => read(complete, 4), ApiError)
  assert.throws(() => read({ ...blank, active: trip }, 0), ApiError)
  assert.deepEqual(read({ ...blank, active: { ...trip, cuts: '201', signals: [] } }).active,
    { ...trip, signal: [...trip.signal] })
  for (const bad of [null, {}, { ...blank, active: undefined }, { ...complete, done: [] },
    { ...full, done: [...done, done[0]] }, { ...full, pages: full.pages.slice(1) },
    { ...full, pages: Array(6).fill(page) }, { ...complete, done: [done[1]] },
    ...[{ found: 'unknown' }, { found: 'delivery' }, { day: '2026-02-30' }, { day: '2099-05-01' }, { detail: '2' },
      { page: 'toString' }, { borrowed: 0 }].map(change => ({ ...complete, pages: [{ ...page, ...change }] })),
    ...[{ stops: ['home', 'farm'] }, { stops: ['home', 'farm', 'farm'] }, { stops: ['home', 'farm', 'constructor'] },
      { page: '' }, { borrowed: null }, { signal: 'W' }, { signal: 'LL' }, { signal: 'LX' }, { signal: 'BWL' },
      { signal: null }, { marks: [1, 2] }, { marks: [0, 0], signal: 'WLB' }, { marks: [3] },
      { marks: [], detail: 1 }, { marks: [2, 1, 0], detail: 1 }, { marks: [2, 1, 0], signal: null },
      { marks: [1, 2, 0], detail: -1, signal: null }].map(change => ({ ...blank, active: { ...trip, ...change } }))]) {
    assert.throws(() => read(bad), ApiError)
  }
  console.log('导游 120 条路线、两座桥、三幅画、风铃顺序、重游和无效手记校验通过')
}
