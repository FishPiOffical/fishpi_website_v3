<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Town } from '@/api/v3-town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { seasons } from './landscape'
import { drawPostcard } from './postcard'

const props = defineProps<{ stamps: NonNullable<Town['stamps']>; season: Town['season']; night: boolean }>()
defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const preview = ref('')
const failed = ref(false)
const season = ref(props.season)
const night = ref(props.night)
let serial = 0

async function paint() {
  const ticket = ++serial
  failed.value = false
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  try {
    const data = await drawPostcard(season.value, night.value, props.stamps)
    if (serial === ticket) preview.value = URL.createObjectURL(data)
  } catch {
    if (serial === ticket) failed.value = true
  }
}

onMounted(() => {
  dialog.value?.showModal()
  void paint()
})
onBeforeUnmount(() => {
  serial++
  dialog.value?.close()
  if (preview.value) URL.revokeObjectURL(preview.value)
})
</script>

<template>
  <dialog ref="dialog" aria-labelledby="postcard-title" @close="$emit('close')" @click.self="dialog?.close()">
    <div class="postcard">
      <header>
        <h2 id="postcard-title">小镇明信片</h2>
        <button type="button" aria-label="关闭明信片" @click="dialog?.close()"><PetIcon name="close" /></button>
      </header>
      <div class="seasons" role="group" aria-label="明信片季节">
        <button v-for="(_, key) in seasons" :key="key" type="button" :aria-pressed="season === key"
          @click="season = key; paint()">{{ key }}</button>
      </div>
      <div class="preview">
        <img v-if="preview" :src="preview" alt="小镇风景和按收集顺序排列的六枚纪念章">
        <button v-else-if="failed" type="button" @click="paint">明信片没画好，点此重试</button>
        <span v-else role="status">正在拓印六枚纪念章…</span>
      </div>
      <p>只带上风景和盖章日期。手机也可以长按图片保存。</p>
      <div class="actions">
        <button type="button" @click="night = !night; paint()"><PetIcon :name="night ? 'wake' : 'rest'" />换{{ night ? '白天' : '夜景' }}</button>
        <a v-if="preview" :download="'摸鱼小镇-' + season + (night ? '夜' : '日') + '.png'" :href="preview">保存明信片</a>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  padding: 0; width: min(92vw, 520px); border: 1px solid var(--town-line); background: var(--town-paper);
  border-radius: 20px; color: var(--town-ink); max-height: 94dvh; margin: auto; overscroll-behavior: contain;
}
dialog::backdrop { background: #18190fc2; }
.postcard { padding: 12px 20px 20px; }
header,.actions,.actions > *,header button { display: flex; align-items: center; }
header { justify-content: space-between; margin-bottom: 10px; }
h2 { font-size: 21px; }
header button { width: 42px; height: 42px; justify-content: center; }
.seasons { display: flex; background: var(--town-tint); border-radius: 12px; margin: 0 0 12px; padding: 3px; }
.seasons button { flex: 1; min-height: 38px; border-radius: 9px; font-weight: 700; }
.seasons [aria-pressed="true"] { color: var(--town-green); background: var(--town-plain); box-shadow: 0 1px 4px #76541626; }
.preview { display: grid; place-items: center; min-height: min(64vw, 44dvh); color: var(--town-green); }
.preview img { display: block; max-width: 100%; max-height: 60dvh; box-shadow: 0 3px 12px #513f2925; }
p { margin: 12px 0; color: var(--town-muted); font-size: 13px; }
.actions { gap: 12px; }
.actions > * { padding: 8px 12px; min-height: 44px; justify-content: center; font-weight: 700; border-radius: 11px; }
.actions button { gap: 6px; color: var(--town-green); background: var(--town-tint); }
.actions a { flex: 1; background: #19604c; color: #fff9e8; text-decoration: none; }
@media (min-width: 540px) and (max-height: 680px) {
  /* 横屏并排展示预览和操作，换季重绘时也为明信片保留位置。 */
  dialog { width: min(94vw, 720px); }
  .postcard {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 10px 18px;
    align-items: center;
    padding: 12px 16px;
  }
  header, .seasons, p { margin: 0; }
  .preview {
    grid-area: 1 / 1 / 5 / 2;
    min-width: 0;
    min-height: 0;
    height: min(82dvh, 46vw, 350px);
  }
  .preview img { max-height: 100%; min-width: 0; min-height: 0; object-fit: contain; }
}
</style>
