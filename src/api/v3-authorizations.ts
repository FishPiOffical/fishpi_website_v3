import { ApiError, request } from './http'

export interface Authorization {
  id: string
  name: string
  lastActiveAt: number
  scopes: string[]
}

const path = '/api/v3/me/security/authorizations'
const grantId = /^[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9_-]{43}$/
const invalid = () => new ApiError('授权信息异常', 502, 'invalid_response')

export async function fetchAuthorizations(signal: AbortSignal): Promise<Authorization[]> {
  const response = await request<{code: number; data: {list: Authorization[]}}>(path, { signal, cache: 'no-store' })
  if (response?.code !== 0 || !Array.isArray(response.data?.list)) throw invalid()
  const seen = new Set<string>()
  return response.data.list.map(row => {
    if (!row || typeof row.id !== 'string' || !grantId.test(row.id) || seen.has(row.id)
      || typeof row.name !== 'string' || !row.name.trim() || !Array.isArray(row.scopes) || !row.scopes.length
      || !row.scopes.every(scope => typeof scope === 'string' && /^[a-z]+(?:[.][a-z]+)+$/.test(scope))
      || !Number.isSafeInteger(row.lastActiveAt) || row.lastActiveAt <= 0) throw invalid()
    seen.add(row.id)
    return { id: row.id, name: row.name, lastActiveAt: row.lastActiveAt, scopes: row.scopes }
  })
}

export async function revokeAuthorization(id: string, signal: AbortSignal): Promise<void> {
  if (!grantId.test(id)) throw invalid()
  const response = await request<{code: number; data: {revoked: boolean}}>(`${path}/${id}`, {
    method: 'DELETE', cache: 'no-store', signal,
  })
  if (response?.code !== 0 || response.data?.revoked !== true) throw invalid()
}
