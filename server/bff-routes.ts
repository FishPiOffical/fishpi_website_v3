/** Browser and Node share the business API boundary. No auth cookies, WebSocket, vendor callbacks or arbitrary upstream origin. */
export const BFF_PREFIX = '/__fp/bff/v1'
export type BffMode = 'direct' | 'gateway' | 'aggregate'
const resources = new Set([
  'appearance-shop', 'articles', 'breezemoons', 'chat', 'cities', 'client-downloads', 'columns',
  'comments', 'community', 'contests', 'cultivation', 'domains', 'emoji-market', 'fish-games',
  'game-save-options', 'invitation-codes', 'logs', 'markdown', 'me', 'membership', 'milestones',
  'pets', 'professions', 'rankings', 'reactions', 'recent-members', 'repeater', 'report', 'reports',
  'search', 'statistics', 'suggestions', 'tags', 'users',
])
const special = /^\/api\/v3\/(?:realtime\/tickets|uploads\/tickets|payments\/donation-page)$/

// 只开放文章页已有的权限检查与明确操作。管理后台的详情、列表等继续由原入口负责。
function articleAdmin(path: string, method: string) {
  if (method === 'GET') return path === '/api/v3/admin/capabilities'
  if (method === 'PUT') return /^\/api\/v3\/admin\/articles\/[0-9]{1,32}$/.test(path)
  return method === 'POST' && /^\/api\/v3\/admin\/articles\/[0-9]{1,32}\/(?:stick|cancel-stick)$/.test(path)
}

export function businessPath(url: string, method = 'GET'): boolean {
  if (!url.startsWith('/api/v3/') || url.length > 8192 || /[#\\\s\u0000-\u001f\u007f]/.test(url)) return false
  const query = url.indexOf('?')
  const path = query < 0 ? url : url.slice(0, query)
  const parts = path.slice(8).split('/')
  if (!resources.has(parts[0] || '') && !special.test(path) && !articleAdmin(url, method)) return false
  try {
    for (const part of parts) {
      const value = decodeURIComponent(part)
      if (!value || value === '.' || value === '..' || /[\\/%?#;\u0000-\u001f\u007f]/.test(value)) return false
    }
  } catch { return false }
  if (query >= 0) {
    for (const key of new URLSearchParams(url.slice(query + 1)).keys()) {
      if (/^(?:authorization|cookie|(?:access|refresh)?_?token|api_?key|password)$/i.test(key)) return false
    }
  }
  return true
}
