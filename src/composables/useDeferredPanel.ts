import { defineComponent, h, ref, shallowRef, watch, type Component } from 'vue'
import FpDialog from '@/components/FpDialog.vue'

/** 首次打开才加载面板，加载后保留实例，交给面板自己处理草稿、选中项与关闭动画。 */
export function useDeferredPanel(
  title: string,
  open: () => boolean,
  close: () => void,
  load: () => Promise<{ default: Component }>,
) {
  return defineComponent({
    inheritAttrs: false,
    setup(_, { attrs }) {
      const panel = shallowRef<Component>()
      const waiting = ref(false), failed = ref(false)
      let pending = false
      async function request() {
        if (pending) return
        pending = true
        failed.value = false
        try {
          const module = await load()
          if (open()) panel.value = module.default
        } catch {
          failed.value = true
        } finally {
          pending = false
        }
      }
      watch([open, panel], ([visible, loaded], _, cleanup) => {
        if (!visible || loaded) return
        void request()
        const timer = setTimeout(() => { waiting.value = true }, 250)
        cleanup(() => { clearTimeout(timer); waiting.value = false })
      }, { immediate: true })
      return () => {
        if (panel.value) return h(panel.value, attrs)
        if (!open() || (!waiting.value && !failed.value)) return null
        return h(FpDialog, { title, open: true, onClose: close }, () => failed.value
          ? [h('p', { role: 'alert' }, '面板加载失败，请重试。'), h('button', { type: 'button', class: 'fp-btn', onClick: request }, '重新加载')]
          : h('span', { role: 'status' }, '正在加载…'))
      }
    },
  })
}
