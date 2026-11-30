import { ApiError, request } from './http'
import type { CultivationPaperDoll } from './v3-cultivation'

export const CHAT_GAME_BATCH_SIZE = 50
export const chatGameUserId = /^[1-9][0-9]{0,18}$/

export interface ChatGameStatus {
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

function realmIndex(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8 ? value : invalid()
}

function label(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : invalid()
}

function readCultivation(value: unknown, readLook: (value: unknown) => CultivationPaperDoll): ChatCultivationStatus {
  const row = record(value)
  const { activity, ascended } = row
  if (typeof ascended !== 'boolean' || (activity !== 'idle' && activity !== 'meditate' && activity !== 'hunt' && activity !== 'boss')) invalid()
  const status: ChatCultivationStatus = {
    realm: realmIndex(row.realm), ascended, activity, realmName: label(row.realmName), stageName: label(row.stageName),
    look: readLook(row.look),
  }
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
  const statuses = new Map<string, ChatGameStatus>()
  let readLook: typeof import('./v3-cultivation').readCultivationLook | undefined
  for (const value of list) {
    const row = record(value)
    if (typeof row.userId !== 'string' || !requested.has(row.userId) || statuses.has(row.userId)) invalid()
    const status: ChatGameStatus = {}
    if (row.cultivation !== undefined) {
      readLook ??= (await import('./v3-cultivation')).readCultivationLook
      // A newer appearance or activity must not hide the other authors in this batch.
      try {
        status.cultivation = readCultivation(row.cultivation, readLook)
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
