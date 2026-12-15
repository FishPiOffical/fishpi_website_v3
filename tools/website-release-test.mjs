import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { websiteRelease } from '../scripts/lib/website-release.mjs'

// 小型独立构建，既不覆盖项目 dist，也不启动真实 SSR 数据预取。
const root = mkdtempSync(join(tmpdir(), 'fishpi-release-'))
const read = name => readFileSync(join(root, name), 'utf8')
const write = (name, text) => writeFileSync(join(root, name), text)
const notes = { version: '2026.12.15.1', changes: ['版本更新提示'] }
const worker = "const id = '__FP_RELEASE_ID__'"
const buildFixture = (ssr = false, mode = 'production') => build({
  root, configFile: false, envFile: false, mode, logLevel: 'silent',
  plugins: [websiteRelease()],
  build: { outDir: ssr ? 'dist/server' : 'dist/client', ssr: ssr && 'entry-server.js', ssrManifest: true },
})

async function checkBuild() {
  await buildFixture()
  const { id, ...published } = JSON.parse(read('dist/client/__fp/version.json'))
  assert.match(id, /^[a-f0-9]{16}$/)
  assert.deepEqual(published, notes)
  const html = read('dist/client/index.html')
  assert.equal(html.match(/name="fp-release"/g)?.length, 1)
  assert.ok(html.includes(`<meta name="fp-release" content="${id}">`))
  assert.equal(read('dist/client/sw.js'), read('scripts/website-sw.js').replace('__FP_RELEASE_ID__', id))
  return id
}

async function checkServer() {
  cpSync('server.js', join(root, 'server.js'))
  cpSync('server', join(root, 'server'), { recursive: true })
  symlinkSync(resolve('node_modules'), join(root, 'node_modules'), 'dir')
  const server = spawn(process.execPath, ['server.js'], {
    cwd: root, stdio: ['ignore', 'pipe', 'inherit'],
    env: { NODE_ENV: 'production', PORT: '0', VITE_API_TARGET: 'http://127.0.0.1' },
  })
  try {
    let origin
    for await (const line of server.stdout) {
      origin = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (origin) break
    }
    assert.ok(origin)
    const html = read('dist/client/index.html')
    for (const path of ['/sw.js', '/__fp/version.json?check=1', '/index.html', '/recent']) {
      const response = await fetch(origin + path)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      const body = await response.text()
      if (path === '/recent') {
        assert.ok(body.includes('fixture SSR'))
        assert.ok(body.includes(JSON.parse(read('dist/client/__fp/version.json')).id))
      } else {
        assert.equal(body, read('dist/client' + path.split('?')[0]))
      }
    }
    const asset = await fetch(origin + html.match(/src="(\/assets\/[^"]+\.js)"/)[1])
    assert.equal(asset.status, 200)
    assert.notEqual(asset.headers.get('cache-control'), 'no-store')
    assert.equal((await fetch(origin + '/__fp/missing.json')).status, 404)
  } finally {
    if (server.kill()) await once(server, 'exit')
  }
}

try {
  mkdirSync(join(root, 'scripts'))
  write('package.json', '{"type":"module"}')
  write('index.html', '<html><head></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>')
  write('entry.js', 'console.log(1)')
  write('entry-server.js', 'export const render = () => ({appHtml: "fixture SSR", headPayload: {}})')
  write('scripts/website-sw.js', worker)
  write('release-notes.json', JSON.stringify(notes))
  await buildFixture(true)
  await buildFixture(false, 'development')
  for (const dir of ['client', 'server']) {
    for (const path of ['sw.js', '__fp/version.json']) assert.ok(!existsSync(join(root, 'dist', dir, path)))
  }
  assert.ok(!read('dist/client/index.html').includes('fp-release'))
  const first = await checkBuild()
  assert.equal(await checkBuild(), first)
  write('entry.js', 'console.log(2)')
  const codeChange = await checkBuild()
  write('scripts/website-sw.js', worker + '\n// v2')
  const workerChange = await checkBuild()
  notes.changes.push('优化手机显示')
  write('release-notes.json', JSON.stringify(notes))
  const notesChange = await checkBuild()
  assert.equal(new Set([first, codeChange, workerChange, notesChange]).size, 4)
  await checkServer()

  for (const invalid of [
    { version: '2026.02.29.1' }, { version: '2026.12.15.0' }, { changes: [] }, { changes: ['<b>更新</b>'] },
    { changes: ['多\n行'] }, { changes: ['重复', '重复'] }, { changes: ['长'.repeat(81)] },
  ]) {
    write('release-notes.json', JSON.stringify({ ...notes, ...invalid }))
    await assert.rejects(buildFixture(), /release-notes\.json/)
  }
  write('release-notes.json', JSON.stringify(notes))
  for (const text of ['', worker.repeat(2)]) {
    write('scripts/website-sw.js', text)
    await assert.rejects(buildFixture(), /版本占位符/)
  }
  console.log('PASS 版本标识、说明校验、构建边界、静态资源与 SSR 响应头')
} finally {
  rmSync(root, { recursive: true, force: true })
}
