<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { CropId } from '@/api/v3-farm'
import { useFarmStore } from '@/stores/farm'
import { useGameClock } from '@/composables/useGameClock'
import FarmArt from '@/components/farm/FarmArt.vue'
import FarmBook from '@/components/farm/FarmBook.vue'
import type { FarmTab } from '@/components/farm/farm'
import '@/components/farm/farm.css'
import GameStatus from './GameStatus.vue'

const bed = defineModel<number>('bed', { required: true })
const seed = defineModel<CropId>('seed')
const emit = defineEmits<{ enter: [tab: FarmTab] }>()
const store = useFarmStore()
const farm = computed(() => store.state)
const now = useGameClock(store)
const plots = ref<HTMLElement>()
defineExpose({ refresh: () => !store.busy && !store.loading ? store.reload() : undefined })
onMounted(async () => {
  await store.enter()
  await nextTick()
  // 去完整农场后原按钮已卸载。只在焦点还停在小院外框时，接回选中的地块。
  if (plots.value?.closest('.town-home') === document.activeElement)
    plots.value?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
})
onBeforeUnmount(store.leave)
</script>

<template>
  <div class="farm-page town-col" :aria-busy="store.busy || store.loading">
    <GameStatus :game="store" />
    <template v-if="farm?.revision && bed > 0 && bed <= Math.min(farm.beds.length, 3)">
      <div ref="plots" class="plots" role="group" aria-label="选择菜畦">
        <button v-for="(plot, i) in farm.beds.slice(0, 3)" :key="i" type="button" :aria-pressed="bed === i + 1"
          :disabled="store.busy || store.confirming" @click="bed = i + 1">
          <FarmArt :name="plot?.crop ?? 'sow'" :variant="!!plot?.strain && plot.strain !== 'trial'" />第 {{ i + 1 }} 块
        </button>
      </div>
      <FarmBook individual tab="field" v-model:seed="seed" :farm="farm" :now="now" :selected="bed"
        @pick="emit('enter', 'field')" @update:tab="emit('enter', $event)" />
      <RouterLink class="town-row town-link town-line" to="/farm?from=town&tab=warehouse">
        <span class="town-inline"><FarmArt name="warehouse" />整理仓库</span>
        <small>{{ farm.used }} / {{ farm.tier.capacity }} 份</small>
      </RouterLink>
    </template>
    <p v-else-if="store.loading" role="status">正在查看田地…</p>
    <RouterLink v-else class="town-secondary" to="/farm?from=town">查看全部田地</RouterLink>
  </div>
</template>

<style scoped>
.plots { display: grid; grid-template-columns: repeat(3,1fr); gap: 6px; }
.plots button {
  display: flex; justify-content: center; align-items: center; gap: 4px; min-height: 42px;
  background: var(--town-plain); border: 1px solid var(--town-line); border-radius: 10px;
  color: var(--town-muted); font-size: 13px; font-weight: 700;
}
.plots button[aria-pressed="true"] { color: var(--town-green); background: var(--town-tint); border-color: currentColor; }
.plots button:hover { color: var(--town-green); }
.farm-art { width: 24px; }
</style>
