<script setup lang="ts">
import { cultivationImageCss } from '@/utils/cultivationImages'
import { computed } from 'vue'
import type { ChatCultivationStatus } from '@/api/v3-chat-game-status'
import CultivationAvatar from '@/components/cultivation/CultivationAvatar.vue'
import { petSpeciesChoices } from '@/components/pets/species'

const props = defineProps<{ card: ChatCultivationStatus }>()
const activities = { idle: '闲居', meditate: '打坐中', hunt: '历练中', boss: '挑战首领' }
const atHome = computed(() => props.card.activity === 'idle' || props.card.activity === 'meditate')
const backdrop = computed(() => {
  const region = props.card.region
  return atHome.value || region === undefined ? 'abode-small' : 'map-' + region
})
const species = computed(() => petSpeciesChoices.find(s => s.id === props.card.companion?.species))
const portrait = computed(() => species.value && '/images/pets/' + species.value.id + '.webp')
</script>

<template>
  <div class="scene" :style="{ backgroundImage: cultivationImageCss(backdrop + '.webp') }">
    <div class="identity">
      <small>灵宠修仙</small>
      <strong>{{ card.stageName }}</strong>
      <span><i aria-hidden="true"></i>{{ [atHome ? '洞府' : card.mapName, activities[card.activity]].filter(Boolean).join(' · ') }}</span>
    </div>
    <div class="figure">
      <img v-if="portrait" :src="portrait" alt="" class="companion" width="42" height="42">
      <CultivationAvatar :look="card.look" :variant="card.portraitVariant ?? 'male'" :dye="card.dyeColor" :relic="card.relic" size="map"
        direction="sw" :pose="card.activity === 'meditate' ? 'meditate' : 'standing'" />
    </div>
  </div>
  <div v-if="card.companion" class="companion-line">
    <img v-if="portrait" :src="portrait" alt="" width="26" height="26">
    <strong>同行灵宠</strong><span>{{ card.companion.name }}<template v-if="species"> · {{ species.name }}</template></span>
  </div>
</template>

<style scoped>
.scene {
  isolation:isolate; position:relative; display:flex; align-items:center; min-height:132px; overflow:hidden;
  border-radius:8px; color:#fff9e6; background-color:#254b3d; background-position:center; background-size:cover;
}
.scene::before {
  content:''; position:absolute; inset:0; z-index:-1;
  background:linear-gradient(90deg,#163d32f5 0%,#1d4436e6 38%,#2b4d3699 61%,#2840311a 100%);
}
.identity { position:relative; z-index:1; display:grid; gap:5px; max-width:63%; padding:15px 0 15px 14px; }
.identity small { font-size:10px; font-weight:650; letter-spacing:.13em; }
.identity strong { font:600 clamp(18px,4vw,23px)/1.3 "Songti SC","Noto Serif CJK SC",serif; }
.identity span { display:flex; align-items:center; gap:5px; font-size:12px; }
.identity i { flex:none; width:6px; height:6px; border-radius:50%; background:#c7e9a8; }
.figure { position:absolute; bottom:3px; right:1%; width:35%; height:auto; aspect-ratio:1; }
.companion { position:absolute; right:76%; bottom:1%; width:35%; height:auto; }
.companion-line { display:flex; align-items:center; gap:6px; padding:8px 0 0; font-size:12px; }
.companion-line img { object-fit:contain; }
.companion-line strong { flex:none; }
.companion-line span { overflow-wrap:anywhere; color:var(--fp-muted); }
</style>
