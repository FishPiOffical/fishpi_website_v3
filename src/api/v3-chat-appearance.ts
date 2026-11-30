import { ApiError, request } from './http'
import { chatAppearanceSnapshot, isChatAppearance, redPacketSkin, type ChatAppearance, type RedPacketSkinId } from '@/utils/chatAppearance'
export type AppearanceCommand = { key: string } & (
  | { bubbleId: string; frameId: string; redPacketSkinId?: never }
  | { redPacketSkinId: RedPacketSkinId | 'classic'; bubbleId?: never; frameId?: never }
)
function decode(value: unknown): ChatAppearance {
  if (!isChatAppearance(value)) throw new ApiError('聊天外观响应不正确', 502)
  const snapshot = chatAppearanceSnapshot(value)
  if (snapshot.bubbleId !== value.bubbleId) throw new ApiError('聊天外观响应不正确', 502)
  return snapshot
}
export async function readChatAppearance(signal?: AbortSignal) {
  const response = await request<{code: number; data: unknown}>('/api/v3/me/chat-appearance', {signal, cache: 'no-store'})
  if (response.code !== 0) throw new ApiError('聊天外观读取失败', 502)
  return decode(response.data)
}
export async function setChatAppearance(command: AppearanceCommand) {
  const {key, bubbleId, frameId, redPacketSkinId} = command
  const body = redPacketSkinId === undefined ? {bubbleId, frameId} : {redPacketSkinId}
  const valid = redPacketSkinId === undefined
    ? isChatAppearance({...body, version: 1})
    : bubbleId === undefined && frameId === undefined && (redPacketSkinId === 'classic' || !!redPacketSkin(redPacketSkinId))
  if (!valid || !/^[A-Za-z0-9._:-]{1,128}$/.test(key)) throw new ApiError('聊天外观参数不合法', 422)
  const response = await request<{code:number; data:unknown}>('/api/v3/me/chat-appearance', {method:'PUT', headers:{'Idempotency-Key':key}, body:JSON.stringify(body)})
  if (response.code !== 0) throw new ApiError('聊天外观保存响应不正确', 502)
  return decode(response.data)
}
