<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { HomeModuleMeta } from '@/home/modules'

const props = defineProps<{ items: HomeModuleMeta[]; overlay?: boolean }>()
const track = ref<HTMLElement>()
const labels = ref<HTMLElement>()
const current = ref(0)
const pending = ref<number>()
const selected = computed(() => pending.value ?? current.value)
const alternate = computed(() => props.overlay && props.items.length === 2 ? props.items[1 - selected.value] : null)
const announcement = ref('')
let fallback: ReturnType<typeof setTimeout> | undefined

function select(index: number) {
  const el = track.value
  if (!el) return
  const target = (index + props.items.length) % props.items.length
  const left = (el.children[target] as HTMLElement).offsetLeft
  pending.value = target
  el.scrollTo({ left })
  if (Math.abs(left - el.scrollLeft) < 1) settle()
}

function settle() {
  const el = track.value
  if (!el?.clientWidth) return
  // 等滑动结束再改变高度，避免长短卡片在滑动途中改变吸附位置。
  const step = (el.scrollWidth - el.clientWidth) / (props.items.length - 1)
  if (!step) return
  const index = Math.min(props.items.length - 1, Math.max(0, Math.round(el.scrollLeft / step)))
  pending.value = undefined
  if (index === current.value) return
  current.value = index
  announcement.value = `${props.items[index].title}，第 ${index + 1} 张，共 ${props.items.length} 张`
}

function onScroll() {
  if (!track.value || 'onscrollend' in track.value) return
  clearTimeout(fallback)
  fallback = setTimeout(settle, 120)
}

watch(selected, index => {
  const nav = labels.value
  const button = nav?.children[index] as HTMLElement | undefined
  if (nav && button) nav.scrollTo({ left: button.offsetLeft + (button.offsetWidth - nav.clientWidth) / 2 })
}, { flush: 'post' })

onBeforeUnmount(() => clearTimeout(fallback))
</script>

<template>
  <slot v-if="items.length === 1" :mod="items[0]" />
  <section v-else class="switcher" aria-roledescription="轮播" :aria-label="items.map(m => m.title).join('、')">
    <button v-if="alternate" type="button" class="switch-link" :class="{ back: selected === 1 }"
      :aria-label="(selected ? '上一张卡片，' : '下一张卡片，') + alternate.title" @click="select(1 - selected)">
      {{ alternate.title }}
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5" /></svg>
    </button>
    <div v-else class="switch-controls">
      <div ref="labels" class="labels">
        <button v-for="(item, i) in items" :key="item.id" type="button" :aria-current="selected === i" @click="select(i)">{{ item.title }}</button>
      </div>
      <button type="button" class="arrow" aria-label="上一张卡片" @click="select(selected - 1)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5" /></svg>
      </button>
      <button type="button" class="arrow" aria-label="下一张卡片" @click="select(selected + 1)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5" /></svg>
      </button>
    </div>
    <div ref="track" class="track" @scroll.passive="onScroll" @scrollend="settle">
      <div v-for="(item, i) in items" :key="item.id" class="slide" :inert="current !== i"
        role="group" aria-roledescription="卡片" :aria-label="`第 ${i + 1} 张，共 ${items.length} 张`">
        <slot :mod="item" />
      </div>
    </div>
    <span role="status">{{ announcement }}</span>
  </section>
</template>

<style scoped>
.switcher { position: relative; min-width: 0; isolation: isolate; }
.switch-controls, .labels, .track { display: flex; min-width: 0; }
.switch-controls { align-items: center; margin: 0 0 6px 4px; }
.labels, .track { position: relative; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: none; }
.labels::-webkit-scrollbar, .track::-webkit-scrollbar { display: none; }
.labels { flex: 1; gap: 14px; margin-right: 8px; }
button { min-height: 30px; background: transparent; color: var(--fp-muted); border: 0; border-radius: 8px; cursor: pointer; touch-action: manipulation; }
button:focus-visible { outline: 2px solid var(--home-ink); outline-offset: -2px; }
button:hover { background: var(--fp-hover); color: var(--fp-title); }
.arrow { display: grid; place-items: center; min-width: 30px; padding: 0; }
svg { width: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.labels button { flex: none; padding: 0 3px; font-size: 13px; white-space: nowrap; border-radius: 0; }
.labels button[aria-current="true"] { box-shadow: inset 0 -2px var(--home-ink); color: var(--home-ink); font-weight: 700; }
.switch-link {
  position: absolute;
  z-index: 1;
  inset: 8px 10px auto auto;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 94px;
  min-height: 26px;
  padding: 0 6px 0 10px;
  border-radius: 20px;
  background: rgb(255 255 255 / 76%);
  color: #253f4c;
  font-size: 12px;
  font-weight: 500;
}
.switch-link.back { flex-direction: row-reverse; padding-inline: 6px 10px; }
.switch-link svg { width: 15px; }
.switch-link.back svg { transform: rotate(180deg); }
.switch-link:hover { background: white; color: #123544; }
html[data-theme="classic-dark"] .switch-link { background: rgb(0 0 0 / 32%); color: #fff; }
html[data-theme="classic-dark"] .switch-link:hover { background: rgb(0 0 0 / 52%); }
.switch-link:focus-visible { outline-color: currentColor; }
.switch-link:active { scale: .96; }
.track { gap: 8px; scroll-snap-type: x mandatory; border-radius: var(--fp-panel-radius); touch-action: manipulation; box-shadow: var(--fp-card-shadow); }
.slide { flex: 0 0 100%; min-width: 0; scroll-snap-align: start; }
/* 保留每张卡片的草稿和折叠状态，只有当前卡片决定容器高度。 */
.slide[inert] { contain: size; }
[role="status"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (prefers-reduced-motion: no-preference) {
  .track, .labels { scroll-behavior: smooth; }
  .switch-link { transition: background .18s ease, scale .18s ease; }
}
@media (pointer: coarse) {
  button { min-height: 38px; min-width: 38px; }
  .switch-link::before { content: ''; position: absolute; inset: -8px -4px; }
}
</style>
