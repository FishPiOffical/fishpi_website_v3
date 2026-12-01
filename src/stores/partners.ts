import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { readPartners, writePartner, readPartnerStall, readStallLanternReceipt, type PartnerStall, type PartnerCommand } from '@/api/v3-partners'
import { useAuthStore } from './auth'

export const usePartnersStore = defineStore('partners', () => {
  const auth = useAuthStore()
  const state = ref<Awaited<ReturnType<typeof readPartners>> | null>(null)
  const loading = ref(false), busy = ref(false), error = ref(''), message = ref('')
  const stall = ref<PartnerStall | null>(null), stallError = ref(''), stallLoading = ref(false)
  let stallSequence = 0, unconfirmedLantern: { key: string; price: number } | null = null
  const cursor = ref(''), target = ref('')
  const pending = ref<{ cmd: PartnerCommand; key: string } | null>(null)
  let sequence = 0, uncertain = false
  const identity = () => [getAuthContextVersion(), auth.account?.oId, !!auth.accessToken].join('|')
  watch(identity, () => {
    sequence++
    stallSequence++
    stall.value = unconfirmedLantern = null
    stallError.value = ''
    stallLoading.value = false
    state.value = pending.value = null
    loading.value = busy.value = uncertain = false
    error.value = message.value = cursor.value = target.value = ''
  }, { flush: 'sync' })

  async function load(after = cursor.value, peer = target.value) {
    if (import.meta.env.SSR || !auth.account?.oId || !auth.accessToken) return
    const seq = ++sequence
    if (target.value !== peer) state.value = null
    target.value = peer
    cursor.value = after
    loading.value = true
    error.value = ''
    try {
      const result = await readPartners(after, peer)
      if (seq === sequence) state.value = result
    } catch (e) {
      if (seq === sequence) {
        state.value = null
        error.value = e instanceof Error ? e.message : '搭子读取失败'
      }
    } finally { if (seq === sequence) loading.value = false }
  }

  async function loadStall() {
    if (import.meta.env.SSR || !auth.account?.oId || !auth.accessToken || !state.value?.stallAvailable) return
    const seq = ++stallSequence
    stallLoading.value = true
    try {
      const fresh = await readPartnerStall()
      if (seq === stallSequence) { stall.value = fresh; stallError.value = '' }
    } catch (e) {
      if (seq === stallSequence) stallError.value = e instanceof Error ? e.message : '夜市客单读取失败'
    } finally { if (seq === stallSequence) stallLoading.value = false }
  }

  async function run() {
    const command = pending.value, actor = identity()
    if (!command || busy.value || !auth.accessToken) return
    busy.value = true
    message.value = ''
    try {
      let traded = true
      if (uncertain && command.cmd.action === 'stall-decor-buy') {
        traded = await readStallLanternReceipt(command.key, command.cmd.price)
      } else {
        await writePartner(command.cmd, command.key)
      }
      if (actor !== identity()) return
      pending.value = null
      uncertain = false
      if (command.cmd.action === 'stall-decor-buy') {
        unconfirmedLantern = traded ? null : { key: command.key, price: command.cmd.price }
        message.value = traded ? '鱼灯摊幌已解锁。' : '原单尚未成交，如需解锁，请重新确认。'
      }
      await load()
      if (actor === identity() && (stall.value || command.cmd.action.startsWith('stall-'))) await loadStall()
    } catch (e) {
      if (actor !== identity()) return
      if (!(e instanceof ApiError) || !e.status || e.status >= 500 || e.status === 408 || e.code === 'invalid_response') uncertain = true
      if (uncertain) {
        message.value = command.cmd.action === 'stall-decor-buy' ? '鱼灯扣款结果待核对，查询上次结果不会扣币。'
          : e instanceof ApiError && e.status === 503 && e.code === 'partner_busy' ? '服务繁忙，请稍后核对原操作。' : '结果尚未确认，请核对原操作。'
      } else {
        pending.value = null
        message.value = e instanceof Error ? e.message : '操作失败'
        if (e instanceof ApiError && e.status === 409) {
          await load()
          if (actor === identity() && command.cmd.action.startsWith('stall-')) await loadStall()
        }
      }
    } finally { if (actor === identity()) busy.value = false }
  }
  function submit(cmd: PartnerCommand) {
    if (pending.value || busy.value || loading.value || !auth.accessToken) return
    if (cmd.action.startsWith('stall-') && (!stall.value || stallError.value)) return
    const key = cmd.action === 'stall-decor-buy' && unconfirmedLantern?.price === cmd.price
      ? unconfirmedLantern.key : profileOperationKey()
    pending.value = { cmd, key }
    return run()
  }
  return { state, loading, busy, pending, error, message, cursor, load, stall, stallLoading, stallError, loadStall, submit, run }
})
