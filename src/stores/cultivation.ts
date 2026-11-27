import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { readCultivation, readCultivationCatalog, writeCultivation, type CultivationCatalog, type CultivationInput, type CultivationState } from '@/api/v3-cultivation'
import { useAuthStore } from './auth'

export const useCultivationStore = defineStore('cultivation', () => {
  const auth = useAuthStore()
  const owner = computed(() => [auth.account?.oId, !!auth.accessToken, getAuthContextVersion()].join('|'))
  const catalog = shallowRef<CultivationCatalog | null>(null)
  const state = shallowRef<CultivationState | null>(null)
  const pending = shallowRef<{ input: CultivationInput; key: string } | null>(null)
  const receivedAt = ref(0)
  const loading = ref(false), busy = ref(false), readError = ref(''), message = ref('')
  let sequence = 0, uncertain = false

  watch(owner, () => {
    sequence++
    receivedAt.value = 0
    state.value = catalog.value = pending.value = null
    busy.value = loading.value = uncertain = false
    readError.value = message.value = ''
  }, { flush: 'sync' })

  async function load() {
    if (import.meta.env.SSR || !auth.isLoggedIn) return
    const seq = ++sequence
    loading.value = true
    readError.value = ''
    try {
      const [directory, player] = await Promise.all([catalog.value ?? readCultivationCatalog(), readCultivation()])
      if (sequence === seq) {
        catalog.value = directory
        state.value = player
        receivedAt.value = Date.now()
      }
    } catch (e) {
      if (sequence === seq) {
        state.value = null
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
      const result = await writeCultivation(command.input, command.key)
      if (command !== pending.value) return
      pending.value = null
      message.value = result
      uncertain = false
      await load()
    } catch (e) {
      if (command !== pending.value) return
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429 && !uncertain && e.code !== 'invalid_response') {
        pending.value = null
        if (command.input.action === 'gear-buy') catalog.value = null
        message.value = e.message
        await load()
      } else {
        uncertain = true
        message.value = '尚未确认这次操作的结果。请用原操作核对，材料和奖励只结算一次。'
      }
    } finally {
      if (owner.value === actor) busy.value = false
    }
  }
  function submit(input: CultivationInput) {
    if (pending.value || busy.value || loading.value || !state.value || !auth.isLoggedIn) return
    pending.value = { input: { ...input }, key: profileOperationKey() }
    message.value = ''
    uncertain = false
    return retry()
  }
  return { owner, state, catalog, receivedAt, pending, loading, busy, readError, message, load, submit, retry }
})
