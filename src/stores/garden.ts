import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { getGarden, writeGarden, type GardenData, type GardenInput, type GardenTab } from '@/api/v3-garden'
import { useAuthStore } from './auth'

type Command = { action: string; input: GardenInput; key: string }
type Target = { tab: GardenTab; page: number; id: string }

export const useGardenStore = defineStore('garden', () => {
  const auth = useAuthStore()
  const identity = computed(() => !import.meta.env.SSR && auth.accessToken && auth.account?.oId
    ? getAuthContextVersion() + ':' + auth.account.oId : '')
  const states = shallowRef<Partial<GardenData>>({})
  const loading = ref(false)
  const busy = ref(false)
  const error = ref('')
  const chatError = ref('')
  const chatConfirmed = ref('')
  const pending = shallowRef<Command | null>(null)
  let target: Target | null = null
  let epoch = 0
  let sequence = 0

  function leave() {
    sequence++
    target = null
    states.value = {}
    loading.value = false
    error.value = ''
  }

  watch(identity, () => {
    epoch++
    leave()
    pending.value = null
    chatError.value = ''
    chatConfirmed.value = ''
    busy.value = false
  }, { flush: 'sync' })

  async function load(tab: GardenTab, page = 1, id = '') {
    if (!identity.value) return
    const serial = ++sequence
    target = { tab, page, id }
    states.value = {}
    loading.value = true
    error.value = ''
    try {
      const [wallet, current] = await Promise.all([
        getGarden('wallet', tab === 'wallet' ? page : 1),
        tab === 'wallet' ? null : getGarden(tab, page, id),
      ])
      if (sequence === serial) states.value = current ? { wallet, [tab]: current } : { wallet }
    } catch (reason) {
      if (sequence === serial) error.value = reason instanceof Error ? reason.message : '游园数据读取失败'
    } finally {
      if (sequence === serial) loading.value = false
    }
  }

  // 聊天抽屉可能覆盖正在填写的游园页面。只刷新已挂载页面的余额和红包，不切换页签或卸载表单。
  async function refreshAfterClaim() {
    const current = target
    if (!current || loading.value) return
    const serial = ++sequence
    try {
      const [wallet, envelope] = await Promise.all([
        getGarden('wallet', current.tab === 'wallet' ? current.page : 1),
        current.tab === 'envelope' ? getGarden('envelope', current.page, current.id) : null,
      ])
      if (sequence === serial) states.value = { ...states.value, wallet, ...(envelope ? { envelope } : {}) }
    } catch {
      if (sequence === serial) error.value = '领取已确认，游园页面未能刷新，请重新读取。'
    }
  }

  async function execute(command: Command, recovering: boolean, inline = false) {
    const generation = epoch
    const issue = inline ? chatError : error
    busy.value = true
    pending.value = command
    issue.value = ''
    try {
      const receipt = await writeGarden(command.action, command.input, command.key)
      if (epoch !== generation) return null
      // 交易已提交。即使重读失败也只重读数据，不能再次执行交易。
      pending.value = null
      if (inline) {
        chatConfirmed.value = receipt.id
        void refreshAfterClaim()
      } else if (target) await load(target.tab, target.page, target.id)
      return epoch === generation ? receipt : null
    } catch (reason) {
      if (epoch !== generation) return null
      if (!recovering && reason instanceof ApiError && reason.status >= 400 && reason.status < 500
        && reason.status !== 408 && reason.code !== 'operation_outcome_unknown') pending.value = null
      issue.value = reason instanceof Error ? reason.message : '游园操作未确认'
      return null
    } finally {
      if (epoch === generation) busy.value = false
    }
  }

  async function submit(action: string, input: GardenInput) {
    if (!identity.value || busy.value || loading.value || pending.value) return null
    const command = Object.freeze({ action, input: Object.freeze({ ...input }), key: profileOperationKey() })
    return execute(command, false)
  }

  async function recover() {
    if (!identity.value || busy.value || !pending.value) return null
    return execute(pending.value, true)
  }

  async function claimInChat(id: string, recovering = false) {
    if (!identity.value || !/^[a-f0-9]{32}$/.test(id) || busy.value || loading.value) return null
    if (recovering) {
      const original = pending.value
      if (original?.action !== 'envelope-claim' || original.input.id !== id) return null
      return execute(original, true, true)
    }
    if (pending.value || chatConfirmed.value === id) return null
    const command = Object.freeze({ action: 'envelope-claim', input: Object.freeze({ id }), key: profileOperationKey() })
    return execute(command, false, true)
  }

  return { identity, loading, busy, error, pending, load, submit, recover, leave, claimInChat, chatError, chatConfirmed,
    wallet: computed(() => states.value.wallet ?? null), envelope: computed(() => states.value.envelope ?? null),
    sect: computed(() => states.value.sect ?? null), garage: computed(() => states.value.garage ?? null),
    commission: computed(() => states.value.commission ?? null), market: computed(() => states.value.market ?? null) }
})
