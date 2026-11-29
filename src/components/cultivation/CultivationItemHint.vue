<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { readItemHintSections, type ItemHintSection } from './itemHint'

const props = defineProps<{ host: HTMLElement | null }>()
const card = ref<HTMLElement | null>(null)
const info = ref<{ name: string; detail: string; sections?: ItemHintSection[]; image?: string } | null>(null)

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
    const group = anchor.closest('[data-hint-group]')?.getBoundingClientRect()
    if (group && info.value?.image && group.left >= bounds.width + 2 * gap) {
      // Wide, illustrated previews sit beside the route picker.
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
  <div ref="card" v-show="info" popover="hint" role="tooltip" class="cult-item-hint" :class="{ 'grouped-hint': info?.sections }">
    <template v-if="info">
      <strong class="hint-name">{{ info.name }}</strong>
      <img v-if="info.image" :src="info.image" alt="" width="320" height="160">
      <div v-if="info.sections" class="hint-groups">
        <div v-for="section in info.sections" :key="section.title" class="hint-section">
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
  padding: .65rem .85rem; overflow: auto; border: 1px solid #8c987e; border-radius: .45rem;
  background: #20382f; color: #faf6e9; box-shadow: 0 .3rem 1.2rem #14291e38;
  text-align: left; font: 400 .9rem/1.5 system-ui, sans-serif; overflow-wrap: anywhere;
}
.cult-item-hint .hint-name { display: block; color: #f3dc9a; font: 650 1.02rem/1.45 var(--cult-display, serif); }
.cult-item-hint img { display: block; width: min(16rem, 100%); height: auto; aspect-ratio: 2; object-fit: cover; margin-block: .35rem; border-radius: .25rem; }
.hint-detail { display: block; margin-top: .2rem; white-space: pre-line; }
.grouped-hint { max-width: min(24rem, calc(100vw - 1rem)); }
.hint-section { margin-top: .48rem; padding-top: .4rem; border-top: 1px solid #b5c6ab42; }
.hint-section-title { color: #c0d2bd; font-size: .77rem; font-weight: 640; margin-bottom: .15rem; }
.hint-row { display: flex; align-items: baseline; gap: .5rem; }
.hint-row + .hint-row { margin-top: .17rem; }
.hint-value { min-width: 0; white-space: pre-line; }
.hint-label { flex: none; color: #e1e7da; font-size: .8rem; }
.hint-label[data-grade] { padding: 0 .35rem; border: 1px solid currentColor; border-radius: .26rem; font-weight: 650; line-height: 1.35; }
.hint-label[data-grade="0"] { color: #cbd9e8; }
.hint-label[data-grade="1"] { color: #92e5bc; }
.hint-label[data-grade="2"] { color: #ddbafa; }
.hint-label[data-grade="3"] { color: #ffce77; }
.hint-label[data-grade="4"] { color: #ffb0a6; border-color: #efc27d; }
</style>
