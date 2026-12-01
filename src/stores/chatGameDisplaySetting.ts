import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { readChatGameDisplay, saveChatGameDisplay, type ChatGameDisplaySetting } from '@/api/v3-chat-game-display'
import type { ChatGameDisplay } from '@/api/v3-chat-game-status'
import { profileOperationKey } from '@/api/v3-profile'
import { useAuthStore } from './auth'
import { useChatGameStatusStore } from './chatGameStatus'

export const useChatGameDisplaySetting = defineStore('chatGameDisplaySetting', () => {
  const auth = useAuthStore(), publicStatus = useChatGameStatusStore()
  const current = ref<ChatGameDisplaySetting>()
  const pending = ref<{ gameDisplay: ChatGameDisplay; key: string }>()
  const loading = ref(false), saving = ref(false), error = ref(''), confirmation = ref(0)
  let generation = 0
  const identity = () => JSON.stringify([getAuthContextVersion(), auth.account?.oId, !!auth.accessToken])
  watch(identity, () => {
    generation++
    current.value = pending.value = undefined
    loading.value = saving.value = false
    error.value = ''
    confirmation.value = 0
  }, { flush: 'sync' })

  async function load() {
    if (import.meta.env.SSR || !auth.isLoggedIn || loading.value || saving.value) return
    const run = ++generation
    const reader = identity()
    loading.value = true
    error.value = ''
    current.value = undefined
    try {
      const value = await readChatGameDisplay()
      if (run === generation && reader === identity()) current.value = value
    } catch (cause) {
      if (run === generation && reader === identity()) error.value = cause instanceof Error ? cause.message : '昵称展示设置读取失败'
    } finally {
      if (run === generation) loading.value = false
    }
  }

  async function save(choice: ChatGameDisplay) {
    if (import.meta.env.SSR || !auth.isLoggedIn || saving.value || loading.value) return
    let command = pending.value
    if (command && command.gameDisplay !== choice) return
    if (!command && (!current.value || current.value.gameDisplay === choice)) return
    const owner = auth.account!.oId, reader = identity(), run = ++generation, recovering = !!command
    command ??= { key: profileOperationKey(), gameDisplay: choice }
    pending.value = command
    error.value = ''
    saving.value = true
    try {
      await saveChatGameDisplay(choice, command.key)
    } catch (cause) {
      if (run === generation && reader === identity()) {
        if (!recovering && cause instanceof ApiError && cause.status >= 400 && cause.status < 500)
          pending.value = undefined
        error.value = cause instanceof Error ? cause.message : '昵称展示设置保存失败'
      }
      return
    } finally {
      if (run === generation) saving.value = false
    }
    if (run !== generation || reader !== identity()) return
    pending.value = undefined
    confirmation.value++
    publicStatus.invalidate(owner)
    await load()
  }
  return { current, pending, loading, saving, error, confirmation, load, save }
})
