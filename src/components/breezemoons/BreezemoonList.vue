<script setup lang="ts">
import { vCommunityLinks } from '@/router/communityLinks'
import { computed, inject, onMounted, onUnmounted, ref, useId, useTemplateRef, watch, type Ref } from 'vue'
import { timeISO } from '@/utils/time'

import { formatDateTime } from '@/utils/time'

import { RouterLink } from 'vue-router'
import type { BreezemoonQuoteSource } from '@/utils/chatQuote'
import type { FollowingMoon } from '@/api/v3-following-feed'
import ImageLightbox from '@/components/ImageLightbox.vue'
import VipNickname from '@/components/user/VipNickname.vue'
import { avatarUrl, DEFAULT_AVATAR, avatarThumbnail, imagePreviewSource, rhyPicThumbnail, withImageThumbnailSrcset } from '@/utils/avatar'
const props = defineProps<{items:FollowingMoon[];compact?:boolean;avatarOnly?:boolean;hideAuthor?:boolean;collapsible?:boolean}>()
function fallback(event:Event){const image=event.target as HTMLImageElement;if(image.getAttribute('src')!==DEFAULT_AVATAR)image.src=DEFAULT_AVATAR}
const date = formatDateTime
const chatQuote = inject<{ enabled: Ref<boolean>; insert: (source: BreezemoonQuoteSource) => void } | null>('quoteBreezemoonInChat', null)
const bodyPrefix = useId()
const bodies = useTemplateRef<HTMLElement[]>('moonBodies')
const expanded = ref(new Set<string>())
const clipped = ref(new Set<string>())
const zoomed = ref('')
const originalImage = ref('')
const previewHtml = computed(() => {
  const [width, height] = props.compact ? [20, 20] as const : [320, 220] as const
  return new Map(props.items.map(item => [item.id, withImageThumbnailSrcset(item.contentHtml, width, height)]))
})
let observer: ResizeObserver | undefined

function prepareImageButtons() {
  if (!props.compact) return
  for (const body of bodies.value ?? []) {
    for (const image of body.querySelectorAll('img:not(.emoji)')) {
      const media = image.closest('picture') ?? image
      if (media.closest('a, button')) continue
      // 正文由 v-html 渲染，挂载后给独立图片补原生按钮，已有链接不套按钮。
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'moon-image-button'
      button.setAttribute('aria-label', '查看大图')
      button.title = '查看大图'
      media.before(button)
      button.append(media)
    }
  }
}

function previewImage(event: MouseEvent) {
  if (!props.compact || !(event.target instanceof Element)
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const target = event.target
  const action = target.closest('.moon-image-button, a')
  let image = target.closest('img:not(.emoji)')
  if (!image && action && !action.textContent?.trim()) image = action.querySelector('img:not(.emoji)')
  if (!(image instanceof HTMLImageElement)) return
  const source = imagePreviewSource(image, 20, 20)
  if (!/^https?:\/\//i.test(source)) return
  event.preventDefault()
  event.stopPropagation()
  originalImage.value = source
  zoomed.value = rhyPicThumbnail(source, 1024, 1024)
}

function measureOverflow() {
  if (!props.collapsible) return
  const next = new Set<string>()
  for (const body of bodies.value ?? []) {
    const id = body.dataset.moonId
    if (!id || !body.clientHeight) continue
    // 展开时保留收起入口，折叠时按实际排版判断是否超出三行。
    if (expanded.value.has(id) || body.scrollHeight > body.clientHeight) next.add(id)
  }
  clipped.value = next
}

function observeBodies() {
  prepareImageButtons()
  observer?.disconnect()
  if (!props.collapsible) return
  for (const body of bodies.value ?? []) observer?.observe(body)
  measureOverflow()
}

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(measureOverflow)
  observeBodies()
})
watch([() => props.items, () => props.collapsible], observeBodies, { flush: 'post' })
watch(expanded, measureOverflow, { deep: true, flush: 'post' })
onUnmounted(() => observer?.disconnect())

function toggle(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
}

function revealFocusedLink(id: string, event: FocusEvent) {
  const body = event.currentTarget as HTMLElement
  const target = event.target as HTMLElement
  if (clipped.value.has(id) && !expanded.value.has(id)
    && target.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom) expanded.value.add(id)
}

function share(item: FollowingMoon, event: MouseEvent | DragEvent) {
  const target = event.currentTarget as HTMLElement
  const body = target.closest('li')?.querySelector<HTMLElement>('.moon-body')
  const excerpt = body?.innerText.trim() || (body?.querySelector('img:not(.emoji)') ? '图片动态' : '')
  const source: BreezemoonQuoteSource = {
    id: item.id,
    userName: item.author.userName,
    nickname: item.author.userNickname,
    excerpt,
  }
  if ('dataTransfer' in event && event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('application/x-fishpi-breezemoon', JSON.stringify(source))
  } else {
    chatQuote?.insert(source)
  }
}
</script>
<template>
  <ul class="breezemoon-list" :class="{compact,'avatar-only':avatarOnly,'author-hidden':hideAuthor}"><li v-for="item in items" :key="item.id" :class="{ 'can-quote': chatQuote?.enabled.value }">
    <header><RouterLink v-if="!hideAuthor" :to="`/member/${encodeURIComponent(item.author.userName)}`" :data-user-card="item.author.userName" :aria-label="`查看 ${item.author.userNickname||item.author.userName} 的主页`"><img :src="avatarThumbnail(avatarUrl(item.author), avatarOnly || compact ? 20 : 28)" :data-user-card="item.author.userName" alt="" loading="lazy" @error="fallback" /><VipNickname v-if="!avatarOnly" :user-id="item.author.id" :user-name="item.author.userName" :text="item.author.userNickname||item.author.userName" /></RouterLink><time v-if="!avatarOnly" :datetime="timeISO(item.createdAt)">{{ date(item.createdAt) }}</time><slot name="actions" :item="item" /></header>
    <div class="moon-content">
      <div
        ref="moonBodies"
        class="moon-body"
        :id="collapsible ? `${bodyPrefix}-${item.id}` : undefined"
        :data-moon-id="collapsible ? item.id : undefined"
        :class="{ 'moon-body--clamped': collapsible && !expanded.has(item.id) }"
        :draggable="chatQuote?.enabled.value"
        @dragstart="chatQuote?.enabled.value && share(item, $event)"
        @load.capture="measureOverflow"
        @focusin="collapsible && revealFocusedLink(item.id, $event)"
        @click="previewImage"
        v-community-links v-html="previewHtml.get(item.id) ?? item.contentHtml"
      />
      <button v-if="collapsible && clipped.has(item.id)" class="moon-expand" type="button"
        :aria-expanded="expanded.has(item.id)" :aria-controls="`${bodyPrefix}-${item.id}`" @click="toggle(item.id)">
        {{ expanded.has(item.id) ? '收起' : '展开全文' }}
      </button>
    </div>
    <button v-if="chatQuote?.enabled.value" type="button" class="moon-share" draggable="true"
      aria-label="引用到聊天室" title="引用到聊天室" @dragstart="share(item, $event)" @click="share(item, $event)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 10 5 14l4 4M5 14h10a4 4 0 0 0 4-4V6" />
      </svg>
    </button>
  </li></ul>
  <ImageLightbox v-if="compact" v-model="zoomed" :original-src="originalImage" />
</template>
<style scoped lang="scss">
.breezemoon-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

li {
  padding: 14px 16px;
  background: var(--fp-surface-subtle);
  border: 1px solid var(--fp-divider);
  border-radius: 10px;
  min-width: 0;
  transition: border-color 0.16s ease, background-color 0.16s ease;

  &:hover {
    border-color: var(--fp-border);
  }
}

header {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

header a {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--fp-title);
  font-weight: 600;
  min-width: 0;
  overflow-wrap: anywhere;
  text-decoration: none;

  &:hover {
    color: var(--fp-accent);
  }
}

img {
  width: 34px;
  height: 34px;
  border-radius: var(--fp-avatar-radius);
  object-fit: cover;
  border: 1px solid var(--fp-divider);
  flex-shrink: 0;
}

time {
  color: var(--fp-muted);
  font-size: 12px;
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.moon-content { min-width: 0; }
.moon-body {
  --moon-image-width: 320px;
  --moon-image-height: 220px;
  margin-top: 8px;
  padding-left: 44px;
  font-size: 14px;
  line-height: 1.65;
  color: var(--fp-text);
  overflow-wrap: anywhere;
  overflow: auto;

  :deep(p) {
    margin: 0 0 4px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  :deep(img) {
    max-width: 100%;
    height: auto;
    border-radius: 6px;
  }

  :deep(img:not(.emoji)) {
    display: block;
    width: auto;
    max-inline-size: min(100%, var(--moon-image-width));
    max-block-size: var(--moon-image-height);
    object-fit: contain;
  }

  :deep(pre) {
    overflow: auto;
  }
}
.moon-body--clamped {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  max-block-size: 3lh;
  overflow: hidden;

  :deep(p) { margin-block: 0; }
}
.moon-expand {
  padding: 3px 0;
  border: 0;
  background: transparent;
  color: var(--fp-link);
  font: inherit;
  cursor: pointer;

  &:hover { text-decoration: underline; }
  &:focus-visible { outline: 2px solid var(--fp-link); outline-offset: 2px; }
}

.compact {
  font-size: 12px;
  gap: 2px;

  li {
    padding: 6px 4px;
    background: transparent;
    border: 0;
    border-top: 1px solid var(--fp-divider);
    border-radius: 0;

    &:first-child {
      border-top: 0;
    }
  }

  header {
    gap: 6px;
  }

  header a {
    gap: 6px;
  }

  img {
    width: 20px;
    height: 20px;
    border-radius: var(--fp-avatar-radius);
  }

  time {
    font-size: 11px;
  }

  .moon-body {
    margin-top: 4px;
    padding-left: 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--fp-text);
  }

  .moon-body :deep(img:not(.emoji)) {
    display: inline-block;
    width: 20px;
    height: 20px;
    max-inline-size: min(100%, 20px);
    max-block-size: 20px;
    border-radius: 3px;
    vertical-align: middle;
    cursor: zoom-in;
  }

  .moon-body :deep(.moon-image-button) {
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
    max-width: 100%;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: transparent;
    cursor: zoom-in;

    &:focus-visible { outline: 2px solid var(--fp-link); }
  }
}
.avatar-only {
  gap: 0;
  li { display: grid; grid-template-columns: 20px minmax(0,1fr); align-items: start; column-gap: 7px; padding: 6px 0; }
  li.can-quote { grid-template-columns: 20px minmax(0,1fr) 28px; }
  header { grid-column: 1; grid-row: 1; margin-top: 1px; }
  header a { display: block; }
  header img { display: block; width: 20px; height: 20px; border-radius: var(--fp-avatar-radius-small); }
  .moon-content { grid-column: 2; grid-row: 1; }
  .moon-body { margin: 0; padding: 0; font-size: 12px; line-height: 1.45; }
}
.moon-share {
  display: grid;
  place-items: center;
  grid-column: 3;
  grid-row: 1;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--fp-muted);
  cursor: pointer;

  svg { width: 16px; height: 16px; }
  &:hover, &:focus-visible { background: var(--fp-hover); color: var(--fp-text); }
  &:focus-visible { outline: 2px solid var(--fp-link); outline-offset: 1px; }
  &:active { cursor: grabbing; }
}

.author-hidden {
  gap:0;
  li { display:flex; flex-direction:column; padding:18px 4px; border:0; border-bottom:1px solid var(--fp-divider); border-radius:0; background:transparent; }
  li:last-child { border-bottom:0; }
  header { order:1; margin-top:10px; color:var(--fp-muted); font-size:12px; }
  time { margin-left:0; margin-right:auto; }
  .moon-body { margin:0; padding:0; font-size:14px; }
}
</style>
