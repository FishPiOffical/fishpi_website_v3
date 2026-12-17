<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { imageThumbnail } from '@/utils/avatar'
import type { ContestWork } from '@/api/v3-contests'

const props = defineProps<{ work: ContestWork; compact?: boolean }>()
const reader = ref<HTMLDialogElement>()
const body = ref<HTMLDivElement>()
const enlarged = ref(false)
const failedImage = ref(false)
const failedOriginal = ref(false)
const image = ref(false)
const long = props.work.content.length > (props.compact ? 32 : 90) || props.work.content.split('\n').length > 3
const excerpt = long ? Array.from(props.work.content.slice(0, 320)).slice(0, 160).join('') : props.work.content
// 仅在当前作品挂载期间记住阅读位置，切换活动、账号或选票后清除。
let progress = 0

async function preview(picture: boolean) {
  failedOriginal.value = false
  image.value = picture
  enlarged.value = true
  await nextTick()
  reader.value?.showModal()
  if (body.value) body.value.scrollTop = picture ? 0 : progress
}
function close() {
  if (!image.value && body.value) progress = body.value.scrollTop
  reader.value?.close()
}
</script>

<template>
  <button v-if="work.imageUrl" type="button" class="work-image" :class="{ compact }" :aria-label="'放大查看' + work.title" @click="preview(true)">
    <img v-if="!failedImage" :src="imageThumbnail(work.imageUrl, 420)" alt="" loading="lazy" referrerpolicy="no-referrer" @error="failedImage = true" />
    <span v-else>缩略图加载失败，查看原图</span>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M5 9V5h4m6 0h4v4m0 6v4h-4M9 19H5v-4" />
    </svg>
  </button>
  <div class="work-copy" :class="{ compact }">
    <h3>{{ work.title }}</h3>
    <p v-if="work.content" :class="{ excerpt: long }">{{ excerpt }}</p>
    <button v-if="long" class="ct-link" type="button" :aria-label="'阅读全文 · ' + work.title" @click="preview(false)">阅读全文</button>
  </div>
  <dialog ref="reader" :aria-label="work.title" class="work-reader" @cancel.prevent="close" @close="enlarged = false">
    <template v-if="enlarged">
      <header>
        <h3>{{ work.title }}</h3>
        <button type="button" aria-label="关闭" class="ct-button" autofocus @click="close">关闭</button>
      </header>
      <div ref="body" class="reader-body" tabindex="0">
        <button v-if="image && failedOriginal" type="button" class="ct-button" @click="failedOriginal = false">原图加载失败，重试</button>
        <img v-else-if="image" :src="work.imageUrl" :alt="work.title" referrerpolicy="no-referrer" @error="failedOriginal = true" />
        <p v-else>{{ work.content }}</p>
      </div>
    </template>
  </dialog>
</template>

<style scoped>
.work-image {
  display: grid; place-items: center; position: relative; width: 100%; padding: 0;
  background: var(--fp-elevated); color: var(--fp-muted); cursor: zoom-in; overflow: hidden;
  aspect-ratio: 16 / 9;
}
.work-image img { position: absolute; width: 100%; height: 100%; object-fit: contain; transition: transform .2s ease; }
.work-image svg { position: absolute; right: 10px; bottom: 10px; color: #fff; background: #0c253e9e; padding: 4px; border-radius: 7px; box-sizing: content-box; }
.work-image:focus-visible { outline-offset: -4px; }
.work-image.compact { aspect-ratio: 4 / 3; }
.work-image.compact svg { width: 16px; height: 16px; right: 6px; bottom: 6px; }
@media (hover: hover) { .work-image:hover img { transform: scale(1.02); } }
.work-copy { padding: 16px 18px; flex: 1; }
.work-copy.compact { padding: 10px 16px; }
.work-copy.compact h3 { font-size: 15px; }
.work-copy.compact p { font-size: 13px; line-height: 1.6; }
h3 { margin: 0; font-size: 17px; line-height: 1.5; color: var(--fp-title); }
p { margin: 6px 0 0; color: var(--fp-head); font-size: 14px; line-height: 1.75; white-space: pre-wrap; }
.excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.work-reader {
  padding: 0; border: 0; border-radius: 16px; background: var(--fp-card); color: var(--fp-text);
  width: min(780px, 95vw); max-height: 90vh; max-height: 90dvh; overscroll-behavior: contain; overflow-wrap: anywhere;
}
.work-reader[open] { display: flex; flex-direction: column; }
.work-reader::backdrop { background: rgb(10 24 40 / .66); }
.work-reader header { display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 12px 18px; background: var(--fp-card); border-bottom: 1px solid var(--fp-border); }
.work-reader header button { flex-shrink: 0; }
.work-reader h3 { max-height: 20dvh; overflow: auto; }
.reader-body { padding: 20px; overflow: auto; overscroll-behavior: contain; }
.reader-body:focus-visible { outline: 2px solid var(--contest-ink); outline-offset: -2px; }
.reader-body img { display: block; max-width: 100%; max-height: 70vh; margin: auto; object-fit: contain; }
.reader-body p { margin: 0; color: var(--fp-text); font-size: 16px; line-height: 1.95; }
</style>
