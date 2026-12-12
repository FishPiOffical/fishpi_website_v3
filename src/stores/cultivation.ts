import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { readCultivation, readCultivationCatalog, readCultivationPaymentReceipt, writeCultivationReceipt, type CultivationCatalog, type CultivationInput, type GuildStudyInput, type CultivationPayment, type CultivationRefinedPill, type CultivationState } from '@/api/v3-cultivation'
import { useAuthStore } from './auth'
import { kilnFormula, type KilnRecipe } from '@/components/cultivation/materialDescription'

function isCultivationPayment(input: CultivationInput): input is CultivationPayment {
  return input.action === 'gear-buy' || input.action === 'artifact-draw' || input.action === 'trip-print' || input.action === 'trip-frame-buy' || input.action === 'supply-buy'
}

function paymentSelection(order: CultivationPayment) {
  if (order.action === 'supply-buy') return JSON.stringify([order.action, order.item, order.realm, order.price, order.date])
  if (order.action === 'trip-frame-buy') return JSON.stringify([order.action, order.price])
  if (order.action === 'trip-print') return JSON.stringify([order.action, order.source, order.edition, order.frame,
    order.inscription, order.signature, order.price])
  return JSON.stringify(order.action === 'gear-buy'
    ? [order.action, order.item, order.revision, order.price]
    : [order.action, order.artifact, order.price])
}

function isGuildStudy(input: CultivationInput): input is GuildStudyInput {
  return input.action === 'guild-publish' || input.action === 'guild-contribute'
    || (input.action === 'guild-craft' && input.guildId !== undefined)
}

function receiptSelection(input: CultivationInput) {
  if (input.action === 'guild-contribute') return JSON.stringify([input.action, input.guildId, input.theme, input.realm, input.date])
  if (input.action === 'guild-craft' && input.guildId) return JSON.stringify([input.action, input.guildId, input.theme, input.realm])
  if (input.action === 'guild-publish') return JSON.stringify([input.action, input.guildId])
  if (input.action === 'recycle') return JSON.stringify([input.action, input.stones,
    input.items.map(item => 'instanceId' in item ? [item.instanceId] : [item.realm, item.item, item.grade, item.quantity])])
  if (isCultivationPayment(input)) return paymentSelection(input)
}

function parseKilnPlan(raw: string): KilnRecipe | undefined {
  try {
    const plan = JSON.parse(raw)
    if (plan && Number.isInteger(plan.realm) && typeof plan.pill === 'string' && Number.isInteger(plan.grade)
      && (plan.recipe === undefined || typeof plan.recipe === 'string')) {
      return { realm: plan.realm, pill: plan.pill, grade: plan.grade, ...(plan.recipe ? { recipe: plan.recipe } : {}) }
    }
  } catch { /* 本地备料单损坏，玩家仍能重新选方。 */ }
}

export const useCultivationStore = defineStore('cultivation', () => {
  const auth = useAuthStore()
  const owner = computed(() => [auth.account?.oId, !!auth.accessToken, getAuthContextVersion()].join('|'))
  const catalog = shallowRef<CultivationCatalog | null>(null)
  const state = shallowRef<CultivationState | null>(null)
  const kilnPlan = shallowRef<KilnRecipe>()
  const kilnKey = computed(() => auth.isLoggedIn && auth.account?.oId ? 'fishpi.cultivation.kiln.v1.' + auth.account.oId : '')
  let kilnMemoryOnly = false
  function setKilnPlan(choice?: KilnRecipe) {
    if (!kilnKey.value) return
    kilnPlan.value = choice && { realm: choice.realm, pill: choice.pill, grade: choice.grade, ...(choice.recipe ? { recipe: choice.recipe } : {}) }
    try {
      if (kilnPlan.value) window.localStorage.setItem(kilnKey.value, JSON.stringify(kilnPlan.value))
      else window.localStorage.removeItem(kilnKey.value)
      kilnMemoryOnly = false
    } catch { kilnMemoryOnly = true }
  }
  function syncKilnPlan() {
    if (!kilnKey.value || !state.value || !catalog.value) return
    if (!kilnMemoryOnly) {
      let raw: string | null | undefined
      try { raw = window.localStorage.getItem(kilnKey.value) } catch { kilnMemoryOnly = true }
      if (raw !== undefined) {
        kilnPlan.value = raw === null ? undefined : parseKilnPlan(raw)
        if (raw !== null && !kilnPlan.value) setKilnPlan()
      }
    }
    const plan = kilnPlan.value
    if (plan && (plan.realm !== state.value.realm || !catalog.value.realms.some(r => r.id === plan.realm)
      || !kilnFormula(catalog.value, plan))) setKilnPlan()
  }
  function onKilnStorage(event: StorageEvent) {
    if (event.key === kilnKey.value || event.key === null) syncKilnPlan()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onKilnStorage)
    onScopeDispose(() => window.removeEventListener('storage', onKilnStorage))
  }
  const pending = shallowRef<{ input: CultivationInput; key: string; trialFailures?: number } | null>(null)
  const receivedAt = ref(0)
  const loading = ref(false), busy = ref(false), readError = ref(''), message = ref('')
  const refined = shallowRef<CultivationRefinedPill | null>(null)
  const converted = shallowRef<CultivationRefinedPill | null>(null)
  const forgedItem = ref('')
  const noticeAction = ref<CultivationInput['action']>()
  const refining = computed(() => busy.value && pending.value?.input.action === 'refine')
  const pendingPayment = computed(() => !!pending.value && isCultivationPayment(pending.value.input))
  // 查无记录只代表查询当时尚未成交。同一选择重新确认时复用原键，避免迟到的旧单再扣一次。
  const unrecordedReceipts = new Map<string, string>()
  let sequence = 0, uncertain = false
  let catalogNeedsRefresh = false

  watch(owner, () => {
    sequence++
    kilnPlan.value = undefined
    kilnMemoryOnly = false
    receivedAt.value = 0
    state.value = catalog.value = pending.value = null
    unrecordedReceipts.clear()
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
      const [directory, snapshot] = await Promise.all([
        catalogNeedsRefresh || !catalog.value ? readCultivationCatalog() : catalog.value,
        // serverNow 属于本人快照；目录晚到的时间也要从调息中扣除。
        Promise.resolve(readCultivation()).then(player => ({ player, receivedAt: Date.now() })),
      ])
      if (sequence === seq) {
        catalog.value = directory
        catalogNeedsRefresh = false
        state.value = snapshot.player
        syncKilnPlan()
        receivedAt.value = snapshot.receivedAt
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
  async function execute(recover: boolean) {
    const command = pending.value
    if (!command || busy.value || !auth.isLoggedIn) return
    const actor = owner.value
    const input = command.input
    const recycling = input.action === 'recycle'
    const studying = isGuildStudy(input)
    const lookupHint = studying ? '查询不会重新提交或扣料。' : recycling ? '查询不会回收物品。'
      : input.action === 'trip-print' || input.action === 'trip-frame-buy' || input.action === 'supply-buy'
        ? '查询不会扣游园币。' : '查询不会扣分或使用抽数。'
    const lookup = recover && (studying || recycling || isCultivationPayment(input))
    busy.value = true
    try {
      if (recover && input.action === 'breakthrough') {
        // 同境失败后调息可能已经结束。先辨认原轮次，避免用旧选择参加下一轮。
        await load()
        const player = state.value
        if (command !== pending.value || !player || loading.value || readError.value) return
        if (player.ascended || player.realm > input.realm || (player.realm === input.realm
            && command.trialFailures !== undefined && player.trial.failures > command.trialFailures)) {
          pending.value = null
          uncertain = false
          if (player.ascended) message.value = '已核对，角色已飞升。'
          else if (player.realm !== input.realm) message.value = '已核对，本轮渡劫已结束，当前境界为' + player.realmName + '。'
          else message.value = '已核对，本轮渡劫未过。' + (player.trial.readyAt > player.serverNow ? '当前正在调息。' : '调息已结束，可重新选择后渡劫。')
          return
        }
        if (player.realm !== input.realm || player.trial.failures !== command.trialFailures) {
          message.value = '暂时无法核实原渡劫轮次，请稍后核对。'
          return
        }
      }
      const result = lookup
        ? await readCultivationPaymentReceipt(input, command.key)
        : await writeCultivationReceipt(input, command.key)
      if (command !== pending.value) return
      pending.value = null
      uncertain = false
      if (!result) {
        const selection = receiptSelection(input)
        if (lookup && selection) unrecordedReceipts.set(selection, command.key)
        message.value = studying ? '未查到这次宗门记录，请查看最新进度后再决定是否提交。'
          : recycling ? '未查到这次的回收记录。如需回收，请重新确认。'
          : '未查到这次操作的成交记录。如需购买，请重新确认。'
        await load({ refreshCatalog: true })
        return
      }
      message.value = result.message
      noticeAction.value = command.input.action
      if (command.input.action === 'refine') {
        refined.value = result.refined
        // 只在对应炉次确认成功后收起备料，不覆盖另一窗口后来换选的丹方。
        syncKilnPlan()
        const plan = kilnPlan.value
        if (plan && plan.realm === command.input.realm && plan.pill === command.input.pill
          && plan.grade === command.input.grade && plan.recipe === command.input.recipe) setKilnPlan()
      }
      if (result.converted) converted.value = result.converted
      if (command.input.action === 'gear-forge') forgedItem.value = result.instanceId ?? ''
      await load()
    } catch (e) {
      if (command !== pending.value) return
      if (lookup) {
        message.value = '暂时无法核实上次结果，请稍后再查。' + lookupHint
        return
      }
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
        const realmChanged = (purchase.realm !== undefined && state.value.realm !== purchase.realm)
          || (purchase.ascended !== undefined && state.value.ascended !== purchase.ascended)
        if (level >= purchase.level || realmChanged || (next && (next.level !== purchase.level || next.cost !== purchase.cost
            || !next.unlocked || state.value.stones < purchase.cost))) {
          pending.value = null
          uncertain = false
          message.value = level >= purchase.level ? '已核对当前阵法等级。' : realmChanged ? '境界已变化，请查看新的每日修为收益并重新确认。' : e.message
        }
        return
      }
      const paid = isCultivationPayment(purchase)
      const crafting = purchase.action === 'refine' || purchase.action === 'gear-forge' || purchase.action === 'artifact-convert'
      const equipmentWork = purchase.action === 'gear-reforge' || purchase.action === 'gear-engrave'
      // 服务端先重放同键成功回执。这些业务拒绝可结束原命令，后续只重读积分、库存和目录。
      const rejected = e instanceof ApiError && e.status === 409 && (
        (purchase.action === 'guild-leave' && e.code === 'guild_membership_changed')
        || ((purchase.action === 'use' || purchase.action === 'breakthrough' || crafting || equipmentWork) && e.code === 'cultivation_unavailable')
      )
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429
          && (!uncertain || rejected) && e.code !== 'invalid_response') {
        pending.value = null
        uncertain = false
        message.value = e.message
        await load({ refreshCatalog: paid || recycling || purchase.action === 'formation-upgrade' })
      } else {
        uncertain = true
        if (studying) {
          message.value = '尚未收到宗门结果。' + lookupHint
        } else if (paid || recycling) {
          message.value = '尚未收到成交结果。' + lookupHint
        } else if (purchase.action === 'breakthrough') {
          message.value = '尚未确认渡劫结果。核对会先查看本轮是否结束。已结束时只显示当前状态，仍是原轮且上次未结算时，会按原选择再试一次。'
        } else if (purchase.action === 'use') {
          message.value = '尚未确认服丹结果。核对时会取回已服用的结果。若上次未服用且仍可服用，会按原选择服用一枚。'
        } else if (crafting) {
          message.value = '尚未确认制作结果。核对时会取回已制成的丹药或装备。若上次未制成且材料足够，会按原选择制作一次。'
        } else if (equipmentWork) {
          message.value = '尚未确认这件装备的加工结果。核对时会取回原结果。若上次未加工且材料足够，会对原来选的那件加工一次。'
        } else {
          message.value = '尚未确认这次操作的结果。请用原操作核对，材料和奖励只结算一次。'
        }
      }
    } finally {
      if (owner.value === actor) busy.value = false
    }
  }
  function retry() {
    return execute(true)
  }
  function submit(input: CultivationInput) {
    if (pending.value || busy.value || loading.value || readError.value || !state.value || !auth.isLoggedIn) return
    if (input.action === 'supply-buy') {
      const shop = state.value.journey.supplies
      const offer = shop?.items.find(item => item.id === input.item)
      if (!shop || shop.realm !== input.realm || shop.date !== input.date || offer?.price !== input.price) {
        noticeAction.value = undefined
        message.value = '驿站补给报价已变化，请查看当前报价后重新确认。'
        return load()
      }
    }
    const snapshot = input.action === 'recycle' ? { ...input, items: input.items.map(item => ({ ...item })) }
      : input.action === 'gear-look' && 'face' in input && input.face ? { ...input, face: { ...input.face } }
        : { ...input }
    const selection = receiptSelection(input)
    const key = selection && unrecordedReceipts.get(selection)
    if (selection) unrecordedReceipts.delete(selection)
    pending.value = { input: snapshot, key: key || profileOperationKey(),
      ...(input.action === 'breakthrough' ? { trialFailures: state.value.trial.failures } : {}) }
    if (input.action === 'refine') refined.value = null
    if (input.action === 'gear-forge') forgedItem.value = ''
    converted.value = null
    noticeAction.value = undefined
    message.value = ''
    uncertain = false
    return execute(false)
  }
  return { owner, state, catalog, kilnPlan, setKilnPlan, receivedAt, pending, pendingPayment, loading, busy, readError, message, refined, converted, forgedItem, refining, noticeAction, load, submit, retry }
})
