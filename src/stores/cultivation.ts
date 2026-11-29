import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { readCultivation, readCultivationCatalog, writeCultivationReceipt, type CultivationCatalog, type CultivationInput, type CultivationRefinedPill, type CultivationState } from '@/api/v3-cultivation'
import { useAuthStore } from './auth'

export const useCultivationStore = defineStore('cultivation', () => {
  const auth = useAuthStore()
  const owner = computed(() => [auth.account?.oId, !!auth.accessToken, getAuthContextVersion()].join('|'))
  const catalog = shallowRef<CultivationCatalog | null>(null)
  const state = shallowRef<CultivationState | null>(null)
  const pending = shallowRef<{ input: CultivationInput; key: string } | null>(null)
  const receivedAt = ref(0)
  const loading = ref(false), busy = ref(false), readError = ref(''), message = ref('')
  const refined = shallowRef<CultivationRefinedPill | null>(null)
  const converted = shallowRef<CultivationRefinedPill | null>(null)
  const forgedItem = ref('')
  const noticeAction = ref<CultivationInput['action']>()
  const refining = computed(() => busy.value && pending.value?.input.action === 'refine')
  let sequence = 0, uncertain = false
  let catalogNeedsRefresh = false

  watch(owner, () => {
    sequence++
    receivedAt.value = 0
    state.value = catalog.value = pending.value = null
    catalogNeedsRefresh = false
    refined.value = null
    converted.value = null
    forgedItem.value = ''
    noticeAction.value = undefined
    busy.value = loading.value = uncertain = false
    readError.value = message.value = ''
  }, { flush: 'sync' })

  async function load({ refreshCatalog = false, background = false } = {}) {
    if (import.meta.env.SSR || !auth.isLoggedIn) return
    if (refreshCatalog) catalogNeedsRefresh = true
    const seq = ++sequence
    loading.value = true
    readError.value = ''
    try {
      const [directory, player] = await Promise.all([
        catalogNeedsRefresh || !catalog.value ? readCultivationCatalog() : catalog.value,
        readCultivation(),
      ])
      if (sequence === seq) {
        catalog.value = directory
        catalogNeedsRefresh = false
        state.value = player
        receivedAt.value = Date.now()
      }
    } catch (e) {
      if (sequence === seq) {
        const transient = e instanceof ApiError && e.code !== 'invalid_response'
          && (e.status === 0 || e.status === 408 || e.status >= 500)
        if (!background || !transient) state.value = null
        readError.value = e instanceof Error ? e.message : '洞府读取失败'
      }
    } finally {
      if (sequence === seq) loading.value = false
    }
  }
  async function retry() {
    const command = pending.value
    if (!command || busy.value || !auth.isLoggedIn) return
    const actor = owner.value
    busy.value = true
    try {
      const result = await writeCultivationReceipt(command.input, command.key)
      if (command !== pending.value) return
      pending.value = null
      message.value = result.message
      noticeAction.value = command.input.action
      if (command.input.action === 'refine') refined.value = result.refined
      if (result.converted) converted.value = result.converted
      if (command.input.action === 'gear-forge') forgedItem.value = result.instanceId ?? ''
      uncertain = false
      await load()
    } catch (e) {
      if (command !== pending.value) return
      const purchase = command.input
      if (uncertain && e instanceof ApiError && e.status === 409 &&
          (((purchase.action === 'trip-accept' || purchase.action === 'trip-cancel') && e.code === 'cultivation_journey_conflict')
            || ((purchase.action === 'boss-join' || purchase.action === 'attack') && e.code === 'cultivation_world_conflict'))) {
        await load()
        const player = state.value
        if (pending.value !== command || !player) return
        const { journey, world } = player
        if ('ticket' in purchase) {
          if (journey.outgoing?.ticket === purchase.ticket || journey.incoming.some(row => row.ticket === purchase.ticket)) return
        } else if (world.region === purchase.region) {
          const boss = world.monsters.find(row => row.target === 'elite')
          if (!boss || (boss.generation === purchase.generation && boss.hp > 0)) return
        }
        pending.value = null
        uncertain = false
        message.value = e.message
        return
      }
      if (uncertain && (purchase.action === 'path-discipline' || purchase.action === 'path-oath' || purchase.action === 'path-refine')
          && e instanceof ApiError && e.status === 409 && e.code === 'cultivation_unavailable') {
        await load()
        const path = state.value?.path
        if (pending.value !== command || !path) return
        const settled = purchase.action === 'path-discipline' ? !!path.discipline
          : purchase.action === 'path-oath' ? !!path.oath : path.level >= purchase.level
        if (settled) {
          pending.value = null
          uncertain = false
          message.value = '已核对角色当前的修行路线与功法。'
        }
        return
      }
      if (uncertain && purchase.action === 'formation-upgrade' && e instanceof ApiError
          && e.status === 409 && e.code === 'cultivation_unavailable') {
        await load({ refreshCatalog: true })
        if (pending.value !== command || !state.value?.formation) return
        const { level, next } = state.value.formation
        const realmChanged = purchase.realm !== undefined && state.value.realm !== purchase.realm
        if (level >= purchase.level || realmChanged || (next && (next.level !== purchase.level || next.cost !== purchase.cost
            || !next.unlocked || state.value.stones < purchase.cost))) {
          pending.value = null
          uncertain = false
          message.value = level >= purchase.level ? '已核对当前阵法等级。' : realmChanged ? '境界已变化，请查看新的每日修为收益并重新确认。' : e.message
        }
        return
      }
      if (uncertain && purchase.action === 'gear-buy' && e instanceof ApiError && e.status === 409
          && ['quote_changed', 'already_owned', 'insufficient_points'].includes(e.code ?? '')) {
        // 永久权益只能获得一次。恢复时以本人最新库存和目录核实结果，读失败继续保留原键。
        await load({ refreshCatalog: true })
        if (pending.value !== command || !state.value || !catalog.value) return
        const owned = state.value.gear.owned.some(item => item.id === purchase.item)
        const quote = catalog.value.gear.items.find(item => item.id === purchase.item)
        if (owned || (quote && (quote.revision !== purchase.revision || quote.price !== purchase.price
            || state.value.gear.points < quote.price))) {
          pending.value = null
          uncertain = false
          message.value = owned ? '已确认这件物品在衣橱中。' : e.message
        }
        return
      }
      const crafting = purchase.action === 'refine' || purchase.action === 'gear-forge' || purchase.action === 'artifact-convert'
      // 同键成功会先重放原回执，这两种业务拒绝表明原操作没有结算。
      const rejected = e instanceof ApiError && e.status === 409 && (
        (purchase.action === 'guild-leave' && e.code === 'guild_membership_changed')
        || (crafting && e.code === 'cultivation_unavailable')
      )
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429
          && (!uncertain || rejected) && e.code !== 'invalid_response') {
        pending.value = null
        uncertain = false
        message.value = e.message
        await load({ refreshCatalog: purchase.action === 'gear-buy' || purchase.action === 'formation-upgrade' || purchase.action === 'artifact-draw' })
      } else {
        uncertain = true
        message.value = crafting
          ? '尚未确认制作结果。核对时会取回已制成的丹药或装备。若上次未制成且材料足够，会按原选择制作一次。'
          : '尚未确认这次操作的结果。请用原操作核对，材料和奖励只结算一次。'
      }
    } finally {
      if (owner.value === actor) busy.value = false
    }
  }
  function submit(input: CultivationInput) {
    if (pending.value || busy.value || loading.value || readError.value || !state.value || !auth.isLoggedIn) return
    const snapshot = input.action === 'gear-look' && 'face' in input && input.face
      ? { ...input, face: { ...input.face } }
      : { ...input }
    pending.value = { input: snapshot, key: profileOperationKey() }
    if (input.action === 'refine') refined.value = null
    forgedItem.value = ''
    converted.value = null
    noticeAction.value = undefined
    message.value = ''
    uncertain = false
    return retry()
  }
  return { owner, state, catalog, receivedAt, pending, loading, busy, readError, message, refined, converted, forgedItem, refining, noticeAction, load, submit, retry }
})
