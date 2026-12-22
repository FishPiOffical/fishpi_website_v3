<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import type { Arrangement } from '@/api/v3-town-album'
import { getPond } from '@/api/v3-town-pond'
import PetIcon from '@/components/pets/PetIcon.vue'
import type { TownPanel } from '../town'
import { choices, paper, pondPages, selected, spriteStyle, type Season } from './pages'

const props = defineProps<{ state: Town; layout: Arrangement; page: Season }>()
const emit = defineEmits<{ open: [panel: TownPanel]; change: [value: Partial<Arrangement>] }>()
const retry = ref(0)
const pending = ref(false)
const error = ref(false)
const lamps = shallowRef<ReturnType<typeof pondPages>>([])
const chapter = computed(() => paper[props.page])
const options = computed(() => choices(props.state, props.page, lamps.value))
const current = computed(() => selected(props.layout, props.page))
const missing = computed(() => current.value && !options.value.some(o => o.id === current.value))

// 灯船信息仅在编排夏页时读取。离页、换人、刷新均丢弃迟到的旧结果。
watch([() => props.page, () => props.state, retry], async ([page], _, cleanup) => {
  let live = true
  cleanup(() => { live = false })
  lamps.value = []
  error.value = false
  pending.value = page === 'summer'
  if (!pending.value) return
  try {
    const pond = await getPond()
    if (live) lamps.value = pondPages(pond)
  } catch {
    if (live) error.value = true
  } finally {
    if (live) pending.value = false
  }
}, { immediate: true })
</script>

<template>
  <div class="season-picker">
    <div class="album-line">
      <h2>{{ chapter.subtitle }}</h2>
      <button class="album-link" type="button" :aria-pressed="!current" @click="emit('change', { [page]: null })">
        <PetIcon v-if="!current" name="check" />留白
      </button>
    </div>
    <p v-if="pending" role="status" class="album-help">正在翻阅池塘手记…</p>
    <p v-else-if="error" class="album-help" role="alert">
      灯船手记没读到。<button class="album-link" type="button" @click="retry++">重新读取</button>
    </p>
    <p v-else-if="missing" role="alert" class="album-help">这份回忆有了变化，请重新选择或留白。</p>
    <p v-else-if="!options.length" class="album-help">{{ chapter.hint }}<br>这页可以先留白，随时回来补上。</p>
    <div v-if="options.length" class="memory-options" :class="{ meals: page === 'autumn' }" :aria-label="chapter.title" role="group">
      <button v-for="item in options" :key="item.id" type="button" class="paper-choice" :aria-pressed="current === item.id"
        @click="emit('change', item.change)">
        <i aria-hidden="true" :style="spriteStyle(item.icon)" :class="{ scenery: page === 'spring' }"></i>
        <span>{{ item.title }}<small>{{ item.detail }}</small></span>
        <PetIcon v-if="current === item.id" name="check" />
      </button>
    </div>
    <div class="other-stops">
      <button v-if="page !== 'autumn' || state.harvest" class="album-link" type="button"
        @click="emit('open', chapter.place)">{{ chapter.link }}<PetIcon name="chevron" /></button>
      <button v-if="page === 'autumn'" class="album-link" type="button" @click="emit('open', 'market')">去鱼丸摊<PetIcon name="chevron" /></button>
    </div>
  </div>
</template>

<style scoped>
.season-picker { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.memory-options {
  display: grid; padding: 4px; margin: 0 -4px; gap: 7px; align-content: start;
  max-height: 246px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #a1987b transparent;
}
.memory-options.meals { grid-template-columns: repeat(2, minmax(0, 1fr)); max-height: 256px; }
.memory-options .paper-choice {
  position: relative; display: flex; align-items: center; text-align: left; gap: 12px; padding: 8px 12px;
  line-height: 1.4; font-weight: 700; min-height: 68px;
}
.memory-options i { display: block; width: 48px; aspect-ratio: 1; flex: none; background-repeat: no-repeat; }
.memory-options i.scenery { width: 76px; aspect-ratio: 1.8; border-radius: 2px; }
.memory-options small { display: block; font-size: 12px; color: var(--ink-soft); margin-top: 3px; font-weight: 500; }
.memory-options svg { position: absolute; width: 16px; right: 9px; top: 9px; }
.meals .paper-choice { gap: 5px; padding-inline: 6px; font-size: 13px; }
.meals svg { right: 2px; top: 2px; width: 13px; }
.meals i { width: clamp(28px, 3vw, 46px); }
.other-stops { display: flex; gap: 18px; }
@media (max-width: 950px) {
  .memory-options .paper-choice { min-height: 57px; }
  .memory-options i { width: 39px; }
  .meals i { width: 27px; }
  .meals .paper-choice { font-size: 12px; padding: 6px 4px; }
}
@media (max-width: 720px) {
  .season-picker { gap: 4px; }
  .memory-options { max-height: 196px; }
  .memory-options.meals { max-height: 199px; }
}
@media (max-width: 362px) {
  .memory-options.meals { grid-template-columns: minmax(0, 1fr); }
}
</style>
