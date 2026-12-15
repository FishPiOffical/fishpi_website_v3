// 评选端到端夹具。只允许本机页面和静态资源直通，所有业务、图床和订阅均在上下文内拦截。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

export const origin = 'http://127.0.0.1:5173'
const day = 86400000
const at = offset => Date.now() + offset * day
const images = ['paixiaoyu', 'yubingmiao', 'hexiaotun', 'momota']
const image = n => 'https://file.fishpi.cn/f/2026/12/14/' + n + '.webp'
const options = ['周末线上读书会', '每周一次技术分享', '一起画派派鱼', '午间音乐电台']
const candidates = ['破浪的小派', '雪里寻鱼', '一只气鼓鼓的鱼', '桃花朵朵开'].map((title, i) => ({
  title, imageUrl: image(i + 1),
  content: [
    '把六年里的小愿望装进一颗气泡，跟着鱼群去看海。\n'.repeat(50),
    '雪落在耳尖，一朵小小的浪花还在尾巴上跳舞。',
    '用圆滚滚的线条，留住每个加班后还愿意来这里打招呼的晚上。',
    '窗外的第一枝桃花开了，春天就从这里出发。',
  ][i],
}))
const state = (status, version) => ({ status, version, reason: '', appeal: '', appealResolved: false })
function contest(id, title, format, phase, description) {
  const voteFrom = { SUBMIT: 8, REVIEW: 2, VOTING: -1, VERIFY: -9, PUBLISHED: -17 }[phase]
  const poll = format === 'OPTION'
  const summary = {
    id, title, format, phase, description, groupSize: 4, maxChoices: poll ? 1 : 2, minReviews: 30,
    accountDays: 30, activeDays: 5, createdAt: at(voteFrom - 14),
    submitUntil: poll ? 0 : at(voteFrom - 3), voteFrom: at(voteFrom), voteUntil: at(voteFrom + 7),
    extensionDays: 3, extended: false, award: poll ? '' : '入选作品将获得社区限定勋章。', winners: 1,
  }
  return { contest: summary, eligible: true, myEntry: null, ballot: null, results: null }
}
function samples() {
  const events = [
    contest('1001', '摸鱼派六周年纪念勋章', 'MIXED', 'VOTING', '六年同游，一起选出你最喜欢的周年勋章。请从这组匿名作品中选出至多两件。'),
    contest('1002', '我和摸鱼派的故事', 'TEXT', 'SUBMIT', '写下一次难忘的相遇，或是让你决定留下的那个瞬间。'),
    contest('1003', '下一期社区活动由你决定', 'OPTION', 'VOTING', '这一周，想和鱼油们一起做点什么？'),
    contest('1004', '冬日摄影展', 'IMAGE', 'VERIFY', '看看大家镜头下的第一场雪。'),
    contest('1005', '最受欢迎的桌面灵宠', 'IMAGE', 'PUBLISHED', '这次选出了陪大家度过最多工作日的灵宠形象。'),
    contest('1006', '给派派鱼设计一件冬衣', 'IMAGE', 'REVIEW', '用一张图画出你心中的冬日穿搭。'),
    contest('1007', '给未来的自己寄一张明信片', 'MIXED', 'SUBMIT', '选择一张原创照片，写下你想留给明年的一句话。'),
    contest('1008', '海边的夏天', 'TEXT', 'VOTING', '从短篇作品中挑选你喜爱的夏日故事。'),
  ]
  events[2].ballot = { ...state('VOTED', 2), choices: [1], items: options.map(title => ({ title, content: '', imageUrl: '' })) }
  events[3].ballot = { ...state('VOID', 3), reason: '请核实本次投票是否由本人完成。' }
  events[4].results = {
    ranked: true, validBallots: 80,
    items: candidates.map((work, i) => ({
      ...work, content: '', authorName: 'demo' + (i + 1), supports: [60, 60, 29, 0][i], reviews: 80,
      rank: [1, 1, 3, 4][i], winner: i < 2,
    })),
  }
  events[1].showcase = []
  events[5].showcase = candidates.map(work => ({ ...work, content: '' }))
  events[6].showcase = [...candidates, { ...candidates[1], title: '风中的海螺' }]
  events[6].eligible = false
  events[7].eligible = false
  return events
}

export async function installContests(context, signedIn = true) {
  const data = samples()
  let user = signedIn ? '111' : null
  const writes = [], reads = [], errors = []
  const fixture = {
    data, writes, reads, errors, loseNextBallot: false, failRead: false,
    failNextDetail: null, reviewNextEdit: false,
  }
  const headers = {
    'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,idempotency-key',
  }
  await context.routeWebSocket(/.*/, socket => socket.onMessage(() => {}))
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    const ok = data => route.fulfill({ headers, json: { code: 0, data } })
    const fail = (status, code) => route.fulfill({ headers, status, json: { code, msg: code } })
    try {
      if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
      if (url.origin === 'https://file.fishpi.cn' && req.method() === 'GET') {
        const index = images.findIndex((_, i) => url.pathname === new URL(image(i + 1)).pathname)
        if (index < 0) return route.abort()
        return route.fulfill({ headers, contentType: 'image/webp', body: readFileSync(new URL('../../public/images/pets/' + images[index] + '.webp', import.meta.url)) })
      }
      if (url.origin === origin && path === '/rhypic-upload/api/v1/files') {
        assert.equal(req.method(), 'POST')
        assert.equal(req.headers().authorization, 'Bearer upload-fixture')
        assert.equal(req.headers().cookie, undefined)
        return ok({ succMap: { 'upload-1.webp': image(1).replace('/f/', '/demo/files/') }, errFiles: [] })
      }
      if (!path.startsWith('/api/v3/')) {
        if (url.origin === origin && req.method() === 'GET' &&
          (req.isNavigationRequest() ? path === '/vote' : /^\/(src|node_modules|@vite|@id|@fs|images|assets|fonts)\/|^\/logo(-data\.json|\.png)$/.test(path))) return route.continue()
        return route.abort()
      }
      switch (path) {
        case '/api/v3/auth/refresh': return user ? ok({ accessToken: 'fixture-' + user }) : fail(401, 'unauthorized')
        case '/api/v3/auth/login':
          user = req.postDataJSON().nameOrEmail
          assert.equal(user, '222')
          return ok({ accessToken: 'fixture-' + user })
        case '/api/v3/auth/logout': user = null; return ok({})
        case '/api/v3/auth/session': return ok({ linked: true, revision: null, userId: user })
        case '/api/v3/me': return ok({ id: user, userName: 'demo' + user, userNickname: '小满', userAvatarURL: '', userPoint: 20, needBindPhone: false })
        case '/api/v3/me/membership': return ok({ active: false })
        case '/api/v3/uploads/tickets': return ok({ ticket: 'upload-fixture', tokenType: 'Bearer', fieldName: 'file', uploadURL: 'https://pic.fishpi.cn/api/v1/files' })
      }
      if (!path.startsWith('/api/v3/contests')) return ok({ list: [], pagination: { p: 1, size: 20, total: 0, pageCount: 0 } })
      assert.ok(user)
      assert.equal(req.headers().authorization, 'Bearer fixture-' + user)
      assert.equal(req.headers().cookie, undefined)
      if (path === '/api/v3/contests') {
        assert.equal(req.method(), 'GET')
        if (fixture.failRead) {
          fixture.failRead = false
          return fail(503, 'unavailable')
        }
        const phase = url.searchParams.get('phase') ?? 'ALL', p = Number(url.searchParams.get('p') ?? 1)
        const rows = data.map(row => row.contest).filter(row => phase === 'ALL' || row.phase === phase)
        return ok({ list: rows.slice((p - 1) * 20, p * 20), pagination: { p, size: 20, total: rows.length, pageCount: Math.ceil(rows.length / 20) } })
      }
      const [, id, action] = path.match(/^\/api\/v3\/contests\/(\d+)(?:\/(entry|draw|ballot|appeal))?$/) || []
      const detail = data.find(row => row.contest.id === id)
      if (!detail) return fail(404, 'not_found')
      if (!action) {
        assert.equal(req.method(), 'GET')
        reads.push({ id, user })
        if (fixture.failNextDetail === id) {
          fixture.failNextDetail = null
          return fail(503, 'unavailable')
        }
        return ok(user === '111' ? detail : { ...detail, myEntry: null, ballot: null, eligible: false })
      }
      assert.equal(req.method(), 'POST')
      const key = req.headers()['idempotency-key'], body = req.postDataJSON()
      assert.ok(key)
      const write = { id, action, key, body }
      const previous = writes.find(w => w.key === key)
      writes.push(write)
      if (previous) {
        assert.deepEqual(previous, write)
        return ok({ id })
      }
      if (action === 'draw') {
        assert.deepEqual(body, {})
        assert.equal(detail.ballot, null)
        detail.ballot = { ...state('DRAWN', 1), choices: [], items: candidates }
      } else if (action === 'ballot') {
        const { ballot, contest } = detail
        assert.deepEqual(Object.keys(body).sort(), ['choices', 'version'])
        assert.equal(body.version, ballot.version)
        assert.ok(body.choices.length <= contest.maxChoices && new Set(body.choices).size === body.choices.length)
        assert.ok(body.choices.every(n => Number.isInteger(n) && n >= 0 && n < ballot.items.length))
        Object.assign(ballot, { choices: body.choices, version: body.version + 1, status: body.choices.length ? 'VOTED' : 'ABSTAIN' })
        // 已生效却只返回半截回执，重试不能用新键或把旧选票版本再写一次。
        if (fixture.loseNextBallot) {
          fixture.loseNextBallot = false
          return route.fulfill({ headers, contentType: 'application/json', body: '{"code":0' })
        }
      } else if (action === 'entry') {
        assert.equal(body.version, detail.myEntry?.version ?? 0)
        if (fixture.reviewNextEdit) {
          fixture.reviewNextEdit = false
          assert.equal(detail.myEntry.status, 'PENDING')
          detail.myEntry = { ...detail.myEntry, version: body.version + 1, status: 'REJECTED', reason: '请补充作品说明' }
          return fail(409, 'contest_version_changed')
        }
        detail.myEntry = { ...body, imageUrl: body.imageUrl ?? '', id: '801', version: body.version + 1, status: 'PENDING', reason: '' }
      } else {
        assert.deepEqual(Object.keys(body), ['reason'])
        assert.ok(body.reason.trim() && !detail.ballot.appeal && detail.ballot.status === 'VOID')
        detail.ballot.appeal = body.reason
      }
      return ok({ id })
    } catch (error) {
      errors.push(error)
      return route.abort()
    }
  })
  return fixture
}
