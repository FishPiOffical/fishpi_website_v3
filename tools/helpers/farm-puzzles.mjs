import assert from 'node:assert/strict'
import { moduleFrom } from './cultivation-ui-fixture.mjs'

export function puzzleFixture() {
  const intro = { answer: null, number: 1, completed: false }
  const start = { scallion: 2, lettuce: 2, radish: 2 }
  return {
    sources: [{ counts: start, goals: ['cost', 'land'] }], pending: [], post: null,
    practice: [
      { ...intro, start, goal: 'cost', target: 11, hint: 'radish', total: 380 },
      { ...intro, start: { scallion: 1, lettuce: 1, radish: 3, tomato: 1 }, goal: 'time', target: 60, hint: 'tomato', total: 199 },
      { ...intro, start: { scallion: 2, lettuce: 1, radish: 1, tomato: 2 }, goal: 'land', target: 5, hint: 'scallion', total: 381 },
    ],
  }
}

export async function checkPuzzles({ farm, decodeFarm, mixApi, puzzleApi, ApiError }) {
  const { getFarmChallenges, changes, measure } = await import(puzzleApi)
  const { tally, evaluate, draftTask, restoreTiles } = await import(await moduleFrom('src/components/farm/puzzle.ts', {
    '@/api/v3-farm-mix': mixApi, '@/api/v3-farm-puzzles': puzzleApi,
  }))
  const crops = farm.crops.map((c, i) => ({ ...c,
    minutes: [10,30,60,120,240,480,720,1440,720][i], plots: [6,6,6,6,6,6,9,12,24][i],
    buy: [1,2,3,5,8,12,16,24,28][i], sell: [2,4,6,10,16,25,33,52,48][i],
  }))
  const decode = puzzles => decodeFarm({ ...farm, crops, puzzles }).puzzles
  const model = puzzleFixture()
  const [cost, time, land] = model.practice
  const cheap = { scallion: 3, lettuce: 2, radish: 1 }
  const first = { scallion: 2, lettuce: 3, radish: 1 }
  const draft = { goal: 'cost', start: cost.start, answer: first, best: 10, target: 11, shared: false }
  assert.equal(decodeFarm(farm).puzzles, undefined)
  assert.equal(decode({ ...model, pending: [1, 4], post: draft }).post.shared, false)
  assert.throws(() => decode(null), ApiError)
  assert.throws(() => decode({}), ApiError)
  for (const bad of [{ pending: [0] }, { pending: [4, 4] }, { practice: [cost, time, time] },
    { sources: [{ counts: { berry: 6 }, goals: ['cost'] }] },
    { sources: [{ counts: cost.start, goals: ['time','time'] }] }, { post: { ...draft, shared: 1 } },
    { post: { ...draft, answer: null } }, { post: { ...draft, target: 10 } }, { post: { ...draft, answer: cheap } },
    { post: { ...draft, answer: { scallion: 2, lettuce: 2, radish: 1 } } }]) {
    assert.throws(() => decode({ ...model, ...bad }), ApiError)
  }
  for (const change of [{ goal: 'money' }, { number: 0 }, { number: 381 }, { target: 12 }, { hint: 'rice' },
    { completed: 'false' }, { best: 10 }, { start: { scallion: 5 } }, { start: { scallion: 6, radish: 0 } },
    { answer: cheap, best: 11 }, { answer: { ...first, carrot: 2 }, best: 10 }])
    assert.throws(() => decode({ ...model, practice: [{ ...cost, ...change }, time, land] }), ApiError)
  assert.deepEqual(measure(crops, cost.start), { cost: 12, time: 60, land: 6, kinds: 3, value: 24 })
  assert.equal(changes(cost.start, { radish: 2, lettuce: 2, scallion: 2 }), 0)
  assert.equal(changes(cost.start, cheap), 1)
  assert.equal(evaluate(crops, cost, first).valid, true)
  assert.equal(evaluate(crops, draft, first).valid, false)
  assert.equal(evaluate(crops, draft, cheap).valid, true)
  assert.equal(evaluate(crops, cost, { scallion: 4, lettuce: 1, radish: 1 }).valid, false)
  assert.equal(evaluate(crops, cost, { scallion: 1, lettuce: 2, radish: 2 }).valid, false)
  assert.equal(evaluate(crops, time, { scallion: 1, lettuce: 1, radish: 4 }).valid, true)
  assert.equal(evaluate(crops, land, { tomato: 2, lettuce: 1, radish: 1 }).valid, true)
  assert.equal(evaluate(crops, land, { tomato: 2, radish: 2 }).valid, false)
  for (const item of [cost, time, land]) assert.equal(draftTask(crops, item.start, item.goal).target, item.target)
  for (const [item, answer] of [[cost, cheap], [cost, first], [land, { tomato: 2, radish: 1, lettuce: 1 }]]) {
    const restored = restoreTiles({ ...item, answer })
    assert.equal(restored.length, 6)
    assert.deepEqual(tally(restored), answer)
    assert.equal(restored.filter((id, i) => id !== restoreTiles(item)[i]).length, changes(item.start, answer))
  }

  const peer = { ownerId: '2', name: '青禾', issue: 'db892ea0-c15d-4cf9-b57e-8edad00adca5',
    goal: 'cost', start: cost.start, target: 11, answer: null }
  const source = { page: 1, more: false, items: [{ ...peer, stock: { goldrice: 6 }, ownerAnswer: first }] }
  let current = source
  const original = globalThis.farmTransport
  try {
    globalThis.farmTransport = (path, init) => {
      assert.equal(path, '/api/v3/me/farm/challenges?p=1')
      assert.equal(init.cache, 'no-store')
      return { code: 0, data: current }
    }
    await assert.rejects(() => getFarmChallenges(0, crops), ApiError)
    assert.deepEqual((await getFarmChallenges(1, crops)).items[0], { ...peer, best: null })
    for (const bad of [{ page: 2 }, { more: true }, { items: [peer, peer] },
      { items: [{ ...peer, issue: 'fake' }] }, { items: [{ ...peer, ownerId: '0' }] },
      { items: [{ ...peer, answer: { rice: 6 } }] }]) {
      current = { ...source, ...bad }
      await assert.rejects(() => getFarmChallenges(1, crops), ApiError)
    }
  } finally {
    globalThis.farmTransport = original
  }
  console.log('街坊出题旧档、三种目标、六格复原、私题与互关题面解码通过')
}
