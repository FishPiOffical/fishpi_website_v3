import assert from 'node:assert/strict'

export function checkPost({ empty, home, decodeTown, panelName, ApiError }, roads, postApi, art) {
  const { turnPart, followRoad, roadHint } = roads
  const { bySender, recipients, senderOf } = postApi
  const { neighbors, notes } = art
  const read = post => decodeTown({ ...empty, post }).post
  assert.equal(panelName('post'), 'post')
  assert.equal(decodeTown(home).post, undefined)
  const blank = { idleCar: null, active: null, letters: [] }
  assert.deepEqual(read(blank), blank)
  const idleCar = { id: 'lotus', name: '荷塘慢车', paint: '' }
  const parked = { ...home, post: { ...blank, idleCar } }
  assert.deepEqual(decodeTown(parked).post.idleCar, idleCar)
  for (const bad of [undefined, { ...idleCar, paint: null }, { ...idleCar, id: 'creek' }]) {
    assert.throws(() => decodeTown({ ...home, post: { ...blank, idleCar: bad } }), ApiError)
  }
  assert.throws(() => read({ ...blank, idleCar }), ApiError)
  assert.throws(() => decodeTown({ ...parked,
    delivery: { crop: 'scallion', name: '小葱', count: 3, total: 7, car: 'lotus', readyAt: home.serverNow },
  }), ApiError)
  const letters = []
  const texts = new Set()
  for (const [sender, ids] of Object.entries(bySender)) {
    for (const letter of ids) {
      assert.equal(senderOf(letter), sender)
      assert.ok(neighbors[recipients[letter]])
      for (const car of ['', 'creek']) {
        const n = notes[letter]
        assert.ok(n.title && n.words && n.clue)
        texts.add(car ? n.car : n.foot)
        letters.push({ letter, car, day: home.day })
      }
    }
  }
  assert.equal(texts.size, 18)
  assert.equal(new Set(Object.values(recipients)).size, 9)
  assert.deepEqual(read({ ...blank, letters }).letters, letters)
  const west = { entry: 3, exit: 3, tiles: '000000' }
  const solved = { ...west, tiles: '000011' }
  const trip = { letter: 'lantern', car: '', stamps: 0, banks: [west, west], misses: [] }
  const stamped = { ...trip, stamps: 1, banks: [solved, west] }
  const ready = { ...trip, stamps: 2, banks: [solved, solved], misses: ['kite', 'sailor'] }
  // 出发后已经换车或没有车也可以继续送信。
  const drive = { entry: 1, exit: 1, tiles: '000000' }
  const byCar = { ...trip, car: 'creek', banks: [drive, drive] }
  for (const active of [trip, stamped, ready, byCar]) assert.deepEqual(read({ ...blank, active, letters }).active, active)
  for (const bad of [null, {}, { letters }, { active: null }, { active: null, letters: [...letters, letters[0]] },
    { active: null, letters: [letters[1], { ...letters[1], car: 'pickup' }] },
    ...[{ day: '2026-02-30' }, { day: '2026-12-22' }, { letter: 'toString' }, { car: null }, { car: 'c/1' }]
      .map(patch => ({ active: null, letters: [{ ...letters[0], ...patch }] }))]) {
    assert.throws(() => read(bad && { idleCar: null, ...bad }), ApiError)
  }
  for (const patch of [{ stamps: -1 }, { stamps: 1 }, { stamps: 3 }, { car: 'creek' }, { car: 1 },
    { letter: 'x' }, { misses: ['kite'] }, { banks: [] }, { banks: [west, drive] }, { banks: [solved, west] },
    { ...ready, misses: ['maker'] }, { ...ready, misses: ['kite', 'kite'] }, { ...ready, misses: ['tailor'] },
    ...[{ tiles: '00006a' }, { tiles: '00000' }, { entry: 0 }, { exit: 4 }, { entry: 1 }]
      .map(change => ({ banks: [{ ...west, ...change }, west] }))]) {
    assert.throws(() => read({ idleCar: null, active: { ...trip, ...patch }, letters: [] }), ApiError)
  }

  assert.equal(Array.from('012345', turnPart).join(''), '103452')
  assert.deepEqual(followRoad(solved), { connected: true, path: [4, 5] })
  assert.equal(followRoad({ entry: 1, exit: 3, tiles: '111111' }).connected, false)
  assert.equal(followRoad({ entry: 1, exit: 3, tiles: '143524' }).connected, false)
  assert.deepEqual(followRoad({ entry: 1, exit: 3, tiles: '143521' }), { connected: true, path: [0, 1, 3, 2, 4, 5] })
  assert.equal(roadHint({ entry: 1, exit: 3, tiles: '111111' }), undefined)
  // 两岸所有直弯组合和出入口。先枚举真实可达的组合，再验证每次只按提示转一格也能接通。
  const shapes = new Set()
  const shape = tiles => tiles.replace(/[01]/g, '0').replace(/[2-5]/g, '2')
  for (let n = 0; n < 6 ** 6; n++) {
    const tiles = n.toString(6).padStart(6, '0')
    for (let entry = 1; entry <= 3; entry++) for (let exit = 1; exit <= 3; exit++) {
      if (followRoad({ entry, exit, tiles }).connected) shapes.add(entry + '/' + exit + '/' + shape(tiles))
    }
  }
  for (let n = 0; n < 64; n++) {
    const tiles = n.toString(2).padStart(6, '0').replaceAll('1', '2')
    for (let entry = 1; entry <= 3; entry++) for (let exit = 1; exit <= 3; exit++) {
      const b = { entry, exit, tiles }
      let spins = 0
      while (roadHint(b)) {
        assert.ok(++spins <= 18)
        const { cell, turns, part } = roadHint(b)
        assert.ok(turns >= 1 && turns <= 3)
        let piece = b.tiles[cell]
        for (let j = 0; j < turns; j++) piece = turnPart(piece)
        assert.equal(part, piece)
        b.tiles = b.tiles.slice(0, cell) + turnPart(b.tiles[cell]) + b.tiles.slice(cell + 1)
      }
      assert.equal(followRoad(b).connected, shapes.has(entry + '/' + exit + '/' + tiles))
    }
  }
  console.log('两岸通邮 18 封回信、两岸续玩、错误存档与 576 种路块及出入口组合通过')
}
