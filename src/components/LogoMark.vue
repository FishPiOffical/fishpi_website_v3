<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const root = ref<HTMLElement | null>(null)
const ready = ref(false)
let anim: { goToAndPlay: (f: number, isFrame?: boolean) => void; destroy: () => void } | null = null

let idleId: number | undefined, timer: number | undefined
let controller: AbortController | undefined
let startFrame = 27

function cancelIdle() {
  window.removeEventListener('load', schedule)
  if (idleId !== undefined) window.cancelIdleCallback(idleId)
  window.clearTimeout(timer)
  idleId = timer = undefined
}

async function load() {
  if (!root.value || controller || anim) return
  cancelIdle()
  controller = new AbortController()
  const { signal } = controller
  try {
    const [{ default: lottie }, data] = await Promise.all([
      import('lottie-web'),
      fetch('/logo-data.json', { signal }).then(r => r.json()),
    ])
    if (signal.aborted || !root.value) return
    anim = lottie.loadAnimation({
      container: root.value,
      renderer: 'svg',
      loop: false,
      autoplay: false,
      animationData: data,
    })
    anim.goToAndPlay(startFrame, true)
    ready.value = true
  } catch {
    ready.value = false
  } finally {
    controller = undefined
  }
}

function schedule() {
  if (typeof window.requestIdleCallback === 'function') {
    idleId = window.requestIdleCallback(() => void load(), { timeout: 3000 })
  } else timer = window.setTimeout(() => void load(), 1500)
}

function playHover() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if (anim) anim.goToAndPlay(10, true)
  else {
    startFrame = 10
    void load()
  }
}

onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })
})

onBeforeUnmount(() => {
  cancelIdle()
  controller?.abort()
  anim?.destroy()
  anim = null
})
</script>

<template>
  <div class="wrap" @mouseenter="playHover">
    <img v-show="!ready" src="/logo.png" width="48" height="48" alt="" class="fallback" />
    <div ref="root" class="logo-animate" aria-hidden="true" />
  </div>
</template>

<style scoped>
.wrap {
  position: relative;
  width: 48px;
  height: 48px;
}
.fallback {
  position: absolute;
  inset: 0;
  width: 48px;
  height: 48px;
  object-fit: contain;
}
.logo-animate {
  width: 48px;
  height: 48px;
  line-height: 0;
}
.logo-animate :deep(svg) {
  width: 48px;
  height: 48px;
  display: block;
}
</style>
