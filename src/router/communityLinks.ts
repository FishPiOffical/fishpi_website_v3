import type { ObjectDirective } from 'vue'
import type { Router } from 'vue-router'

// 只处理已迁移的社区阅读页。游戏、管理、支付、授权、附件等仍由链接原站处理。
const origins = new Set(['https://fishpi.cn', 'http://fishpi.cn', 'https://new.fishpi.cn'])
const publicRoute = /^\/(?:article\/[1-9]\d{0,18}|(?:member|tag|domain)\/[^/]+|column\/[1-9]\d{0,18}|cr|recent(?:\/(?:hot|good|reply|long))?|hot|qna|good|perfect|domains|tags|column|breezemoons|repeater|milestones|games|activity|vote|watch(?:\/(?:users|breezemoons))?)?\/?$/

// 切换版本使用 Rhythm FrontendSwitchProcessor 的双向页面清单，与正文链接的 SPA 接管范围不同。
const classicPages = new Set([
  '/', '/recent', '/recent/hot', '/recent/good', '/recent/reply', '/recent/long', '/hot', '/qna',
  '/perfect', '/column', '/breezemoons', '/cr', '/download', '/tags', '/domains', '/search', '/top',
  '/top/checkin', '/top/online', '/top/balance', '/top/consumption', '/top/profession', '/top/donate',
  '/top/perfect', '/top/invite', '/top/xiaoice', '/top/evolve', '/top/adr', '/top/mofish',
  '/top/smallmofish', '/top/lifeRestart', '/top/emoji',
])
const classicArticle = /^\/article\/[1-9]\d{0,18}$/
const classicDetail = /^\/(?:column\/[1-9]\d{0,18}|member\/[a-zA-Z0-9-]{1,64}(?:\/breezemoons(?:\/\d{1,32})?)?)$/

function classicDirectory(path: string) {
  const segment = /^\/(?:tag|domain)\/([^/]+)$/.exec(path)?.[1]
  if (!segment) return false
  try {
    const name = decodeURIComponent(segment)
    return name !== '.' && name !== '..' && !/[/\\%\uFFFD\p{Cc}]/u.test(name)
  } catch { return false }
}

function classicAnchor(path: string, hash: string): string {
  if (path === '/cr') return /^#chatroom\d{1,32}$/.test(hash) ? hash : ''
  if (hash.length < 2 || (path !== '/' && !classicArticle.test(path))) return ''
  // 锚点会进入 next 查询串，只保留页面定位，不把含参数的片段带到主站。
  try {
    return /[#?=\\\p{Cc}]/u.test(decodeURIComponent(hash.slice(1))) ? '' : hash
  } catch { return '' }
}

function classicTarget(fullPath: string): string {
  if (fullPath.length > 4096 || fullPath.startsWith('//') || /[\\\p{Cc}\p{Cs}]/u.test(fullPath)) return '/'
  // 校验原始路径，避免 URL 自动折叠 ../ 后把不支持的地址误判为共享页面。
  const [, rawPath, query, hash = ''] = /^([^?#]+)(?:\?([^#]*))?(#.*)?$/.exec(fullPath) ?? []
  if (!rawPath) return '/'
  const path = rawPath === '/' ? '/' : rawPath.replace(/\/$/, '')
  const article = classicArticle.test(path)
  if (!article && !classicPages.has(path) && !classicDetail.test(path) && !classicDirectory(path)) return '/'

  // 只传目的页识别的字段。搜索词、目录 ID 和聊天室定位由主站转换为经典版格式。
  const allowed = article ? ['p', 'm', 'sort', 'author', 'comment']
    : path === '/search' ? ['p', 'q', 'key'] : path === '/cr' ? ['oId'] : ['p']
  const params = new URLSearchParams()
  for (const [key, value] of new URLSearchParams(query)) {
    if (allowed.includes(key) && !/\p{Cc}/u.test(value)) params.append(key, value)
  }
  const search = params.toString()
  return path + (search ? '?' + search : '') + classicAnchor(path, hash)
}

export function classicSwitchHref(fullPath: string): string {
  return 'https://fishpi.cn/__frontend/classic?next=' + encodeURIComponent(classicTarget(fullPath))
}

export function communityPath(href: string): string | null {
  if (!/^(?:https?:\/\/|\/)/i.test(href) || /[\s\\\u0000-\u001f\u007f]/.test(href)) return null
  try {
    const url = new URL(href, 'https://fishpi.cn')
    if (!origins.has(url.origin) || url.username || url.password || url.pathname.startsWith('//')) return null
    if (!publicRoute.test(url.pathname) || /%(?:2f|5c|25)/i.test(url.pathname)) return null
    if (/[\\\u0000-\u001f\u007f]/.test(decodeURIComponent(url.pathname))) return null
    return url.pathname + url.search + url.hash
  } catch { return null }
}

// 只处理服务端已清洗并由 v-html 插入的正文。直接更新 href，复制、长按及在新标签页打开也使用新版。
const links = new WeakSet<HTMLAnchorElement>()
function prepare(el: HTMLElement) {
  if (typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return
  el.setAttribute('data-community-content', '')
  for (const anchor of el.querySelectorAll<HTMLAnchorElement>('a[href]:not([download])')) {
    const path = communityPath(anchor.getAttribute('href') || '')
    if (path === null) continue
    anchor.setAttribute('href', path)
    links.add(anchor)
  }
}

export const vCommunityLinks: ObjectDirective<HTMLElement> = {
  getSSRProps: () => ({ 'data-community-content': '' }),
  mounted: prepare,
  updated(el, _binding, node, previous) {
    if (node.props?.innerHTML !== previous?.props?.innerHTML) prepare(el)
  },
}

export function navigateCommunityLink(event: MouseEvent, router: Router) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
  const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
  if (!anchor || !links.has(anchor) || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
  const path = communityPath(anchor.getAttribute('href') || '')
  if (!path) return
  event.preventDefault()
  void router.push(path)
}
