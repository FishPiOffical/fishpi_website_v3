import { nextTick, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance, type Ref } from 'vue'

/** Recover a detached route subtree once, without reloading the document or retrying writes. */
export function useRouteDomBoundary(
  host: Ref<HTMLElement | null>,
  view: Ref<ComponentPublicInstance | null>,
  routeKey: () => string,
  enabled: () => boolean = () => true,
) {
  const revision = ref(0)
  let observer: MutationObserver | undefined
  let active = false, queued = false, attempted = false

  function schedule() {
    if (!active || queued || attempted || !enabled()) return
    queued = true
    void nextTick(() => {
      queued = false
      if (!active || !enabled() || attempted || !host.value || !view.value) return
      const node: unknown = view.value.$el
      if (!(node instanceof Node)) return
      if (host.value.isConnected && host.value.contains(node)) return
      attempted = true
      revision.value++
    })
  }

  function observeHost() {
    observer?.disconnect()
    const main = host.value
    if (!active || !enabled() || !main?.parentNode) return
    // 首页路由根节点就在 main 下。只观察这两层，列表更新和聊天消息不需要检查路由是否脱落。
    observer ??= new MutationObserver(schedule)
    observer.observe(main.parentNode, { childList: true })
    observer.observe(main, { childList: true })
    schedule()
  }
  watch(routeKey, () => { attempted = false; schedule() }, { flush: 'post' })
  watch([host, enabled], observeHost, { flush: 'post' })
  watch(view, schedule, { flush: 'post' })
  onMounted(() => {
    active = true
    observeHost()
  })
  onBeforeUnmount(() => { active = false; observer?.disconnect() })
  return revision
}
