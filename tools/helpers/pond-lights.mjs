import assert from 'node:assert/strict'

export async function checkLights({ lightsApi, pondState, decodePond, decodePondFriends, page, friend }) {
  const { affected, allLit, lightSolution, pressLight } = await import(lightsApi)
  const active = { pattern: 'snake', color: 'sun', initial: '11001001' }
  const memory = { pattern: 'ring', color: 'mix', contributed: true, at: pondState.serverNow }
  const lights = { active, pages: [memory] }
  const read = patch => decodePond({ ...pondState, lights: { ...lights, ...patch } }).lights
  assert.equal(decodePond(pondState).lights, undefined)
  assert.deepEqual(read({}), lights)
  assert.deepEqual(read({ active: null, pages: [] }), { active: null, pages: [] })
  assert.deepEqual(read({ turns: 3, pages: [{ ...memory, peerId: '2' }] }), lights)
  assert.deepEqual(decodePondFriends({ ...page, items: [{ ...friend, lights }] }, 1, friend.id), page)
  assert.throws(() => decodePond({ ...pondState, lights: null }))
  for (const delta of [{ active: {} }, { pages: null }, { pages: [memory, memory] }, { pages: [{ ...memory, at: 0 }] },
    { pages: [{ ...memory, at: Number.MAX_SAFE_INTEGER }] }, { pages: [{ ...memory, at: Date.parse('9999-12-31T16:00:00Z') }] },
    { pages: [{ ...memory, contributed: 0 }] }, { pages: [{ ...memory, pattern: 'bad' }] }]) {
    assert.throws(() => read(delta))
  }
  for (const delta of [{ color: 'fake' }, { pattern: 'cross' }, { initial: allLit }, { initial: '00000000' },
    { initial: '1100100x' }, { initial: '110010011' }, { initial: '00111111' }, { initial: 11001001 }]) {
    assert.throws(() => read({ active: { ...active, ...delta } }))
  }
  // 对照屏幕编号 1 到 8 的绳结，独立验证所有开局与提示。提示必须确实让最短解少一步。
  for (const [pattern, vertical, min, count] of [['snake', [4], 2, 28], ['ring', [1, 4], 3, 56], ['grid', [1, 2, 3, 4], 4, 69]]) {
    const reached = new Map()
    for (let i = 0; i < 256; i++) {
      const mask = i.toString(2).padStart(8, '0')
      const lamps = Array(8).fill(1)
      const taps = [...mask].filter(n => n === '1').length
      for (let n = 0; n < 8; n++) {
        if (mask[n] === '0') continue
        const column = n % 4 + 1
        const near = [n]
        if (column > 1) near.push(n - 1)
        if (column < 4) near.push(n + 1)
        if (vertical.includes(column)) near.push(n < 4 ? n + 4 : n - 4)
        assert.deepEqual(affected(pattern, n), near)
        for (const index of near) lamps[index] ^= 1
      }
      const layout = lamps.join('')
      reached.set(layout, Math.min(reached.get(layout) ?? 9, taps))
    }
    let accepted = 0
    for (let i = 0; i < 256; i++) {
      const initial = i.toString(2).padStart(8, '0')
      const solution = lightSolution(pattern, initial)
      assert.equal(solution?.length, reached.get(initial))
      if (i === 0 || solution?.length !== min) {
        assert.throws(() => read({ active: { ...active, pattern, initial } }))
        continue
      }
      accepted++
      assert.equal(read({ active: { ...active, pattern, initial } }).active.initial, initial)
      let current = initial
      for (let steps = min; steps > 0; steps--) {
        const hint = lightSolution(pattern, current)
        assert.equal(hint.length, steps)
        current = pressLight(pattern, current, hint[0])
      }
      assert.equal(current, allLit)
    }
    assert.equal(accepted, count)
  }
  console.log('渡口点灯旧存档、私有灯册、三种灯阵和 153 个开局的最短提示通过')
}
