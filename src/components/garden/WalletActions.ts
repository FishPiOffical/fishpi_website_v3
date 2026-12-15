import { inject, provide, onBeforeUnmount, ref, watch, type InjectionKey } from 'vue'
import { useRoute } from 'vue-router'
import { fpConfirm } from '@/composables/useDialog'
import { useGardenStore } from '@/stores/garden'

const actionKey: InjectionKey<ReturnType<typeof provideGardenAction>> = Symbol('gardenAction')
const amountFormat = new Intl.NumberFormat('zh-CN')
export function coins(value: number) {
  return amountFormat.format(value)
}

const clock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export function gardenTime(timestamp: number) {
  return clock.format(timestamp)
}

export function provideGardenAction(notify: (message: string, packetId?: string) => void) {
  const store = useGardenStore()
  const route = useRoute()
  const confirming = ref(false)
  let confirmation: AbortController | null = null
  const cancel = () => {
    confirmation?.abort()
    confirmation = null
    confirming.value = false
  }
  watch([() => store.identity, () => route.fullPath], cancel, { flush: 'sync' })
  onBeforeUnmount(cancel)

  // 确认的是点击时的报价和订单。切页、换号或离开弹层后不能继续发起原操作。
  async function submit(title: string, message: string, action: string, input: Record<string, string | number>) {
    if (!store.identity || confirming.value || store.pending || store.busy || store.loading) return null
    const controller = new AbortController()
    confirmation = controller
    confirming.value = true
    try {
      const ok = await fpConfirm({ title, message, confirmText: title, signal: controller.signal })
      if (!ok || controller.signal.aborted || store.pending || store.busy || store.loading) return null
      const result = await store.submit(action, input)
      if (controller.signal.aborted || !result) return null
      notify(title + '成功', result.action === 'envelope-send' ? result.id : undefined)
      return result
    } finally {
      if (confirmation === controller) cancel()
    }
  }

  const actions = { store, submit, confirming }
  provide(actionKey, actions)
  return actions
}

export function useGardenAction() {
  const actions = inject(actionKey)
  if (!actions) throw new Error('未加载游园钱包')
  return actions
}
