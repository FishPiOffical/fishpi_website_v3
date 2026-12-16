import type { ObjectDirective } from 'vue'
import type { Router } from 'vue-router'

// 只处理已迁移的社区阅读页。游戏、管理、支付、授权、附件等仍由链接原站处理。
const origins = new Set(['https://fishpi.cn', 'http://fishpi.cn', 'https://new.fishpi.cn'])
const publicRoute = /^\/(?:article\/[1-9]\d{0,18}|(?:member|tag|domain)\/[^/]+|column\/[1-9]\d{0,18}|cr|recent(?:\/(?:hot|good|reply|long))?|hot|qna|good|perfect|domains|tags|column|breezemoons|repeater|milestones|games|activity|vote|watch(?:\/(?:users|breezemoons))?)?\/?$/

// 只把已确认两版共用的地址交给主站。查询和锚点作为 next 的一部分整体编码。
export function classicSwitchHref(fullPath: string): string {
  const next = /^\/(?:article\/[1-9]\d{0,18}\/?)?(?:[?#]|$)/.test(fullPath) ? fullPath : '/'
  return 'https://fishpi.cn/__frontend/classic?next=' + encodeURIComponent(next)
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
