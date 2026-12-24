import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createServer } from 'vite'

// 用真实的 SSR 入口、路由和列表适配器。所有上游响应均为本机夹具。
const requests = []
mock.method(globalThis, 'fetch', async (url, init) => {
  const { pathname, searchParams } = new URL(url)
  if (pathname === '/api/v3/membership/nickname-styles') {
    return Response.json({ code: 0, data: { list: [], version: 'a'.repeat(64), maxAgeMs: 300_000, unchanged: false } })
  }
  const p = Number(searchParams.get('p')), size = Number(searchParams.get('size'))
  requests.push([pathname, p, init.credentials])
  const user = { id: '9', userName: 'Tester', userNickname: 'Nickname', userAvatarURL: '' }
  const title = 'Page ' + p + ' fixture'
  const item = size === 12
    ? { id: '20', title, coverURL: '', articleCount: 1, updatedAt: 1, chapters: [{ id: '5', title: 'Chapter', chapterNo: 1, createdAt: 1 }] }
    : { id: '10', title, preview: 'Text', tags: 'tag', type: 0, anonymous: false, author: user, createdAt: 1, viewCount: 2, commentCount: 0 }
  const pagination = { p, size, total: size + 1, pageCount: 2 }
  return Response.json({ code: 0, data: { list: [item], pagination } })
})
const vite = await createServer({
  mode: 'test', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
})
try {
  const { render } = await vite.ssrLoadModule('/src/entry-server.ts')
  const clock = Date.now
  let elapsed = 0
  mock.method(Date, 'now', () => clock() + elapsed)
  async function check(url, p, order = 'recent') {
    elapsed += 600
    const { appHtml, headPayload, payload } = await render(url)
    assert.equal(payload.articleListing?.p, p, url)
    assert.equal(payload.articleListing.order, order)
    assert.ok(appHtml.includes('Page ' + p + ' fixture'), url)
    const canonical = headPayload.headTags.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
    assert.ok(canonical, 'canonical link')
    const params = new URL(canonical.replaceAll('&amp;', '&')).searchParams
    assert.equal(params.get('p'), p > 1 ? String(p) : null)
    assert.equal(params.get('order'), order === 'hot' ? 'hot' : null)
    assert.equal(params.has('source'), false)
  }
  await check('/recent?p=2&source=test', 2)
  await check('/recent', 1)
  await check('/recent?p=2', 2)
  await check('/recent?p=2&p=2', 1)
  await check('/recent?p=-1', 1)
  await check('/recent?p=42949673', 1)
  assert.deepEqual(requests, [['/api/v3/articles', 2, 'omit'], ['/api/v3/articles', 1, 'omit']])
  await check('/tag/8?p=2', 2)
  await check('/domain/9?p=2', 2)
  await check('/column?order=hot&p=2', 2, 'hot')
  await check('/column?p=2', 2)
  await check('/recent/long?p=2&order=hot', 2, 'hot')
  assert.deepEqual(requests.slice(2), [
    ['/api/v3/tags/8/articles', 2, 'omit'], ['/api/v3/domains/9/articles', 2, 'omit'],
    ['/api/v3/columns/hot', 2, 'omit'], ['/api/v3/columns', 2, 'omit'],
  ])
  const search = await render('/search?q=test&p=2')
  assert.equal(search.payload.articleListing, undefined)
  assert.ok(search.appHtml.includes('href="https://fishpi.cn/__frontend/classic?next=%2Fsearch%3Fq%3Dtest%26p%3D2"'))
  const chat = await render('/cr#chatroom789')
  assert.ok(chat.appHtml.includes('href="https://fishpi.cn/__frontend/classic?next=%2Fcr"'))
  assert.equal(requests.length, 6)
  console.log('PASS SSR article listings honor page, order and category, reuse matching public pages only and skip search')
} finally {
  mock.restoreAll()
  await vite.close()
}
