<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Album } from '@/api/v3-town-album'
import PetIcon from '@/components/pets/PetIcon.vue'
import { drawAlbum } from './print'

const props = defineProps<{ album: Album }>()
defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const url = ref('')
const failed = ref(false)
let live = true
async function render() {
  failed.value = false
  try {
    const image = await drawAlbum(props.album)
    if (live) url.value = URL.createObjectURL(image)
  } catch {
    if (live) failed.value = true
  }
}

onMounted(() => {
  dialog.value?.showModal()
  void render()
})
onBeforeUnmount(() => {
  live = false
  dialog.value?.close()
  if (url.value) URL.revokeObjectURL(url.value)
})
</script>

<template>
  <dialog ref="dialog" aria-labelledby="export-title" @close="$emit('close')" @click.self="dialog?.close()">
    <div class="export-paper">
      <header>
        <h2 id="export-title">第 {{ album.edition }} 版 · 冬日画册</h2>
        <button type="button" aria-label="关闭预览" @click="dialog?.close()"><PetIcon name="close" /></button>
      </header>
      <div class="export-view" tabindex="0" aria-label="长图预览">
        <img v-if="url" :src="url" alt="冬日画册导出预览">
        <p v-else-if="failed" role="alert">图片没生成。<button type="button" class="album-link" @click="render">重新生成</button></p>
        <p v-else role="status">正在把回忆印在一起…</p>
      </div>
      <p>图片只在本机生成，手机也可以长按保存。</p>
      <a v-if="url" class="book-primary" :href="url" :download="'冬日画册-' + album.day + '-第' + album.edition + '版.png'">保存图片</a>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(530px, 94vw); max-width: none; max-height: 94dvh; border: 0; padding: 0; margin: auto;
  color: var(--ink); background: var(--sheet); border-radius: 15px; box-shadow: 0 18px 80px #160c045e;
}
dialog::backdrop { background: #100c07ab; }
.export-paper { display: flex; flex-direction: column; max-height: 94dvh; gap: 12px; padding: 12px 18px 22px; text-align: center; }
header { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
header h2 { font-size: 21px; }
header button { display: grid; place-items: center; min-width: 40px; height: 40px; }
.export-view { min-height: 90px; overflow-y: auto; overscroll-behavior: contain; border-radius: 5px; background: #f1e8d6; }
.export-view img { width: 100%; display: block; }
.export-view p { margin-block: 24px; }
.export-paper > p { font-size: 13px; color: var(--ink-soft); }
.book-primary { text-decoration: none; flex: none; }
@media (max-height: 450px) {
  .export-paper { padding: 4px 10px 9px; gap: 5px; }
  .export-paper > p { display: none; }
}
</style>
