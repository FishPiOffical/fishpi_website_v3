<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { readItemHintSections, type ItemHintSection } from './itemHint'

const props = defineProps<{ host: HTMLElement | null }>()
const card = ref<HTMLElement | null>(null)
const info = ref<{ name: string; detail: string; sections?: ItemHintSection[]; image?: string } | null>(null)
const summary = computed(() => {
  const first = info.value?.sections?.[0]
  return first?.layout === 'item-summary' ? first : undefined
})
const identity = computed(() => summary.value?.rows[0])
const sections = computed(() => summary.value ? info.value?.sections?.slice(1) : info.value?.sections)

function bind(host: HTMLElement, dialog: HTMLDialogElement, box: HTMLElement) {
  let anchor: HTMLElement | null = null
  let activated: HTMLElement | null = null
  let waitingForHover: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout>
  const gap = 6

  function item(target: EventTarget | null) {
    const el = target instanceof Element ? target.closest<HTMLElement>('[data-item-name]') : null
    return el && host.contains(el) ? el : null
  }
  function dismiss() {
    clearTimeout(timer)
    waitingForHover = null
    anchor = null
    info.value = null
    changes.disconnect()
    if (box.hidePopover && box.matches(':popover-open')) box.hidePopover()
  }
  function position() {
    if (!anchor || !dialog.open || !anchor.getClientRects().length) { dismiss(); return }
    const trigger = anchor.getBoundingClientRect()
    const bounds = box.getBoundingClientRect()
    const above = trigger.top - gap - bounds.height
    const below = trigger.bottom + gap
    let x = trigger.left
    let y = below + bounds.height > innerHeight - gap && above >= gap ? above : below
    const shelf = anchor.closest<HTMLElement>('[data-hint-group]')
    const group = shelf?.getBoundingClientRect()
    if (group && (info.value?.image || shelf?.dataset.hintGroup === 'beside') && group.left >= bounds.width + 2 * gap) {
      // Keep route previews and long pill descriptions beside their controls when space permits.
      x = group.left - gap - bounds.width
      y = group.top
    } else if (group && group.top >= bounds.height + 2 * gap) {
      // Keep the other icons and the action immediately below their shelf accessible.
      y = group.top - gap - bounds.height
    } else if (below + bounds.height > innerHeight - gap && above < gap) {
      // Tall equipment cards can sit beside the item when neither vertical side fits.
      if (trigger.right + bounds.width + 2 * gap <= innerWidth) {
        x = trigger.right + gap
        y = trigger.top
      } else if (trigger.left >= bounds.width + 2 * gap) {
        x = trigger.left - gap - bounds.width
        y = trigger.top
      }
    }
    box.style.left = Math.max(gap, Math.min(x, innerWidth - bounds.width - gap)) + 'px'
    box.style.top = Math.max(gap, Math.min(y, innerHeight - bounds.height - gap)) + 'px'
  }
  async function show(el: HTMLElement) {
    if (!dialog.open || !host.contains(el) || !el.getClientRects().length) { dismiss(); return }
    const name = el.dataset.itemName
    const control = el.hasAttribute('aria-description') ? el : el.querySelector<HTMLElement>('[aria-description]')
    const detail = el.dataset.itemDetail || control?.getAttribute('aria-description')
    if (!name || !detail) { dismiss(); return }
    anchor = el
    info.value = { name, detail, image: el.dataset.itemImage,
      sections: readItemHintSections(el.dataset.itemSections ?? control?.dataset.itemSections) }
    changes.observe(host, { childList: true, subtree: true, attributes: true,
      attributeFilter: ['data-item-name', 'data-item-detail', 'data-item-sections', 'data-item-image', 'aria-description', 'hidden', 'open', 'style'] })
    await nextTick()
    if (anchor !== el || !dialog.open) return
    if (box.showPopover && !box.matches(':popover-open')) box.showPopover()
    position()
  }
  // A state refresh can replace a hovered item or update its description without moving the pointer.
  const changes = new MutationObserver(() => { if (anchor) void show(anchor) })
  function enter(event: PointerEvent | FocusEvent) {
    if ('pointerType' in event && event.pointerType === 'touch') return
    if (event.target instanceof Node && box.contains(event.target)) { clearTimeout(timer); return }
    const el = item(event.target)
    if (!el) return
    if (el === activated && item(event.relatedTarget) === el) return
    activated = null
    clearTimeout(timer)
    waitingForHover = null
    if (el === anchor && info.value) return
    if (event.type === 'focusin' || info.value) void show(el)
    else {
      waitingForHover = el
      timer = setTimeout(() => { waitingForHover = null; void show(el) }, 180)
    }
  }
  function leave(event: PointerEvent | FocusEvent) {
    if (event.relatedTarget instanceof Node && box.contains(event.relatedTarget)) { clearTimeout(timer); return }
    const next = item(event.relatedTarget)
    if (next && next === item(event.target)) return
    clearTimeout(timer)
    waitingForHover = null
    if (next) return // The next target's enter event owns the card.
    if (event.type === 'focusout') dismiss()
    else timer = setTimeout(() => {
      const focused = item(document.activeElement)
      if (focused && focused !== activated && document.activeElement?.matches(':focus-visible')) void show(focused)
      else dismiss()
    }, 160)
  }
  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && info.value && dialog.open) {
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    }
  }
  const controller = new AbortController()
  const { signal } = controller
  dialog.addEventListener('pointerover', enter, { signal })
  dialog.addEventListener('pointerout', leave, { signal })
  dialog.addEventListener('focusin', enter, { signal })
  dialog.addEventListener('focusout', leave, { signal })
  host.addEventListener('click', event => {
    const el = item(event.target)
    if (el?.hasAttribute('data-dismiss-hint')) {
      activated = el
      dismiss()
    }
  }, { signal })
  document.addEventListener('keydown', escape, { capture: true, signal })
  host.addEventListener('scroll', () => {
    // Scrolling an item into view can dispatch scroll just after its first pointerover.
    if (!waitingForHover?.matches(':hover')) dismiss()
  }, { capture: true, signal })
  window.addEventListener('resize', dismiss, { signal })
  window.addEventListener('blur', dismiss, { signal })
  box.addEventListener('toggle', event => {
    if (event.newState === 'closed' && info.value && !box.matches(':popover-open')) dismiss()
  }, { signal })
  return () => { controller.abort(); dismiss() }
}
watch([() => props.host, card], ([host, box], _, cleanup) => {
  const dialog = host?.closest('dialog')
  if (host && dialog && box) cleanup(bind(host, dialog, box))
}, { immediate: true, flush: 'post' })
</script>

<template>
  <div ref="card" v-show="info" popover="hint" role="tooltip" class="cult-item-hint" :class="{ 'grouped-hint': info?.sections, 'summary-hint': summary }">
    <template v-if="info">
      <div class="hint-heading">
        <strong class="hint-name" :data-grade="identity?.label ? identity.grade : undefined">{{ info.name }}</strong>
        <span v-if="identity?.label" class="hint-label" :data-grade="identity.grade">{{ identity.label }}</span>
      </div>
      <small v-if="identity?.text" class="hint-type">{{ identity.text }}</small>
      <p v-for="row in summary?.rows.slice(1)" :key="row.text" class="hint-stat">{{ row.text }}</p>
      <img v-if="info.image" :src="info.image" alt="" width="320" height="160">
      <div v-if="sections" class="hint-groups">
        <div v-for="section in sections" :key="section.title" class="hint-section">
          <div class="hint-section-title">{{ section.title }}</div>
          <div v-for="(row, i) in section.rows" :key="i" class="hint-row">
            <span v-if="row.label" class="hint-label" :data-grade="row.grade">{{ row.label }}</span>
            <span class="hint-value">{{ row.text }}</span>
          </div>
        </div>
      </div>
      <span v-else class="hint-detail">{{ info.detail }}</span>
    </template>
  </div>
</template>

<style scoped>
.cult-item-hint {
  position: fixed; inset: auto; z-index: 2; margin: 0; box-sizing: border-box;
  width: max-content; max-width: min(21rem, calc(100vw - 1rem)); max-height: calc(100vh - 1rem);
  padding: .72rem .92rem; overflow: auto; border: 1px solid #b79555; border-radius: .55rem;
  background: linear-gradient(170deg, #213e34, #193129); color: #faf6e9;
  box-shadow: inset 0 0 0 2px rgba(183, 149, 85, .24), 0 .45rem 1.4rem rgba(14, 32, 26, .42);
  text-align: left; font: 400 .9rem/1.5 system-ui, sans-serif; overflow-wrap: anywhere;
}
.hint-heading { display: flex; flex-wrap: wrap; align-items: center; gap: .15rem .5rem; }
.hint-name { color: var(--hint-grade-color, #f3dc9a); font: 650 1.02rem/1.45 var(--cult-display, serif); }
.cult-item-hint img { display: block; width: min(16rem, 100%); height: auto; aspect-ratio: 2; object-fit: cover; margin-block: .35rem; border-radius: .25rem; }
.hint-detail { display: block; margin-top: .2rem; white-space: pre-line; }
.grouped-hint { max-width: min(24rem, calc(100vw - 1rem)); }
.hint-section { margin-top: .48rem; padding-top: .4rem; border-top: 1px solid #b5c6ab42; }
.hint-section-title { color: #c0d2bd; font-size: .77rem; font-weight: 640; margin-bottom: .15rem; }
.hint-row { display: flex; align-items: baseline; gap: .5rem; }
.hint-row + .hint-row { margin-top: .17rem; }
.hint-value { min-width: 0; white-space: pre-line; }
.hint-label { flex: none; color: var(--hint-grade-color, #e1e7da); font-size: .8rem; }
.hint-label[data-grade] { padding: 0 .35rem; border: 1px solid currentColor; border-radius: .26rem; font-weight: 650; line-height: 1.35; }
[data-grade="0"] { --hint-grade-color: #cbd9e8; }
[data-grade="1"] { --hint-grade-color: #92e5bc; }
[data-grade="2"] { --hint-grade-color: #ddbafa; }
[data-grade="3"] { --hint-grade-color: #ffce77; }
[data-grade="4"] { --hint-grade-color: #ffb0a6; }
.hint-label[data-grade="4"] { border-color: #efc27d; }
.summary-hint { max-width:min(22rem,calc(100vw - 1rem)); padding:.72rem .9rem; }
.hint-type { display:block; margin-top:.08rem; color:#c0d2bd; font-size:.8rem; }
.hint-stat { margin:.45rem 0 0; color:#fff9e6; font-weight:650; white-space:pre-line; }
.summary-hint .hint-groups:not(:empty) { border-top:1px solid #b5c6ab42; margin-top:.5rem; padding-top:.45rem; }
.summary-hint .hint-section { border:0; margin:0; padding:0; }
.summary-hint .hint-section + .hint-section { margin-top:.4rem; }
.summary-hint .hint-row { display:block; }
.summary-hint .hint-label:not([data-grade]) { color:#eff3df; font-weight:650; margin-inline-end:.45rem; }
.summary-hint .hint-section-title { margin:0; font-weight:400; }
</style>
