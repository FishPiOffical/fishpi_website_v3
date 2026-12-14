import { defineStore, storeToRefs } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { prepareContestWrite, type ContestCommand } from '@/api/v3-contests'
import { profileOperationKey } from '@/api/v3-profile'
import { useAuthStore } from '@/stores/auth'

type Operation = ReturnType<typeof prepareContestWrite>

export const useV3ContestsStore = defineStore('v3-contests', () => {
  const { accessToken, account } = storeToRefs(useAuthStore())
  const busy = ref(false)
  // 同一身份跨页面保留尚未确认的命令，不保存选票、详情或历史回执。
  const current = shallowRef<Operation | null>(null)
  const pending = computed(() => current.value && Object.freeze({ id: current.value.id, command: current.value.command }))
  const lastSuccess = shallowRef<Readonly<{ id: string; kind: ContestCommand['kind'] }> | null>(null)
  const completed = computed(() => lastSuccess.value)
  let context = getAuthContextVersion()
  let actor = account.value?.oId

  function clear() {
    current.value = null
    lastSuccess.value = null
    busy.value = false
  }
  function syncIdentity() {
    const version = getAuthContextVersion()
    const next = account.value?.oId
    if (!accessToken.value || version !== context || actor !== next) clear()
    context = version
    actor = next
  }
  watch([accessToken, () => account.value?.oId], syncIdentity, { flush: 'sync' })
  onScopeDispose(clear)

  async function execute(operation: Operation, recovering: boolean) {
    busy.value = true
    current.value = operation
    try {
      await operation.send()
      syncIdentity()
      if (current.value !== operation) throw new ApiError('登录状态已变更', 401, 'stale_session')
      current.value = null
      lastSuccess.value = Object.freeze({ id: operation.id, kind: operation.command.kind })
    } catch (error) {
      syncIdentity()
      if (current.value !== operation) throw new ApiError('登录状态已变更', 401, 'stale_session')
      // 首次提交的明确拒绝允许修改。恢复时的拒绝无法证明此前的请求没有成功。
      if (!recovering && error instanceof ApiError && error.status >= 400 && error.status < 500 &&
        error.status !== 408 && error.code !== 'operation_outcome_unknown' && error.code !== 'invalid_response') {
        current.value = null
      }
      throw error
    } finally {
      if (!current.value || current.value === operation) busy.value = false
    }
  }

  function checkReady() {
    syncIdentity()
    if (import.meta.env.SSR || !accessToken.value || !actor) throw new ApiError('登录后可参与评选', 401)
    if (busy.value) throw new ApiError('正在提交，请稍候', 409)
  }
  async function run(id: string, command: ContestCommand) {
    checkReady()
    if (current.value) throw new ApiError('请先确认上次评选操作的结果', 409)
    await execute(prepareContestWrite(id, command, profileOperationKey()), false)
  }
  async function retry() {
    checkReady()
    if (!current.value) throw new ApiError('没有待确认的评选操作', 409)
    await execute(current.value, true)
  }
  return { busy, pending, completed, run, retry }
})
