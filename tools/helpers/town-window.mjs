import assert from 'node:assert/strict'

export function checkWindow({ empty, home, decodeTown, panelName, ApiError }) {
  const blank = { active: null, letters: [], suppers: [] }
  const book = { ...home, window: blank }
  assert.equal(panelName('window'), 'window')
  assert.equal(decodeTown(empty).window, undefined)
  assert.deepEqual(decodeTown({ ...empty, window: blank }).window, blank)
  const stamp = { piece: 'stamp-home', fromDay: '2026-12-19', ribbon: 'wheat' }
  const active = { ...stamp, steps: ['farm'], sounds: ['leaves', 'wok'], miss: 'wok' }
  const letter = { ...stamp, steps: ['farm', 'market', 'pond'], day: home.day, note: 'invite' }
  const saved = decodeTown({ ...book, window: { suppers: ['supper-table-1', 'supper-takeout-3'], active, letters: [
    letter, { ...letter, piece: 'tables-swap-post', note: 'thanks' },
    { ...letter, piece: 'trail-letter-track-pet', steps: ['farm', 'valley', 'delivery'] },
    { ...letter, piece: 'supper-takeout-1', fromDay: '', steps: ['farm', 'valley', 'delivery'], note: 'thanks' },
  ] } }).window
  assert.equal(saved.active.piece.stop, 'home')
  assert.equal(saved.active.miss, 'wok')
  assert.deepEqual(saved.suppers.map(m => m.round), [1, 3])
  assert.deepEqual(saved.letters.map(l => l.piece.source), ['stamp', 'tables', 'trail', 'supper'])
  assert.equal(saved.letters[1].piece.guest, 'post')
  assert.equal(saved.letters[2].piece.pet, true)
  assert.equal(saved.letters[3].piece.round, 1)
  const bad = window => assert.throws(() => decodeTown({ ...book, window }), ApiError)
  bad(null)
  bad({ letters: [], active: null })
  bad({ ...blank, letters: [letter, letter] })
  bad({ ...blank, suppers: ['supper-table-1', 'supper-table-2'] })
  assert.throws(() => decodeTown({ ...empty, window: { ...blank, suppers: ['supper-table-2'] } }), ApiError)
  for (const patch of [{ piece: 'tables-swap-herb' }, { piece: 'trail-letter-track' }, { piece: 'stamp-unknown' },
    { piece: 'supper-table-1' }, { piece: 'supper-takeout-4' }, { ribbon: '' }, { fromDay: '2026-02-31' },
    { steps: ['farm', 'farm'] }, { sounds: ['wheel', 'wok'] }, { steps: ['farm', 'valley'], sounds: ['wok'], miss: '' },
    { miss: 'oar' }, { sounds: ['oar', 'oar'] }, { sounds: ['wheel'] }])
    bad({ ...blank, active: { ...active, ...patch } })
  for (const patch of [{ day: '2026-12-22' }, { fromDay: '' }, { note: 'other' }, { steps: ['farm', 'market'] },
    { steps: ['farm', 'valley', 'market'] }]) bad({ ...blank, letters: [{ ...letter, ...patch }] })
  console.log('窗前小展旧服务、四类回忆、岔路、落款与回信边界通过')
}
