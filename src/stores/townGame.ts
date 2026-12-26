import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { sendGameCommand, type GameArea, type GameInput } from '@/api/town-game'
import { fpConfirm } from '@/composables/useDialog'
import { useAuthStore } from './auth'

// 只在同一个 Pinia 实例内提示跨页面未核对的仓库写入。换号时由 pending 的同步观察清除。
const useFarmWrites = defineStore('farmWrites', () => ({ farm: ref(false), town: ref(false) }))

type Command = { action: string; input: GameInput; key: string }
type Confirmation = { title: string; message: string }

function canRefreshConflict(area: GameArea, action: string, reason: ApiError) {
  if (reason.status !== 409) return false
  if (area === 'farm' && reason.code === 'farm_changed') {
    return ['seed-join', 'seed-rotate', 'seed-finish', 'seed-leave',
      'shop-start', 'shop-first', 'shop-finish', 'shop-leave'].includes(action)
  }
  if (area === 'town/pond' && reason.code === 'pond_changed') {
    return ['light-start', 'light-finish', 'light-cancel', 'scenery'].includes(action)
  }
  return area === 'town' && reason.code === 'town_changed'
    && ['post-start', 'post-stamp', 'post-give', 'post-cancel',
      'shift-start', 'shift-pass', 'shift-serve', 'shift-cancel',
      'guide-start', 'guide-ring', 'guide-find', 'guide-cancel',
      'host-start', 'host-menu', 'host-serve', 'host-return', 'host-cancel',
      'exhibit-start', 'exhibit-revisit', 'exhibit-bind', 'exhibit-cancel',
      'fair-start', 'fair-send', 'fair-help', 'fair-finish', 'fair-cancel', 'fair-visit'].includes(action)
}

/** 农场、小镇和池塘各自保留未确认命令。回执只作提示，成功后只读回当前状态。 */
export function townGame<T extends { revision: number; serverNow: number }>(area: GameArea, read: () => Promise<T>) {
  const auth = useAuthStore()
  const identity = computed(() => !import.meta.env.SSR && auth.accessToken && auth.account?.oId
    ? getAuthContextVersion() + ':' + auth.account.oId : '')
  const state = shallowRef<T | null>(null)
  const receivedAt = ref(0)
  const busy = ref(false), loading = ref(false), confirming = ref(false)
  const pending = shallowRef<Command | null>(null)
  const writes = useFarmWrites()
  watch(pending, command => {
    if (area === 'town/pond') return
    writes[area] = !!command && (area === 'farm' ? command.action !== 'help' : 'farmRevision' in command.input)
  }, { flush: 'sync' })
  const crossPending = computed(() => area === 'farm' ? writes.town : area === 'town' && writes.farm)
  const error = ref(''), notice = ref(''), stale = ref(false)
  const blocked = computed(() => !state.value || !identity.value || !!pending.value || busy.value
    || confirming.value || loading.value || stale.value || (area === 'farm' && crossPending.value))
  let active = false, epoch = 0, sequence = 0
  let confirmation: AbortController | null = null

  function clear() {
    ++sequence
    confirmation?.abort()
    confirmation = null
    confirming.value = false
    state.value = null
    receivedAt.value = 0
    loading.value = stale.value = false
    error.value = notice.value = ''
  }

  function leave() {
    active = false
    clear()
  }

  watch(identity, () => {
    ++epoch
    clear()
    pending.value = null
    busy.value = false
    if (active && identity.value) void reload()
  }, { flush: 'sync' })

  async function reload() {
    if (!active || !identity.value || confirming.value) return
    // 写后重读时保留刚收到的提示。下次主动查收时，好友可能已应答，旧回执不能再描述现状。
    if (!busy.value) notice.value = ''
    const serial = ++sequence
    loading.value = true
    error.value = ''
    try {
      const next = await read()
      if (serial !== sequence) return
      state.value = next
      receivedAt.value = Date.now()
      stale.value = false
    } catch (reason) {
      if (serial !== sequence) return
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) state.value = null
      stale.value = true
      error.value = reason instanceof Error ? reason.message : '当前进度读取失败'
    } finally {
      if (serial === sequence) loading.value = false
    }
  }

  function enter() {
    active = true
    return reload()
  }

  async function execute(command: Command, recovering: boolean) {
    const generation = epoch
    busy.value = true
    pending.value = command
    notice.value = error.value = ''
    try {
      const result = await sendGameCommand(area, command.action, command.input, command.key)
      if (epoch !== generation) return false
      pending.value = null
      notice.value = result.message
      if (active) await reload()
      return epoch === generation
    } catch (reason) {
      if (epoch !== generation) return false
      // 只有上述不花资产的小游戏可在原键确认冲突、重读成功后换一轮。
      // 比如车辆已被占用。未知结果、读取失败、真实交易一律保留原命令。
      if (recovering && active && reason instanceof ApiError && canRefreshConflict(area, command.action, reason)) {
        stale.value = true
        await reload()
        if (epoch === generation && active && !stale.value && state.value && pending.value === command) {
          pending.value = null
          notice.value = reason.message
        }
        return false
      }
      if (!recovering && reason instanceof ApiError && reason.status >= 400 && reason.status < 500
        && reason.status !== 408 && reason.code !== 'operation_outcome_unknown') {
        pending.value = null
        if ([401, 403, 409].includes(reason.status)) stale.value = true
      }
      error.value = reason instanceof Error ? reason.message : '操作尚未确认'
      return false
    } finally {
      if (epoch === generation) busy.value = false
    }
  }

  async function submit(action: string, input: GameInput = {}, confirm?: Confirmation) {
    if (!active || blocked.value || !state.value) return false
    if (crossPending.value && 'farmRevision' in input) return false
    const current = state.value
    // 帮好友时校验对方的版本，其他写入均绑定当前显示的存档。
    const revision = action === 'help' ? input.revision : current.revision
    if (typeof revision !== 'number') return false
    // 确认前复制数量表和有序选项，保留数组形状，核对原操作时不能跟着草稿变。
    const snapshot = Object.fromEntries(Object.entries(input).map(([field, value]) =>
      [field, Array.isArray(value) ? Object.freeze([...value]) : typeof value === 'object' ? Object.freeze({ ...value }) : value]))
    // 小院与农场共用。只有读懂了这一版种子册，才允许批量照料含新品种的地块。
    if (area === 'farm' && 'nursery' in current && current.nursery
        && ['water', 'fertilize', 'harvest'].includes(action)) snapshot.nurseryVersion = 1
    const command: Command = { action, input: Object.freeze({ ...snapshot, revision }), key: profileOperationKey() }
    if (confirm) {
      const controller = new AbortController()
      confirmation = controller
      confirming.value = true
      try {
        const accepted = await fpConfirm({ ...confirm, confirmText: confirm.title, signal: controller.signal })
        if (!accepted || controller.signal.aborted || state.value !== current) return false
      } finally {
        if (confirmation === controller) {
          confirmation = null
          confirming.value = false
        }
      }
    }
    return blocked.value || (crossPending.value && 'farmRevision' in input) ? false : execute(command, false)
  }

  async function recover() {
    if (!active || !identity.value || busy.value || loading.value || !pending.value) return false
    return execute(pending.value, true)
  }

  return { identity, state, receivedAt, busy, pending, confirming, blocked, crossPending, loading, error, notice, stale,
    enter, leave, reload, submit, recover }
}
