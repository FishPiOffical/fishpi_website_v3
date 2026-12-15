import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import {
  executeLimitedShop, readLimitedShop,
  type LimitedCommand, type LimitedInventory, type LimitedProduct, type LimitedProductId,
} from '@/api/v3-limited-shop'
import { useAuthStore } from './auth'

const rejectionMessages: Record<string, string> = {
  quote_changed: '报价已更新，请查看新价格后重新确认。',
  insufficient_points: '可用积分不足，请核对余额。',
  already_owned: '你已经拥有这枚永久勋章。',
  lighthouse_occupied: '本期灯塔已点亮，请在到期后再赞助。',
  appearance_required: '该外观尚未获得或已到期。',
}

export const useLimitedShopStore = defineStore('limited-shop', () => {
  const auth = useAuthStore()
  const open = ref(false)
  const selected = ref<LimitedProductId>('night-voyage')
  const inventory = shallowRef<LimitedInventory | null>(null)
  const product = computed(() => inventory.value?.list.find(p => p.productId === selected.value))
  const loading = ref(false), busy = ref(false)
  const error = ref(''), writeError = ref(''), notice = ref('')
  const confirming = shallowRef<Readonly<LimitedProduct> | null>(null)
  const pending = shallowRef<Readonly<LimitedCommand> | null>(null)
  const completed = shallowRef<{ kind: LimitedCommand['kind']; productId: LimitedProductId; version: number } | null>(null)
  const blocked = computed(() => loading.value || busy.value || !!pending.value || !inventory.value)
  let generation = 0, revision = 0
  let read: AbortController | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined

  function capture() {
    const version = getAuthContextVersion(), actor = auth.account?.oId, snapshot = generation
    return () => !import.meta.env.SSR && !!auth.accessToken && !!actor && actor === auth.account?.oId
      && snapshot === generation && version === getAuthContextVersion()
  }
  function clearRead() {
    read?.abort()
    clearTimeout(expiry)
    loading.value = false
    confirming.value = null
    inventory.value = null
    error.value = ''
  }
  function close() {
    open.value = false
    clearRead()
  }
  function show(id?: LimitedProductId) {
    selected.value = pending.value?.productId ?? id ?? 'night-voyage'
    open.value = true
    if (!pending.value) notice.value = writeError.value = ''
    if (!busy.value && !pending.value) void load()
  }
  // 只在最近的一项有效期结束时重新核对，避免用客户端时钟推断当前权益。
  function scheduleRefresh(value: LimitedInventory, start: number) {
    const expires = [...value.list.map(p => p.expiresAt), value.lighthouse?.expiresAt ?? 0]
      .filter(t => t > value.serverNow)
    if (!expires.length) return
    const due = start + Math.min(...expires) - value.serverNow
    const wake = () => {
      if (!open.value || value !== inventory.value) return
      const remaining = due - Date.now()
      if (remaining <= 0) void load()
      else expiry = setTimeout(wake, Math.min(remaining, 2_147_483_647))
    }
    wake()
  }
  async function load() {
    const valid = capture()
    if (!open.value || !valid() || busy.value) return
    clearRead()
    read = new AbortController()
    const { signal } = read
    loading.value = true
    try {
      const result = await readLimitedShop(signal)
      if (!valid() || signal.aborted) return
      inventory.value = result
      scheduleRefresh(result, Date.now())
    } catch (e) {
      if (valid() && !signal.aborted) error.value = e instanceof Error ? e.message : '限定外观读取失败'
    } finally {
      if (valid() && !signal.aborted) loading.value = false
    }
  }
  function canBuy(item: LimitedProduct) {
    const state = inventory.value
    if (!state || state.balance < item.price || !open.value || blocked.value) return false
    if (item.productId === 'moonrise') return !item.owned
    if (item.productId === 'lighthouse') return !item.owned && !state.lighthouse
    return true
  }
  function ask() {
    const item = product.value
    if (item && !confirming.value && canBuy(item)) confirming.value = Object.freeze({ ...item })
  }
  function confirm() {
    const item = confirming.value
    confirming.value = null
    if (!item || item.productId !== selected.value || !canBuy(item)) return
    return execute({ kind: 'buy', productId: item.productId, revision: item.revision, price: item.price, key: profileOperationKey() })
  }
  function wear() {
    const item = product.value
    if (!open.value || blocked.value || confirming.value || !item?.owned || item.productId === 'lighthouse') return
    return execute({ kind: 'wear', productId: item.productId, equipped: !item.equipped, key: profileOperationKey() })
  }
  function retry() {
    if (open.value && pending.value) return execute(pending.value)
  }

  async function execute(command: LimitedCommand) {
    const valid = capture()
    if (!valid() || busy.value) return
    const recovering = !!pending.value
    clearRead()
    pending.value = Object.freeze(command)
    busy.value = true
    notice.value = writeError.value = ''
    try {
      await executeLimitedShop(command)
    } catch (e) {
      if (!valid()) return
      busy.value = false
      // 恢复操作返回 4xx 也无法排除最初已经扣款，必须保留原命令和原键。
      if (!recovering && e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408
        && !['invalid_response', 'confirmation_required', 'operation_outcome_unknown'].includes(e.code ?? '')) {
        pending.value = null
        writeError.value = e.code && Object.hasOwn(rejectionMessages, e.code) ? rejectionMessages[e.code]! : e.message
        await load()
      } else {
        writeError.value = '暂时无法确认结果，请恢复原操作核对。'
      }
      return
    }
    if (!valid()) return
    pending.value = null
    busy.value = false
    notice.value = command.kind === 'wear' ? '展示设置已更新'
      : command.productId === 'lighthouse' ? '灯塔已点亮，感谢你的赞助'
      : command.productId === 'moonrise' ? '已获得月下鲸跃纪念章'
      : '购买成功，可在这里佩戴或卸下'
    const version = ++revision
    completed.value = { kind: command.kind, productId: command.productId, version }
    // 已确认扣款。只重读当前状态，后续任何读取失败都不能恢复收费命令。
    await load()
    if (command.kind === 'buy' && valid()) {
      try { await auth.reloadAccount() }
      catch { if (valid() && revision === version && notice.value) notice.value += '。账户余额刷新失败，请在积分页核对。' }
    }
  }

  const stop = watch(() => [getAuthContextVersion(), auth.account?.oId, !!auth.accessToken].join(':'), () => {
    generation++
    close()
    completed.value = pending.value = null
    notice.value = writeError.value = ''
    busy.value = false
  }, { flush: 'sync' })
  onScopeDispose(() => { generation++; stop(); clearRead() })

  return {
    open, selected, inventory, product, loading, busy, blocked, error, notice, writeError,
    confirming, pending, completed, close, show, load, canBuy, ask, confirm, wear, retry,
  }
})
