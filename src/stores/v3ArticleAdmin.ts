import { defineStore } from 'pinia'
import { computed, reactive, shallowRef, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { writeArticleAdmin, type AdminArticleAction, type AdminArticleCommand } from '@/api/v3-article-admin'
import { useAuthStore } from '@/stores/auth'

// 只保留未确认的指令。离开文章再回来时仍能用原键恢复，不保存后台文章详情。
export const useV3ArticleAdminStore = defineStore('v3-article-admin', () => {
  const auth = useAuthStore()
  const pending = reactive(new Map<string, AdminArticleCommand>())
  const busy = reactive(new Set<string>())
  const completed = shallowRef<{ id: string; action: AdminArticleAction }>()
  const actor = computed(() => auth.accessToken && auth.account?.capabilities?.canAccessAdmin === true
    ? auth.account.oId : '')
  const identity = computed(() => JSON.stringify([actor.value, !!auth.accessToken, getAuthContextVersion()]))
  watch(identity, () => {
    pending.clear()
    busy.clear()
    completed.value = undefined
  }, { flush: 'sync' })

  async function submit(id: string, action: AdminArticleAction, recover = false) {
    if (!actor.value || busy.has(id)) return
    const previous = pending.get(id)
    if (recover ? previous?.action !== action : !!previous) return
    const command = previous ?? { id, action, key: profileOperationKey() }
    pending.set(id, command)
    busy.add(id)
    // 退出后同账号重新登录，也不能用上一轮响应解锁新指令。
    const current = () => pending.get(id)?.key === command.key
    try {
      await writeArticleAdmin(command)
    } catch (error) {
      if (!current()) return
      busy.delete(id)
      if (!previous && error instanceof ApiError && error.status >= 400 && error.status < 500) {
        pending.delete(id)
      }
      throw error
    }
    if (!current()) return
    busy.delete(id)
    pending.delete(id)
    completed.value = { id, action }
  }

  return { actor, identity, pending, busy, completed, submit }
})
