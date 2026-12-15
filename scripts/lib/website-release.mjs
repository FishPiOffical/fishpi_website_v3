import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const placeholder = '__FP_RELEASE_ID__'

function parseNotes(raw) {
  const { version, changes } = JSON.parse(raw)
  const date = typeof version === 'string' && /^(\d{4})\.(\d{2})\.(\d{2})\.[1-9]\d{0,3}$/.exec(version)
  const day = date && date.slice(1, 4).join('-')
  if (!day || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new Error('release-notes.json 的 version 应为有效的 YYYY.MM.DD.序号，序号为 1–9999')
  }
  if (!Array.isArray(changes) || changes.length < 1 || changes.length > 6 || new Set(changes).size !== changes.length
    || changes.some(line => typeof line !== 'string' || !line || line.length > 80 || line !== line.trim()
      || /[<>\p{Cc}\u2028\u2029]/u.test(line))) {
    throw new Error('release-notes.json 需要 1–6 条不重复的单行纯文本，每条最多 80 字且首尾不留空白')
  }
  return { version, changes }
}

/** @returns {import('vite').Plugin} */
export function websiteRelease() {
  return {
    name: 'website-release',
    apply: (_, env) => env.command === 'build' && !env.isSsrBuild && env.mode !== 'development',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const read = name => {
          const file = resolve(this.environment.config.root, name)
          this.addWatchFile(file)
          return readFileSync(file, 'utf8')
        }
        const notes = parseNotes(read('release-notes.json'))
        const worker = read('scripts/website-sw.js')
        if (worker.split(placeholder).length !== 2) {
          throw new Error('scripts/website-sw.js 必须包含且仅包含一个版本占位符')
        }
        const index = bundle['index.html']
        if (index?.type !== 'asset') throw new Error('缺少客户端 index.html')
        const html = Buffer.from(index.source).toString('utf8')
        if (!html.includes('</head>') || html.includes('name="fp-release"')) throw new Error('无法写入唯一的版本标识')

        // 先按文件名稳定排序，再写入内容和长度。排除只供服务端使用的构建清单。
        const hash = createHash('sha256').update(JSON.stringify([notes, worker]))
        for (const name of Object.keys(bundle).sort()) {
          if (name.startsWith('.vite/')) continue
          const output = bundle[name]
          const data = output.type === 'chunk' ? output.code : output.source
          hash.update(JSON.stringify([name, Buffer.byteLength(data)])).update(data)
        }
        const id = hash.digest('hex').slice(0, 16)
        index.source = html.replace('</head>', `<meta name="fp-release" content="${id}">\n  </head>`)
        this.emitFile({ type: 'asset', fileName: '__fp/version.json', source: JSON.stringify({ id, ...notes }) })
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker.replace(placeholder, id) })
      },
    },
  }
}
