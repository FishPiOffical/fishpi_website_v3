import assert from 'node:assert/strict'

export function checkShift({ home, empty, decodeTown, panelName, ApiError }, rules, kitchen) {
  const { fitsClue, arrangements, nextSwap, swapPlaces } = rules
  const clue = (kind, a, b) => ({ kind, a, b })
  const first = { layout: '102', clues: [clue('with', 0, 0), clue('without', 1, 2)] }
  const last = { layout: '201', clues: [clue('left', 0, 2), clue('near', 0, 1), clue('without', 0, 1)] }
  const origin = { dish: 'clear-cup', stars: 3, role: 'cook' }
  const offer = { ...origin, ticket: '552' }
  const page = { lead: 'cook', dish: origin.dish, side: 'soup', source: origin, day: home.day, guest: 'boat' }
  const book = { offers: [offer], pages: [page], active: null, seals: [origin] }
  const active = { lead: 'listen', pick: 'boat', source: origin, first: null, board: first }
  const serve = { ...active, board: last, first: '012' }
  const read = shift => decodeTown({ ...home, shift }).shift
  assert.equal(panelName('shift'), 'shift')
  assert.equal(decodeTown(empty).shift, undefined)
  assert.deepEqual(read(book), book)
  assert.deepEqual(read({ ...book, active, offers: [] }).active, active)
  assert.deepEqual(read({ ...book, active: serve }).active, serve)
  assert.deepEqual(read({ ...book, offers: [{ ...offer, runnerName: '多余信息' }] }).offers, [offer])
  assert.equal(kitchen.combos.length, 9)
  assert.equal(new Set(kitchen.combos.map(p => p.title)).size, 9)
  for (const board of [first, last]) {
    assert.deepEqual(arrangements.filter(s => board.clues.every(c => fitsClue(s, c))), ['012'])
    for (const initial of arrangements) {
      let slots = initial
      for (let i = 0; i < 2; i++) {
        const hint = nextSwap(slots, board.clues)
        if (hint) slots = swapPlaces(slots, ...hint)
      }
      assert.equal(slots, '012')
      assert.equal(nextSwap(slots, board.clues), undefined)
    }
  }
  for (const lead of ['listen', 'cook']) {
    const names = lead === 'listen' ? kitchen.patrons : kitchen.mains
    for (const item of names) {
      for (const pass of [active, serve]) {
        const s = { ...pass, source: null, lead, pick: item.guest || item.dish }
        const game = read({ ...book, active: s }).active
        assert.equal(kitchen.setting(game).fixed[0].name, item.name)
        assert.equal(kitchen.serving(game, '120').ready.length, game.first ? 3 : 0)
        for (const rule of game.board.clues) assert.ok(!kitchen.clueText(game, rule).includes('undefined'))
      }
    }
  }
  for (const change of [
    { pages: null }, { pages: [page, page] }, { offers: [offer, offer] }, { seals: [] }, { seals: [origin, origin] },
    ...[{ stars: -1 }, { ticket: 'x' }, { ticket: null }, { ticket: '9'.repeat(20) }, { dish: 'tea' }, { role: 'guest' }]
      .map(o => ({ offers: [{ ...offer, ...o }] })),
    ...[{ day: '2026-02-31' }, { day: '2027-12-21' }, { dish: 'pepper-skewer' }, { guest: 'me' }, { side: 'sweets' }]
      .map(p => ({ pages: [{ ...page, ...p }] })),
    ...[{ lead: 'x' }, { lead: 'cook' }, { pick: 'toString' }, { pick: 'clear-cup' }, { first: '000' }, { first: '012' },
      { first: '102', board: last }, { source: { ...origin, dish: 'kelp-pot' } }, { board: { ...first, layout: '012' } },
      { board: { ...first, layout: '112' } }, { board: { ...first, clues: [first.clues[0], first.clues[0]] } },
      ...[clue('with', 0, 1), clue('with', 0, 4), clue('with', null, 0), clue('next', 0, 1)]
        .map(c => ({ board: { ...first, clues: [first.clues[0], c] } }))]
      .map(p => ({ active: { ...active, ...p } })),
  ]) assert.throws(() => read({ ...book, ...change }), ApiError)
  for (const bad of [null, {}, { offers: [], seals: [], pages: [] }]) assert.throws(() => read(bad), ApiError)
  return book
}
