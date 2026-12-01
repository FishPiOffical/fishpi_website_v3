import { ApiError, request } from './http'
import { isChatGameDisplay, readChatDisplayPet, type ChatGameDisplay, type ChatGameStatus } from './v3-chat-game-status'

const endpoint = '/api/v3/me/settings/chat-game-display'
export type ChatGameDisplaySetting = Pick<ChatGameStatus, 'gameDisplay' | 'petStatus'>

export async function readChatGameDisplay(signal?: AbortSignal): Promise<ChatGameDisplaySetting> {
  const res = await request<{ code: number; data: unknown }>(endpoint, { cache: 'no-store', signal })
  if (res?.code !== 0 || !res.data || typeof res.data !== 'object' || Array.isArray(res.data))
    throw new ApiError('昵称展示设置读取失败', 502)
  const data = res.data as Record<string, unknown>
  if (data.gameDisplay !== undefined && !isChatGameDisplay(data.gameDisplay))
    throw new ApiError('无法识别已保存的昵称展示', 502)
  return { gameDisplay: data.gameDisplay, petStatus: data.petStatus === undefined ? undefined : readChatDisplayPet(data.petStatus) }
}

export async function saveChatGameDisplay(gameDisplay: ChatGameDisplay, key: string) {
  const res = await request<{ code: number; data?: { gameDisplay?: unknown } }>(endpoint, {
    method: 'PUT', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ gameDisplay }),
  })
  if (res?.code !== 0 || res.data?.gameDisplay !== gameDisplay)
    throw new ApiError('未收到所选玩法的保存回执，请核对原操作', 502)
}
