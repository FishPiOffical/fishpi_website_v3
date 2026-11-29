<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useCultivationStore } from '@/stores/cultivation'

const props = defineProps<{ host: HTMLDialogElement | null; suspended: boolean }>()
defineEmits<{ refresh: [] }>()
const game = useCultivationStore()
const box = ref<HTMLElement | null>(null)
const recent = ref('')
const hovered = ref(false)
const focused = ref(false)
let previousFocus: HTMLElement | null = null

// 回到洞府或切换面板时，只恢复尚待处理的操作。
watch(() => game.message, value => { recent.value = value }, { flush: 'sync' })
const message = computed(() => game.pending ? game.message : recent.value)
const attention = computed(() => !!game.readError || !!game.pending)
const success = computed(() => !!game.noticeAction && !attention.value)
const visible = computed(() => !props.suspended && !!(message.value || game.readError || (game.pending && !game.busy)))

watch([message, success, visible, hovered, focused], ([text, done, shown, hover, focus], _, onCleanup) => {
  if (!text || !done || !shown || hover || focus) return
  const timer = setTimeout(() => { recent.value = '' }, 4500)
  onCleanup(() => clearTimeout(timer))
})

watch([box, () => props.host], async ([el], _, onCleanup) => {
  if (!el) {
    hovered.value = focused.value = false
    previousFocus = null
    return
  }
  if (typeof el.showPopover !== 'function') return
  let current = true
  onCleanup(() => { current = false })
  await nextTick()
  if (current && el.isConnected && !el.matches(':popover-open')) el.showPopover()
}, { flush: 'post' })

function focusIn(event: FocusEvent) {
  focused.value = true
  if (event.relatedTarget instanceof HTMLElement && !box.value?.contains(event.relatedTarget)) previousFocus = event.relatedTarget
}
function focusOut(event: FocusEvent) {
  focused.value = event.relatedTarget instanceof Node && !!box.value?.contains(event.relatedTarget)
}
function dismiss() {
  if (focused.value && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
  recent.value = ''
}
</script>

<template>
  <Teleport :to="host ?? 'body'" :disabled="!host">
    <div v-if="visible" ref="box" popover="manual" role="region" aria-label="修仙操作提示" class="cult-feedback"
      :class="{ 'needs-action': attention, 'refine-notice': success && game.noticeAction === 'refine' && game.refined,
        'invite-sent-notice': success && game.noticeAction === 'trip-invite' }"
      @mouseenter="hovered = true" @mouseleave="hovered = false" @focusin="focusIn" @focusout="focusOut">
      <span class="feedback-mark" aria-hidden="true">{{ success ? '✓' : '!' }}</span>
      <div class="feedback-content">
        <p v-if="message" role="status" class="cult-notice">{{ message }}</p>
        <p v-if="game.readError" role="alert">{{ game.readError }}
          <button type="button" :disabled="game.loading" @click="$emit('refresh')">重新读取</button>
        </p>
        <button v-if="game.pending && !game.busy" type="button" @click="game.retry()">
          <template v-if="game.pendingPayment">查询上次结果</template>
          <template v-else-if="game.pending.input.action === 'formation-upgrade'">核对原升阵 · 第 {{ game.pending.input.level }} 重 · {{ game.pending.input.cost.toLocaleString('zh-CN') }} 灵石</template>
          <template v-else>核对原操作</template>
        </button>
      </div>
      <button v-if="!attention" type="button" class="feedback-dismiss" aria-label="关闭提示" @click="dismiss">×</button>
    </div>
  </Teleport>
</template>

<style scoped>
.cult-feedback {
  position: fixed;
  inset: max(.85rem, env(safe-area-inset-top)) 0 auto;
  z-index: 100;
  margin: 0 auto;
  inline-size: fit-content;
  max-inline-size: min(34rem, calc(100vw - 2rem));
  max-block-size: 40vh;
  overflow: auto;
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  gap: .55rem;
  padding: .55rem .65rem .55rem .8rem;
  background: #203e35;
  border: 1px solid #a39468;
  border-radius: .75rem;
  box-shadow: 0 .25rem .9rem #11251f40;
  color: #fbf7eb;
  font-size: .9rem;
  line-height: 1.55;
}
@supports selector(:popover-open) {
  .cult-feedback:not(:popover-open) { display: none; }
}
.feedback-mark {
  flex: none;
  display: grid;
  place-items: center;
  width: 1.2rem;
  height: 1.2rem;
  margin-block-start: .1rem;
  border: 1px solid currentColor;
  border-radius: 50%;
  color: #b4dec4;
  font: 700 .8rem/1 system-ui, sans-serif;
}
.needs-action .feedback-mark { color: #f4d59a; }
.feedback-content { display: grid; justify-items: start; gap: .35rem; min-width: 0; overflow-wrap: anywhere; }
.cult-feedback .feedback-content p { margin: 0; color: inherit; }
.cult-feedback button {
  border: 0;
  background: transparent;
  padding: .1rem .3rem;
  color: #ffe1a6;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: .2em;
}
.cult-feedback button:focus-visible { outline: 2px solid #ffe1a6; outline-offset: 1px; }
.cult-feedback .feedback-dismiss {
  flex: none;
  padding: 0;
  width: 1.5rem;
  height: 1.5rem;
  color: #d9e3d7;
  font: 1.18rem/1 system-ui, sans-serif;
  text-decoration: none;
}
</style>
