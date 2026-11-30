<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import PetIcon from '@/components/pets/PetIcon.vue'
import { formatDateTime } from '@/utils/time'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; overview?: boolean }>()
const emit = defineEmits<{ harvest: []; manage: [] }>()
const plot = computed(() => props.player.journey.plot)
const seed = computed(() => props.catalog.journey.seeds.find(s => s.region === plot.value?.region))
const ripe = computed(() => !!plot.value && props.player.serverNow >= plot.value.readyAt)
const name = computed(() => plot.value ? seed.value?.name ?? '未识别的染植' : '尚未种植')
const art = computed(() => seed.value && seed.value.region >= 0 && seed.value.region < 9
  ? cultivationImage((ripe.value ? 'flower-' : 'seed-') + seed.value.region + '.webp') : undefined)
const detail = computed(() => {
  if (!plot.value) return '采到的染种可以种进这块灵圃。每次培育一株。'
  const dye = seed.value && (props.catalog.gear.items.find(i => i.id === seed.value?.dye)?.name ?? seed.value.dye)
  return [props.catalog.world.regions.find(r => r.id === plot.value?.region)?.name,
    formatDateTime(plot.value.readyAt) + ' 成熟', dye && '收获染方 · ' + dye].filter(Boolean).join('\n')
})
function harvest() {
  if (ripe.value && !props.locked) emit('harvest')
}
</script>

<template>
  <section class="abode-detail-card garden-plot" aria-label="洞府灵圃">
    <div class="abode-specimen" tabindex="0" role="img" :aria-label="name" :data-item-name="name" :aria-description="detail">
      <img v-if="art" :src="art" alt="" width="100" height="100"><PetIcon v-else name="growth" />
    </div>
    <div class="abode-specimen-copy">
      <h3>洞府灵圃</h3><strong>{{ name }}</strong>
      <small v-if="plot">{{ ripe ? '已成熟' : '培育中' }}</small>
      <div class="abode-card-actions">
        <button v-if="ripe" type="button" class="cult-primary" :disabled="locked" @click="harvest">收获染方</button>
        <button v-if="overview" id="abode-open-garden" type="button" @click="emit('manage')">{{ plot ? '查看染方' : '选择染种' }}</button>
      </div>
    </div>
  </section>
</template>
