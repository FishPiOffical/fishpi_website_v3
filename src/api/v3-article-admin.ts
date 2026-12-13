import { ApiError, request } from './http'

export type AdminArticleAction = 'feature' | 'unfeature' | 'pin' | 'unpin'
export type AdminArticleCommand = { id: string; action: AdminArticleAction; key: string }

function invalidResponse() {
  return new ApiError('文章管理响应格式不正确', 502, 'invalid_response')
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalidResponse()
  return value as Record<string, unknown>
}

function data(value: unknown) {
  const envelope = record(value)
  if (envelope.code !== 0) throw invalidResponse()
  return record(envelope.data)
}

function validId(value: string) {
  return typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value)
}

export async function readArticleAdminPermissions(
  actor: string,
  signal?: AbortSignal,
): Promise<{ edit: boolean; pin: boolean; unpin: boolean }> {
  if (!validId(actor)) throw new ApiError('用户 ID 不合法', 422)
  const result = data(await request('/api/v3/admin/capabilities', { cache: 'no-store', signal }))
  const { menuAdminArticles } = record(result.permissions)
  const { articleEdit, articleStick, articleCancelStick } = record(result.actions)
  if (result.userId !== actor || typeof result.canAccessAdmin !== 'boolean' ||
      typeof menuAdminArticles !== 'boolean' || typeof articleEdit !== 'boolean' ||
      typeof articleStick !== 'boolean' || typeof articleCancelStick !== 'boolean') {
    throw invalidResponse()
  }
  if (!result.canAccessAdmin || !menuAdminArticles) throw new ApiError('当前账号没有文章管理权限', 403)
  return { edit: articleEdit, pin: articleStick, unpin: articleCancelStick }
}

export async function writeArticleAdmin({ id, action, key }: AdminArticleCommand): Promise<void> {
  if (!validId(id) || typeof key !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(key)) {
    throw new ApiError('文章管理参数不合法', 422)
  }
  const path = `/api/v3/admin/articles/${id}`
  const headers = { 'Idempotency-Key': key }
  let receipt: Record<string, unknown>
  switch (action) {
    case 'feature':
    case 'unfeature':
      receipt = data(await request(path, {
        method: 'PUT', headers, body: JSON.stringify({ articlePerfect: action === 'feature' ? 1 : 0 }),
      }))
      break
    case 'pin':
    case 'unpin':
      receipt = data(await request(`${path}/${action === 'pin' ? 'stick' : 'cancel-stick'}`, {
        method: 'POST', headers, body: '{}',
      }))
      break
    default:
      throw new ApiError('文章管理操作不合法', 422)
  }
  // 后台 detail 包含私有内容，只确认本次命令，页面状态由文章详情重新读取。
  if (receipt.articleId !== id || typeof receipt.updatedAt !== 'number' ||
      !Number.isSafeInteger(receipt.updatedAt) || receipt.updatedAt <= 0 || typeof receipt.replayed !== 'boolean') {
    throw invalidResponse()
  }
}
