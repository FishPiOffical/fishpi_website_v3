import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useV3ActivityStore } from './v3Activity'
import { useAuthStore } from './auth'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { claimPointReward, fetchPointRewards, type PointRewards } from '@/api/v3-point-rewards'

export const usePointRewardsStore = defineStore('pointRewards', () => {
  const auth = useAuthStore(), activity = useV3ActivityStore()
  const identity = () => auth.accessToken && auth.account?.oId ? JSON.stringify([auth.account.oId, getAuthContextVersion()]) : ''
  const status = ref<PointRewards | null>(null), loading = ref(false), busy = ref(false)
  const error = ref(''), notice = ref(''), catchupDate = ref(''), revision = ref(0)
  const pendingDate = computed(() => catchupDate.value || activity.pending?.date || '')
  const needsConfirmation = computed(() => !catchupDate.value && activity.needsConfirmation)
  let controller: AbortController | undefined
  let pending: { date: string; key: string } | undefined
  function forget() { pending = undefined; catchupDate.value = '' }
  function cancelRead() {
    controller?.abort()
    controller = undefined
    status.value = null
    error.value = ''
    loading.value = false
  }
  watch(identity, () => {
    cancelRead()
    forget()
    busy.value = false
    notice.value = ''
  }, { flush: 'sync' })

  async function load() {
    const owner = identity()
    if (!owner || busy.value) return
    cancelRead()
    const read = controller = new AbortController()
    const current = () => controller === read && identity() === owner
    loading.value = true
    try {
      const data = await fetchPointRewards(read.signal)
      if (current()) status.value = data
    } catch (e) {
      if (current()) error.value = e instanceof Error ? e.message : '奖励进度读取失败'
    } finally {
      if (current()) loading.value = false
    }
  }

  async function claim(date: string, confirmed = false) {
    const owner = identity()
    if (!owner || busy.value || loading.value) return
    if (activity.busy) return
    if (pendingDate.value ? pendingDate.value !== date : !status.value?.days.some(d => d.date === date && d.claimable)) return
    // 昨日与首页共享同一条命令、原键和刷新信号，跨午夜仍按原日期核对。
    if (!pending && (activity.pending || status.value?.days[0]?.date === date)) {
      const receipt = activity.pending ? await activity.retry(confirmed) : await activity.claim(date)
      if (owner !== identity()) return
      notice.value = receipt ? '已领取 ' + receipt.amount + ' 积分' : activity.error
      if (!activity.pending) {
        revision.value++
        await load()
      }
      return
    }
    const retry = !!pending
    const command = pending ?? { date, key: profileOperationKey() }
    pending = command
    catchupDate.value = date
    busy.value = true
    notice.value = ''
    const current = () => pending === command && owner === identity()
    try {
      const amount = await claimPointReward(date, command.key)
      if (!current()) return
      forget()
      notice.value = '已领取 ' + amount + ' 积分'
      revision.value++
    } catch (e) {
      if (!current()) return
      if (e instanceof ApiError && ((!retry && [400, 403, 422].includes(e.status)) ||
          (e.status === 409 && ['reward_date_changed', 'reward_unavailable'].includes(e.code || '')))) {
        forget()
        notice.value = e.message
        revision.value++
      } else {
        notice.value = '领取结果待确认，请使用原请求核对。'
      }
    } finally {
      if (owner === identity()) busy.value = false
    }
    if (!pending && owner === identity()) await load()
  }
  return { status, loading, busy: computed(() => busy.value || activity.busy), error, notice,
    pendingDate, needsConfirmation, cancelConfirmation: activity.cancelConfirmation, revision, identity, load, claim, cancelRead }
})
