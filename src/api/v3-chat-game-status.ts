import { ApiError, request } from './http'
import { decodeChatPetStatus, type ChatPetStatus } from './v3-chat-messages'
import type { CultivationPaperDoll, CultivationPortraitVariant } from './v3-cultivation'

export const CHAT_GAME_BATCH_SIZE = 50
export const chatGameUserId = /^[1-9][0-9]{0,18}$/
export type ChatGameDisplay = 'cultivation' | 'pet' | 'parking' | 'partner'
export function isChatGameDisplay(value: unknown): value is ChatGameDisplay {
  return value === 'cultivation' || value === 'pet' || value === 'parking' || value === 'partner'
}

export interface ChatGameStatus {
  gameDisplay?: ChatGameDisplay
  petStatus?: ChatPetStatus & { petId: string }
  parkingFree?: boolean
  partner?: { full: boolean; displayValue?: string }
  cultivation?: ChatCultivationStatus
}

export interface ChatCultivationStatus {
  realm: number
  ascended: boolean
  realmName: string
  stageName: string
  activity: 'idle' | 'meditate' | 'hunt' | 'boss'
  look: CultivationPaperDoll
  portraitVariant?: CultivationPortraitVariant
  region?: number
  mapName?: string
  dyeColor?: string
  relic?: string
  companion?: { species: string; name: string }
}

function invalid(): never {
  throw new ApiError('游园状态数据格式异常', 502, 'invalid_response')
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid()
}

export function readChatDisplayPet(value: unknown) {
  const row = record(value)
  const pet = decodeChatPetStatus(row)
  if (!pet?.speciesId || !pet.level || typeof row.petId !== 'string' || !chatGameUserId.test(row.petId)) return invalid()
  return { ...pet, petId: row.petId }
}

/** undefined 表示还未确认公开状态；null 是服务端已经确认该作者没有游园资料。 */
export function resolveChatGameDisplay(status: ChatGameStatus | null | undefined, messagePet?: ChatPetStatus) {
  if (status === undefined) return
  const choice = status?.gameDisplay
  const cultivation = status?.cultivation
  if ((!choice || choice === 'cultivation') && cultivation)
    return { kind: 'cultivation' as const, label: '修仙 · ' + cultivation.stageName, card: cultivation }
  const pet = choice === 'pet' ? status?.petStatus : messagePet
  if ((!choice || choice === 'pet') && pet)
    return { kind: 'pet' as const, label: pet.name + (pet.level ? ' · Lv.' + pet.level : ''), pet,
      petId: choice === 'pet' ? status?.petStatus?.petId : undefined }
  if ((!choice || choice === 'parking') && status?.parkingFree !== undefined)
    return { kind: 'parking' as const, label: status.parkingFree ? '车位 · 空闲' : '车位 · 已占用', free: status.parkingFree }
  if ((!choice || choice === 'partner') && status?.partner)
    return { kind: 'partner' as const, label: status.partner.full ? '搭子 · 已满价' : '搭子 · 名片已开放', partner: status.partner }
}

function realmIndex(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8 ? value : invalid()
}

function label(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : invalid()
}

function readCultivation(value: unknown, api: typeof import('./v3-cultivation')): ChatCultivationStatus {
  const row = record(value)
  const { activity, ascended } = row
  if (typeof ascended !== 'boolean' || (activity !== 'idle' && activity !== 'meditate' && activity !== 'hunt' && activity !== 'boss')) invalid()
  const status: ChatCultivationStatus = {
    realm: realmIndex(row.realm), ascended, activity, realmName: label(row.realmName), stageName: label(row.stageName),
    look: api.readCultivationLook(row.look),
  }
  const variant = api.publicPortraitVariant(row.portraitVariant)
  if (variant) status.portraitVariant = variant
  if (row.region !== undefined) status.region = realmIndex(row.region)
  if (row.mapName !== undefined) status.mapName = label(row.mapName)
  if (row.dyeColor !== undefined) {
    if (typeof row.dyeColor !== 'string' || !/^#[a-f0-9]{6}$/i.test(row.dyeColor)) invalid()
    status.dyeColor = row.dyeColor
  }
  if (row.relic !== undefined) status.relic = label(row.relic)
  if (row.companion !== undefined) {
    const pet = record(row.companion)
    status.companion = { species: label(pet.species), name: label(pet.name) }
  }
  return status
}

export async function readChatGameStatuses(userIds: string[]) {
  const requested = new Set(userIds)
  if (!requested.size || requested.size > CHAT_GAME_BATCH_SIZE || [...requested].some(id => !chatGameUserId.test(id))) invalid()
  const query = new URLSearchParams({ userIds: [...requested].join(',') })
  const response = await request<{ code: number; data: unknown }>('/api/v3/chat/game-status?' + query, {
    cache: 'no-store', signal: AbortSignal.timeout(15_000),
  })
  const list = response?.code === 0 ? record(response.data).list : invalid()
  if (!Array.isArray(list) || list.length > requested.size) invalid()
  const statuses = new Map<string, ChatGameStatus | undefined>()
  let cultivationApi: typeof import('./v3-cultivation') | undefined
  for (const value of list) {
    const row = record(value)
    if (typeof row.userId !== 'string' || !requested.has(row.userId) || statuses.has(row.userId)) invalid()
    const status: ChatGameStatus = {}
    if (row.gameDisplay !== undefined) {
      try {
        if (!isChatGameDisplay(row.gameDisplay)) invalid()
        status.gameDisplay = row.gameDisplay
        if (row.gameDisplay === 'pet' && row.petStatus !== undefined) status.petStatus = readChatDisplayPet(row.petStatus)
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'invalid_response')) throw error
        // 有保存选择但客户端无法显示，保留作者占位，避免把旧消息里的宠物当成默认展示。
        statuses.set(row.userId, undefined)
        continue
      }
    }
    if (row.cultivation !== undefined) {
      cultivationApi ??= await import('./v3-cultivation')
      // A newer appearance or activity must not hide the other authors in this batch.
      try {
        status.cultivation = readCultivation(row.cultivation, cultivationApi)
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'invalid_response')) throw error
      }
    }
    if (row.parkingFree !== undefined) {
      if (typeof row.parkingFree !== 'boolean') invalid()
      status.parkingFree = row.parkingFree
    }
    if (row.partner !== undefined) {
      const card = record(row.partner)
      if (typeof card.full !== 'boolean') invalid()
      status.partner = { full: card.full }
      if (card.displayValue !== undefined) {
        if (typeof card.displayValue !== 'string' || !/^[1-9][0-9]{0,41}$/.test(card.displayValue)) invalid()
        status.partner.displayValue = card.displayValue
      }
    }
    statuses.set(row.userId, status)
  }
  return statuses
}
