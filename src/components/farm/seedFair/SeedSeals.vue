<script setup lang="ts">
import { computed } from 'vue'
import type { Crop } from '@/api/v3-farm'
import { starterIds } from '@/api/v3-farm-mix'
import type { SeedFair } from '@/api/v3-farm-seed-fair'
import FarmArt from '../FarmArt.vue'

const props = defineProps<{ crops: Crop[]; seals: SeedFair['seals'] }>()
const marks = computed(() => starterIds.map(id => {
  const crop = props.crops.find(c => c.id === id)!
  const seal = props.seals.find(s => s.crop === id)
  return { crop, state: !seal ? '未收集' : seal.gold ? '金印' : '已收集', gold: seal?.gold }
}))
</script>

<template>
  <section class="seed-seals town-line" aria-label="我的种子印">
    <div class="town-row"><b>种子印 {{ seals.length }}/6</b><small>金印 {{ seals.filter(s => s.gold).length }}/6</small></div>
    <div class="seed-stamps">
      <div v-for="{ crop, gold, state } in marks" :key="crop.id" class="seed-mark"
        :aria-label="crop.name + '，' + state" role="img" :title="crop.name + ' · ' + state">
        <div class="seed-stamp" :class="{ gold, missing: gold == null }">
          <FarmArt :name="crop.id" /><span v-if="gold">金</span>
        </div>
        <small>{{ crop.name }}</small>
      </div>
    </div>
  </section>
</template>
