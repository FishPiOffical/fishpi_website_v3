import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { useAuthStore } from './auth'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { readParking, writeParking, type ParkingInput, type ParkingState } from '@/api/v3-parking'
import { createGameRiskChallenge, verifyPetRiskChallenge, type PetRiskChallenge } from '@/api/v3-pets'

export const useParkingStore = defineStore('parking', () => {
  const auth = useAuthStore()
  const state = ref<ParkingState | null>(null), receivedAt = ref(0)
  const loading = ref(false), busy = ref(false), readError = ref(''), message = ref('')
  const pending = ref<{ input: ParkingInput; key: string } | null>(null)
  const scope = ref<'all' | 'following'>('all'), host = ref('')
  // 每页只记起始游标，翻回去时重新查询实时空位。
  const cursors = shallowRef([''])
  const page = computed(() => cursors.value.length)
  let retryCursors: string[] | null = null
  const needsProof = ref(false), challenge = ref<PetRiskChallenge | null>(null)
  const checkedPaintOrders = new Map<string, string>()
  let generation = 0, readSequence = 0, uncertain = false
  const identity = () => [auth.account?.oId, !!auth.accessToken, getAuthContextVersion()].join('|')
  function resetPages() {
    readSequence++
    cursors.value = ['']
    retryCursors = null
    loading.value = false
    readError.value = ''
  }
  watch([scope, host], () => {
    resetPages()
    if (state.value) state.value = { ...state.value, spaces: [], next: '' }
  }, { flush: 'sync' })
  watch(identity, () => {
    resetPages()
    scope.value = 'all'; host.value = ''
    generation++; state.value = null; pending.value = null; challenge.value = null
    checkedPaintOrders.clear()
    busy.value = uncertain = needsProof.value = false; message.value = ''
  }, { flush: 'sync' })
  function canRead() { return !import.meta.env.SSR && !!auth.accessToken && !!auth.account?.oId }
  function load() { return readPage(cursors.value) }
  function changePage(target: number) {
    if (loading.value || busy.value || pending.value || host.value || !state.value) return
    if (target === page.value - 1 && target >= 1) return readPage(cursors.value.slice(0, -1))
    if (target === page.value + 1 && state.value.next) return readPage([...cursors.value, state.value.next])
  }
  function retry() {
    if (!loading.value && !busy.value && retryCursors) return readPage(retryCursors)
  }
  async function readPage(target: string[]) {
    if (!canRead()) return
    const seq = ++readSequence, actor = identity()
    retryCursors = null
    loading.value = true; readError.value = ''
    try {
      const result = await readParking(target.at(-1)!, scope.value, host.value)
      if (seq !== readSequence || actor !== identity()) return
      cursors.value = target
      state.value = result; receivedAt.value = Date.now()
      return result
    } catch (e) {
      if (seq === readSequence && actor === identity()) {
        retryCursors = target
        const denied = e instanceof ApiError && [401, 403, 404].includes(e.status)
        if (target.length === page.value || denied) state.value = null
        const reason = e instanceof Error ? e.message : '车位读取失败'
        readError.value = state.value ? `第 ${target.length} 页读取失败，${reason}` : reason
      }
    } finally { if (seq === readSequence) loading.value = false }
  }
  function paintOrder(input: Extract<ParkingInput, { action: 'paint-buy' }>) {
    return JSON.stringify([input.car, input.paint, input.expectedPrice])
  }
  async function run() {
    const cmd = pending.value
    if (!cmd || busy.value || !canRead()) return
    const gen = generation
    busy.value = true; message.value = ''
    try {
      if (uncertain && cmd.input.action === 'paint-buy') {
        const current = await load()
        if (gen !== generation) return
        if (!current?.paintShop) {
          message.value = '暂时无法核对车漆，请稍后再查。'
          return
        }
        const input = cmd.input
        const owned = current.paintShop.owned.some(item => item.car === input.car && item.paint === input.paint)
        if (!owned) checkedPaintOrders.set(paintOrder(input), cmd.key)
        message.value = owned ? '已在车库查到这款车漆。' : '车库里还没有这款车漆。如需购买，请重新确认。'
        pending.value = null; uncertain = false
        return
      }
      const amount = await writeParking(cmd.input, cmd.key)
      if (gen !== generation) return
      pending.value = null; uncertain = needsProof.value = false; challenge.value = null
      if (cmd.input.action === 'paint-buy') {
        message.value = '车漆已解锁并喷好，花费 ' + (-amount) + ' 游园币。'
      } else if (cmd.input.action === 'paint-equip') {
        message.value = cmd.input.paint ? '车漆已换好' : '已换回原厂车漆'
      } else {
        const labels = { starter: '初始车已入库', buy: '购车成功', park: '已停入车位', collect: '收车到账', ticket: '已贴条，车主到账', pardon: '本次停车已放行' }
        message.value = labels[cmd.input.action] + (['collect','ticket','buy'].includes(cmd.input.action) ? ' ' + amount + ' 游园币' : '')
      }
      await load()
    } catch (e) {
      if (gen !== generation) return
      message.value = e instanceof Error ? e.message : '操作结果待确认'
      if (e instanceof ApiError && e.code === 'parking_verification_required') needsProof.value = true
      else if (cmd.input.action === 'buy' && e instanceof ApiError && e.status === 429) {
        if (e.code === 'parking_rate_limited' && !uncertain) {
          pending.value = null
          message.value = '购车操作较频繁，请稍后再试。'
        } else {
          uncertain = true
          message.value = '购车结果尚未确认，请稍后继续原操作核对。'
        }
      }
      else if (!(e instanceof ApiError) || !e.status || e.status === 408 || e.status >= 500 || e.code === 'invalid_response') {
        uncertain = true
        message.value = cmd.input.action === 'paint-buy' ? '尚未收到购买结果，请核对已购车漆。查询不会扣币。' : '尚未确认操作结果，请继续原操作核对。'
      }
      else if (!uncertain && (e.status !== 429 || cmd.input.action === 'paint-buy')) {
        pending.value = null; challenge.value = null; needsProof.value = false
        if (e.status === 409 || e.status === 404) await load()
      }
    } finally { if (gen === generation) busy.value = false }
  }
  function submit(input: ParkingInput) {
    if (pending.value || busy.value || !canRead()) return
    const selection = input.action === 'paint-buy' ? paintOrder(input) : undefined
    const key = (selection && checkedPaintOrders.get(selection)) || profileOperationKey()
    if (selection) checkedPaintOrders.delete(selection)
    pending.value = { input, key }; uncertain = false
    return run()
  }
  async function verification(proof?: unknown) {
    const cmd = pending.value, gen = generation
    if (!cmd || busy.value || !needsProof.value || !canRead()) return
    busy.value = true
    try {
      if (proof && challenge.value) {
        await verifyPetRiskChallenge(challenge.value, proof)
      } else {
        const result = await createGameRiskChallenge('parking-start', cmd.key)
        if (gen !== generation) return
        if (!result.verified) { challenge.value = result; return }
      }
      if (gen === generation) { challenge.value = null; needsProof.value = false; message.value = '已验证，可以继续原停车操作' }
    } catch (e) {
      if (gen === generation) { challenge.value = null; message.value = e instanceof Error ? e.message : '验证失败' }
    } finally { if (gen === generation) busy.value = false }
  }
  function cancelVerifiedFailure() {
    if (needsProof.value && !uncertain && !busy.value) { pending.value = null; needsProof.value = false; challenge.value = null; message.value = '' }
  }
  return { scope, host, page, state, receivedAt, loading, busy, pending, message, readError, challenge, needsProof,
    load, changePage, retry, run, submit, verification, cancelVerifiedFailure }
})
