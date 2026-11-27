<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import MaterialCost from './MaterialCost.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const realm = ref(props.player.realm), ink = ref<'plain' | 'color'>('plain')
const design = computed(() => props.catalog.rubbing)
const owned = computed(() => props.player.rubbings.find(row => row.realm === realm.value))
</script>
<template>
  <details class="cult-panel"><summary>图录拓印</summary>
    <p>将历练过的地图收入图录。每次拓印获得一张，可重复收藏。</p>
    <div class="cult-inline">
      <label>拓印地图<select v-model="realm"><option v-for="r in catalog.world.regions.filter(r => r.id <= player.realm)" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
      <label>墨色<select v-model="ink"><option value="plain">素墨</option><option value="color">彩墨</option></select></label>
    </div>
    <p>本图已收藏素墨 {{ owned?.plain ?? 0 }} 张、彩墨 {{ owned?.color ?? 0 }} 张。</p>
    <MaterialCost :catalog="catalog" :player="player" :realm="realm" :herb="design.herb" :beast="design.beast" :catalysts="design.catalysts" :grade="0" :fee-units="ink === 'plain' ? design.plainFeeUnits : design.colorFeeUnits" v-slot="{ affordable }">
      <button :disabled="locked || !affordable" @click="emit('command', { action: 'rubbing', realm, ink })">制作{{ ink === 'plain' ? '素墨' : '彩墨' }}拓印</button>
    </MaterialCost>
  </details>
</template>
