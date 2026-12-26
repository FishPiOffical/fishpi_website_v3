<script setup lang="ts">
import { computed } from 'vue'
import type { CropId } from '@/api/v3-farm'
import type { FairPage } from '@/api/v3-town-fair'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import { spriteStyle } from '../picture'
import { customer, flags, guests, illustration, spots, stallArt } from './fair'

const props = defineProps<{
  seed: CropId | ''; title: string; guest: FairPage['guest']; destination: FairPage['destination']
  decoration: FairPage['decoration']; motif: FairPage['motif']; dye: boolean; note: string
}>()
const image = computed(() => illustration(props.destination).src)
const visitor = computed(() => customer(props.guest))
const stall = computed(() => stallArt(props.seed, props.decoration, props.motif))
</script>

<template>
  <section class="town-scene flowers" :class="{ dyed: dye }" aria-label="渡口花市布置">
    <div aria-hidden="true" class="backdrop" :style="{ backgroundImage: 'url(' + image + ')' }"></div>
    <div class="town-hud">
      <h1 class="town-badge">渡口花市</h1>
      <span class="town-badge">{{ spots[destination || 'bridge'] }}</span>
    </div>
    <div class="market-stall" aria-hidden="true">
      <span v-for="part in stall.layers" :key="part.x" class="stall-layer"
        :style="{ ...spriteStyle(part.image), left: part.x / 4.6 + '%', top: part.y / 4.4 + '%',
          width: part.w / 4.6 + '%', height: part.h / 4.4 + '%' }"></span>
      <div class="flag">
        <span v-if="motif === 'sample'" class="stall-motif" :style="spriteStyle(stall.flag)"></span>
        <img v-else class="stall-motif" :src="stall.flag.src" alt="" />
        {{ flags[motif] }}
      </div>
      <b>{{ title }}</b>
    </div>
    <span v-if="guest === 'gardener' || guest === 'painter'" class="person regular"
      aria-hidden="true" :style="spriteStyle(visitor)" />
    <HarvestGuest v-else class="person" :name="guest" />
    <div class="greeting" aria-live="polite"><b>{{ guests[guest] }}</b>{{ note }}</div>
  </section>
</template>

<style scoped>
.flowers { --shade: #923d26; --baseline: 19%; min-height: 510px; container-type: size; }
.dyed { --shade: #245e50; }
.backdrop { position: absolute; inset: 0; background: center 58% / cover no-repeat; }
.backdrop::after { content: ""; position: absolute; inset: 0; background: linear-gradient(#3b492124, transparent 33%, #37260d55); }
.market-stall {
  position: absolute; width: min(47%, 66cqh, 430px); aspect-ratio: 23 / 22; left: 9%; bottom: var(--baseline);
  filter: drop-shadow(0 8px 5px #27150955); container-type: inline-size;
}
.stall-layer { position: absolute; display: block; background-repeat: no-repeat; }
.flag {
  position: absolute; top: 29%; left: 63%; width: 21%; height: 30%; padding-top: 3%;
  background: linear-gradient(90deg, #51270f33, transparent 20% 80%, #51270f33), var(--shade);
  clip-path: polygon(0 0,100% 0,100% 100%,50% 86%,0 100%);
  color: #ffefbb; text-align: center; font-size: 4cqw; font-weight: 750;
}
.stall-motif { margin: 0 auto; width: 72%; aspect-ratio: 1; display: block; border-radius: 50%; background-repeat: no-repeat; }
.flag img { object-fit: cover; }
.market-stall b {
  position: absolute; left: 23%; top: 80.5%; translate: 0 -50%; width: 54%; text-align: center;
  color: #5a321b; font-size: 7.5cqw; font-family: var(--town-title); line-height: 1.15;
}
.person {
  position: absolute; bottom: var(--baseline); right: 25%; translate: 50% 0;
  width: auto; height: min(46cqw, 62%); filter: drop-shadow(0 7px 7px #41210c88);
}
.regular { aspect-ratio: 2/3; background-repeat: no-repeat; }
.greeting { position: absolute; left: 6%; right: 6%; bottom: 5%; padding: 13px 22px; border-radius: 12px;
  background: #fff9e9f5; border: 2px solid #e8c281; box-shadow: 0 4px 0 #77392380; font-size: clamp(14px,2cqw,18px); }
.greeting b { margin-right: 12px; color: #963c18; }
@media (max-width: 940px) {
  .flowers { --baseline: 21%; min-height: 0; aspect-ratio: 1.45; }
  .greeting { bottom: 4%; left: 4%; right: 4%; font-size: 13px; line-height: 1.5; padding: 6px 10px; }
  .market-stall { width: 45%; }
  .person { height: 58%; }
}
@media (max-width: 520px) {
  .flowers { --baseline: 25%; aspect-ratio: 1.08; }
  .person { height: 53%; right: 22%; }
  .market-stall { width: 53%; left: 6%; }
  .flowers .town-badge { padding: 5px 9px; font-size: 14px; }
}
@media (max-width: 380px) {
  /* 最长的纪念照寄语会排三行，给摊脚和鞋子留出位置。 */
  .flowers { --baseline: 92px; min-height: 320px; }
  .person { height: 52cqw; }
}
</style>
