import { decodeBubbleStyle, isCustomBubbleId, type BubbleStyle } from '@/utils/bubbleStyle'
export { bubbleAttributes, isCustomBubbleId } from '@/utils/bubbleStyle'

export const RED_PACKET_SKINS = ['pet-momota', 'pet-hexiaotun', 'pet-yubingmiao', 'sakura-moon', 'sakura-letter'] as const
export type RedPacketSkinId = typeof RED_PACKET_SKINS[number]
export function redPacketSkin(raw: unknown): RedPacketSkinId | undefined {
  return RED_PACKET_SKINS.find(id => id === raw)
}
export type ChatAppearanceKind = 'bubble' | 'frame' | 'redPacket'
export interface ChatAppearance {
  bubbleId: string
  frameId: string
  version: number
  redPacketSkinId?: RedPacketSkinId | 'classic'
  bubbleRevision?: number
  bubbleStyle?: BubbleStyle
  nightVoyage?: true
  moonrise?: true
}
export const NIGHT_SAKURA = 'night-sakura'
const SAKURA_STYLES = ['sakura-letter', 'sakura-moon'] as const
export function isLoopingSakura(id: string): id is typeof SAKURA_STYLES[number] {
  return SAKURA_STYLES.some(style => style === id)
}
export const CHAT_BUBBLES = ['classic', 'candy', 'paipai-orange', 'fishpond-blue', 'sea-soda', 'sunset-letter', 'star-route', NIGHT_SAKURA, ...SAKURA_STYLES] as const
export const CHAT_FRAMES = ['none', 'gold', 'paipai-orange', 'fishpond-blue', 'tide', 'paipai-stamp', 'star-ring', NIGHT_SAKURA, ...SAKURA_STYLES] as const
export function defaultChatAppearance(): ChatAppearance { return { bubbleId: 'classic', frameId: 'none', version: 1 } }
export function isChatAppearance(value: unknown): value is ChatAppearance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const row = value as Record<string, unknown>
  return row.version === 1 && (CHAT_BUBBLES.includes(row.bubbleId as typeof CHAT_BUBBLES[number]) || isCustomBubbleId(row.bubbleId))
    && CHAT_FRAMES.includes(row.frameId as typeof CHAT_FRAMES[number])
}
/** Old messages and unsupported versions get a deterministic default, never the viewer's current preference. */
export function chatAppearanceSnapshot(value: unknown, includeLimited = true): ChatAppearance {
  if (!isChatAppearance(value)) return defaultChatAppearance()
  const skin = value.redPacketSkinId === 'classic' ? 'classic' : redPacketSkin(value.redPacketSkinId)
  const snapshot: ChatAppearance = { bubbleId: value.bubbleId, frameId: value.frameId, version: 1, ...(skin ? { redPacketSkinId: skin } : {}) }
  // 限定装扮只取该条消息的发送时标记，保留原框供旧客户端和卸下后的新消息使用。
  if (includeLimited && value.nightVoyage === true) snapshot.nightVoyage = true
  if (includeLimited && value.moonrise === true) snapshot.moonrise = true
  if (!isCustomBubbleId(value.bubbleId)) return snapshot
  const style = decodeBubbleStyle(value.bubbleStyle)
  const revision = value.bubbleRevision
  if (!style || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1)
    return { ...snapshot, bubbleId: 'classic' }
  return { ...snapshot, bubbleStyle: style, bubbleRevision: revision }
}
