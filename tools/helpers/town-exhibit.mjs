import assert from 'node:assert/strict'

// 第一版题码已经可以离开账号单独保存。按原目录顺序核对，不能让新旧题卡指向不同的题。
const items = ['pinwheel', 'basket', 'bamboo', 'boat', 'mail', 'bowl']
const covers = ['snow', 'lamp', 'pine']
const signs = { home: 'pinwheel', farm: 'basket', valley: 'bamboo', pond: 'boat', delivery: 'mail', market: 'bowl' }
const scenes = {
  supper: ['pond', 'sow reap open'], trail: ['pond', 'ask search return'],
  tables: ['market', 'reap seat serve'], window: ['home', 'show listen send'],
  seeds: ['farm', 'pick rotate save'], post: ['delivery', 'collect cross deliver'],
  shift: ['market', 'choose pass serve'], lights: ['pond', 'color arrange light'],
  shop: ['farm', 'order solve change'], guide: ['valley', 'plan ring find'],
  host: ['market', 'invite menu welcome'], album: ['home', 'select decorate bind'],
}

// 每个首位有 5 × 4 种后续，每个次位再选 4 种末位。不取生成器的排列或题码表。
const layouts = Array.from({ length: 120 }, (_, i) => {
  const left = [...items]
  const [a] = left.splice(Math.floor(i / 20), 1)
  const [b] = left.splice(Math.floor(i % 20 / 4), 1)
  return [a, b, left[i % 4]]
})

// 从玩家能看到的文字辨认物件。谜面和提示必须分别指向同一件物品。
const words = {
  pinwheel: [/彩纸.*转/, /木棍/], basket: [/刚摘.*鲜红翠绿/, /藤条/],
  bamboo: [/空竹/, /竹管/], boat: [/暖光.*水流/, /船.*灯/],
  mail: [/红蜡.*问候/, /折好.*纸/], bowl: [/热气.*葱香/, /勺子/],
}

function solve({ rule, letters, items: shown }, curios) {
  assert.equal(new Set(shown).size, 3)
  const names = new Map()
  for (const [i, id] of shown.entries()) {
    const { line, hint } = curios[id]
    const matches = items.filter(item => words[item][0].test(line))
    assert.deepEqual(matches, [id])
    assert.deepEqual(items.filter(item => words[item][1].test(hint)), matches)
    names.set(letters[i], matches[0])
  }
  let accepts
  if (rule === '按左、中、右的顺序找齐三件摆件。') {
    assert.deepEqual(letters, ['左', '中', '右'])
    accepts = at => at('左') === 0 && at('中') === 1 && at('右') === 2
  } else {
    assert.deepEqual(letters, ['甲', '乙', '丙'])
    const lamp = /^([甲乙丙])紧挨着([甲乙丙])的左边，([甲乙丙])在([甲乙丙])左边。$/.exec(rule)
    const pine = /^([甲乙丙])和([甲乙丙])不能挨着，([甲乙丙])在([甲乙丙])左边。$/.exec(rule)
    assert.ok(lamp || pine, rule)
    const [, a, b, c, d] = lamp ?? pine
    accepts = at => (lamp ? at(a) + 1 === at(b) : Math.abs(at(a) - at(b)) > 1) && at(c) < at(d)
  }
  return layouts.filter(row => row.every(id => shown.includes(id)) && accepts(letter => row.indexOf(names.get(letter))))
}

function checkRiddles({ curios, frames, clues, arrangement, riddleCode, readCode, riddlePath, riddleLink }, decodeEdition) {
  assert.deepEqual(Object.keys(curios), items)
  assert.deepEqual(Object.keys(frames), covers)
  assert.equal(new Set(items.map(id => curios[id].name)).size, 6)
  assert.equal(new Set(covers.map(id => frames[id].subject)).size, 3)
  const codes = new Set()
  for (const cover of covers) for (const question of layouts) {
    const puzzle = { cover, question }
    const edition = decodeEdition(puzzle)
    assert.deepEqual(arrangement(question), question)
    const code = riddleCode(edition)
    const serial = String(codes.size + 1).padStart(3, '0')
    const digit = (+serial[0] + 3 * serial[1] + 7 * serial[2]) % 10
    assert.equal(code, 'XZ-' + serial + digit)
    codes.add(code)
    assert.equal(riddlePath(edition), '/town/riddle#' + code)
    for (const host of ['https://fishpi.cn', 'https://new.fishpi.cn']) {
      assert.equal(riddleLink(host, edition), 'https://new.fishpi.cn/town/riddle#' + code)
    }
    assert.equal(riddleLink('http://127.0.0.1:5173', edition), 'http://127.0.0.1:5173/town/riddle#' + code)
    const publicCard = readCode(code)
    assert.deepEqual(publicCard, puzzle)
    assert.deepEqual(readCode(code.slice(3)), puzzle)
    assert.deepEqual(readCode(' xz ' + code.slice(3) + ' '), puzzle)
    const card = clues(publicCard)
    assert.deepEqual(solve(card, curios), [question], code)
    assert.deepEqual(clues(edition), card)
    assert.deepEqual(Object.keys(card).sort(), ['items', 'letters', 'rule'])
    // 题码重新打开后不共享可变答案。任一位数字错抄成另一个数字都必须被拒绝。
    publicCard.question.reverse()
    assert.deepEqual(readCode(code), puzzle)
    for (let i = 3; i < code.length; i++) for (const n of '0123456789') {
      if (code[i] !== n) assert.equal(readCode(code.slice(0, i) + n + code.slice(i + 1)), undefined, code)
    }
  }
  assert.equal(codes.size, 360)
  for (let i = 0; i < 10000; i++) {
    const code = 'XZ-' + String(i).padStart(4, '0')
    assert.equal(!!readCode(code), codes.has(code), code)
  }
  const first = 'XZ-0017'
  assert.deepEqual(readCode(' '.repeat(25) + first), readCode('xz0017'))
  for (const input of ['', 'XZ-001', 'XZ-00017', 'XZ-００１７', 'X2-0017', 'XZ--0017', 'XZ-0017?user=1',
    '/town/riddle#XZ-0017', ' '.repeat(26) + first]) assert.equal(readCode(input), undefined)
  for (const question of [[], items.slice(0, 2), items.slice(0, 4), ['basket', 'boat', 'basket']]) {
    assert.equal(arrangement(question), undefined)
    assert.throws(() => riddleCode({ cover: 'snow', question }))
  }
  assert.throws(() => riddleCode({ cover: 'constructor', question: layouts[0] }))
  assert.throws(() => riddleCode({ cover: 'pine', question: ['unknown', 'mail', 'boat'] }))
}

export function checkExhibit({ home, empty, decodeTown, panelName, ApiError }, exhibitApi, riddle, story) {
  const { farmPieces, pondPieces, readExhibit } = exhibitApi
  assert.equal(panelName('exhibit'), 'exhibit')
  assert.equal(decodeTown(home).exhibit, undefined)
  assert.equal(readExhibit(undefined, empty.day, 0), undefined)
  assert.deepEqual(farmPieces, ['supper', 'tables', 'seeds', 'shop'])
  assert.deepEqual(pondPieces, ['trail', 'lights'])
  const blank = { choices: [], active: null, edition: null }
  const read = (exhibit, revision = 100) => decodeTown({ ...home, exhibit, revision }).exhibit
  assert.deepEqual(decodeTown({ ...empty, exhibit: blank }).exhibit, blank)
  const day = '2024-02-29'
  const memories = [
    ...Object.keys(signs).map(stop => ({ piece: 'stamp-' + stop, stop, day })),
    ...Object.entries(scenes).map(([piece, [stop]]) => ({ piece, stop, day: piece === 'supper' ? null : day })),
  ]
  const choices = memories.filter(m => !pondPieces.includes(m.piece))
  assert.equal(choices.length, 16)
  assert.deepEqual(read({ ...blank, choices }).choices, choices)
  const saved = { cover: 'snow', question: layouts[0], edition: 2, boundDay: home.day }
  const labels = new Set()
  for (const memory of memories) {
    const { piece, stop } = memory
    const scene = story.story(piece)
    assert.deepEqual(scene.steps, (scenes[piece]?.[1] ?? 'walk arrive stamp').split(' '))
    assert.equal(new Set(scene.phrases).size, 3)
    assert.ok(scene.name && scene.season && scene.text && scene.ending)
    assert.equal(story.signFor(memory), signs[stop])
    labels.add(story.labelFor(memory))
    // 选件锁定后，当前候选可能已换页。两种池塘回忆只允许出现在草稿和定稿里。
    const edition = { ...memory, ...saved }
    if (pondPieces.includes(piece)) assert.throws(() => read({ ...blank, choices: [memory] }), ApiError)
    for (const revisited of [false, true]) {
      const book = { ...blank, active: { ...memory, revisited }, edition }
      const minimum = 3 * edition.edition + (revisited ? 2 : 1)
      assert.deepEqual(read(book, minimum), book)
      assert.throws(() => read(book, minimum - 1), ApiError)
    }
    for (const other of Object.keys(signs)) {
      const test = { ...blank, active: { ...memory, stop: other, revisited: false } }
      if (stop === other || piece === 'guide') assert.deepEqual(read(test, 1), test)
      else assert.throws(() => read(test), ApiError)
    }
  }
  assert.equal(labels.size, 18)
  const memory = memories[0]
  const active = { ...memory, revisited: true }
  const edition = { ...memory, ...saved }
  const hidden = { userId: 'private', petName: 'private', peer: 'private', guest: 'private', steps: ['hidden'] }
  assert.deepEqual(read({ ...hidden, choices: [{ ...memory, ...hidden }], active: { ...active, ...hidden },
    edition: { ...edition, ...hidden } }), { choices: [memory], active, edition })
  assert.throws(() => read({ ...blank, edition }, 5), ApiError)
  assert.throws(() => read({ ...blank, active }, 1), ApiError)
  for (const patch of [{ piece: 'stamp' }, { piece: 'toString' }, { piece: 'stamp-pond' }, { stop: 'constructor' },
    { day: null }, { day: '2025-02-29' }, { day: '2099-01-01' }, { day: '' }, { piece: 'supper', stop: 'pond' }]) {
    assert.throws(() => read({ ...blank, choices: [{ ...memory, ...patch }] }), ApiError)
    assert.throws(() => read({ ...blank, active: { ...active, ...patch } }), ApiError)
    assert.throws(() => read({ ...blank, edition: { ...edition, ...patch } }), ApiError)
  }
  for (const bad of [null, {}, [], { ...blank, active: undefined }, { ...blank, edition: undefined },
    ...[null, [null], [memory, memory], [...choices, memory]].map(choices => ({ ...blank, choices })),
    ...[undefined, 1, 'true', null].map(revisited => ({ ...blank, active: { ...active, revisited } })),
    ...[{ cover: 'ice' }, { cover: 'constructor' }, { edition: 0 }, { edition: 1.5 }, { edition: '1' },
      { boundDay: '2024-02-28' }, { boundDay: '2026-02-30' }, { boundDay: '2099-01-01' },
      ...[null, items.slice(0, 2), items.slice(0, 4), ['boat', 'mail', 'boat'], ['boat', 1, 'mail'],
        ['boat', 'mail', 'constructor']].map(question => ({ question }))].map(change => ({ ...blank, edition: { ...edition, ...change } })),
  ]) assert.throws(() => read(bad), ApiError)
  checkRiddles(riddle, puzzle => readExhibit({ ...blank, edition: { ...edition, ...puzzle } }, home.day, 6).edition)
  console.log('三年小展 18 件来源、冻结与改版、360 道留题唯一解、题码容错和匿名投影校验通过')
}
