<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import { formatDate, formatDateTime, timeISO } from '@/utils/time'
const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState }>()
defineEmits<{ collections: [] }>()
const dyes = computed(() => props.catalog.journey.seeds.filter(seed => props.player.gear.owned.some(item => item.id === seed.dye)).length)
const rows = computed(() => {
  const realms = [...props.catalog.realms.map(r => ({ id:r.id, name:r.name })), {id:9, name:'飞升'}]
  return realms.map(r => ({ ...r, reached: r.id <= (props.player.ascended ? 9 : props.player.realm),
    at: props.player.realmHistory?.find(h => h.realm === r.id)?.reachedAt }))
})
</script>
<template>
  <details id="cultivation-history" class="cult-panel realm-history" :open="player.ascended">
    <summary>九境修行历程</summary>
    <ol><li v-for="r in rows" :key="r.id" :class="{ reached:r.reached }">
      <strong>{{ r.name }}</strong>
      <time v-if="r.at != null" :datetime="timeISO(r.at)" :title="formatDateTime(r.at)">{{ formatDate(r.at) }}</time>
      <small v-else>{{ r.reached ? '时间未记录' : '尚未到达' }}</small>
    </li></ol>
    <div v-if="player.ascended" class="ascension-collection">
      <h3>我的山海手记</h3>
      <p><span v-if="player.world.encounterJournal">九境奇遇 {{ player.world.encounterJournal.length }} 篇 · </span><span v-else-if="player.world.groveJournal">青竹谷奇遇 {{ player.world.groveJournal.length }} 篇 · </span>驿站画页 {{ player.journey.pages.length }} 张 · 已掌握染方 {{ dyes }} 种</p>
      <button type="button" @click="$emit('collections')">按地图查看收藏</button>
    </div>
  </details>
</template>
