<script setup lang="ts">
import { computed } from 'vue'
import type { CropId } from '@/api/v3-farm'
import type { FairPage } from '@/api/v3-town-fair'
import FarmArt from '@/components/farm/FarmArt.vue'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import { flags, guests, illustration, spots } from './fair'
import { cultivationImage } from '@/utils/cultivationImages'

const props = defineProps<{
  seed: CropId | ''; title: string; guest: FairPage['guest']; destination: FairPage['destination']
  decoration: FairPage['decoration']; motif: FairPage['motif']; dye: boolean; note: string
}>()
const image = computed(() => illustration(props.destination).src)
</script>

<template>
  <section class="town-scene flowers" :class="{ dyed: dye }" aria-label="渡口花市布置">
    <div aria-hidden="true" class="backdrop" :style="{ backgroundImage: 'url(' + image + ')' }"></div>
    <div class="town-hud">
      <h1 class="town-badge">渡口花市</h1>
      <span class="town-badge">{{ spots[destination || 'bridge'] }}</span>
    </div>
    <div class="market-stall" aria-hidden="true">
      <div class="post"></div>
      <div class="awning"></div>
      <div class="flag">
        <FarmArt v-if="motif === 'sample'" name="daisy" />
        <img v-else :src="cultivationImage('page-0-' + motif + '.webp')" alt="" />
        {{ flags[motif] }}
      </div>
      <div class="shelf"></div>
      <div v-if="decoration === 'box'" class="lunch"><FarmArt name="daisy" /></div>
      <div v-if="decoration === 'stall'" class="flowers-line">
        <FarmArt v-for="n in 7" :key="n" :name="n % 2 ? 'rose' : 'daisy'" />
      </div>
      <FarmArt class="goods" :name="seed || 'sunflower'" :variant="!!seed" />
      <FarmArt class="goods companion-crop" :name="seed || 'daisy'" :variant="!!seed" />
      <b>{{ title }}</b>
    </div>
    <img v-if="guest === 'gardener' || guest === 'painter'" class="animal" alt=""
      :src="'/images/town/album/' + (guest === 'painter' ? 'cat' : 'rabbit') + '.webp'" />
    <HarvestGuest v-else class="person" :name="guest" />
    <div class="greeting" aria-live="polite"><b>{{ guests[guest] }}</b>{{ note }}</div>
  </section>
</template>

<style scoped>
.flowers { --shade: #b35136; --light: #e98553; min-height: 510px; container-type: inline-size; }
.dyed { --shade: #1b654e; --light: #4e9b86; }
.backdrop { position: absolute; inset: 0; background: center 58% / cover no-repeat; }
.backdrop::after { content: ""; position: absolute; inset: 0; background: linear-gradient(#3b492124, transparent 33%, #37260d55); }
.market-stall {
  position: absolute; width: 51%; max-width: 490px; aspect-ratio: 1.28; left: 9%; top: 51%; translate: 0 -49%;
  filter: drop-shadow(0 9px 5px #27150966); container-type: inline-size;
}
.post { position: absolute; inset: 12% 10% 0; border-inline: 3cqw solid #70412d; }
.awning { position: absolute; inset: 0 0 69%; background: repeating-linear-gradient(90deg,var(--light) 0 10%,#fff2bf 10% 20%);
  clip-path: polygon(10% 0,90% 0,100% 82%,100% 100%,0 100%,0 82%); border-bottom: 3cqw solid var(--shade); border-radius: 0 0 4cqw 4cqw; z-index: 1; }
.flag { position: absolute; top: 25%; right: 15%; background: var(--shade); color: #ffefbb; padding: 5% 1% 8%; width: 20%;
  clip-path: polygon(0 0,100% 0,100% 100%,50% 86%,0 100%); text-align: center; font-size: 4cqw; font-weight: 750; }
.flag img, .flag .farm-art { margin: 0 auto; width: 74%; aspect-ratio: 1; display: block; object-fit: cover; border-radius: 50%; }
.shelf { position: absolute; inset: 64% 8% 3%; border-block: 3cqw solid #723d21; border-radius: 3cqw;
  background: repeating-linear-gradient(90deg,#bc743a 0 9%,#a45925 9% 10%); }
.flowers-line { position: absolute; top: 21%; inset-inline: 3%; display: flex; z-index: 2; }
.flowers-line .farm-art { width: 14.28%; }
.lunch { position: absolute; width: 35%; height: 14%; z-index: 1; background: #ac402e; border: 1.4cqw solid #6c4124; border-radius: 5cqw; top: 50%; left: 18%; }
.lunch .farm-art { width: 33%; position: absolute; z-index: 1; top: 50%; left: 50%; translate: -50% -50%; }
.lunch::after { content: ""; position: absolute; inset: 28% 0; background: #ffd696; }
.market-stall .goods { position: absolute; width: 31%; top: 30%; left: 27%; }
.goods.companion-crop { width: 21%; left: 15%; top: 43%; transform: rotate(-17deg); }
.market-stall b { position: absolute; left: 16%; top: 70%; width: 68%; text-align: center; background: #fff0ba; color: #5a321b; font-size: 7cqw; font-family: var(--town-title); border-radius: 2cqw; }
.person, .animal { position: absolute; bottom: 19%; right: 14%; width: 23%; max-height: 64%; object-fit: contain; filter: drop-shadow(0 7px 7px #41210c88); }
.animal { right: 8%; width: 38%; }
.greeting { position: absolute; left: 6%; right: 6%; bottom: 5%; padding: 13px 22px; border-radius: 12px;
  background: #fff9e9f5; border: 2px solid #e8c281; box-shadow: 0 4px 0 #77392380; font-size: clamp(14px,2cqw,18px); }
.greeting b { margin-right: 12px; color: #963c18; }
@media (max-width: 940px) {
  .flowers { min-height: 0; aspect-ratio: 1.45; }
  .greeting { bottom: 4%; left: 4%; right: 4%; font-size: 13px; line-height: 1.5; padding: 6px 10px; }
  .market-stall { width: 46%; top: 48%; }
  .person { bottom: 21%; width: 19%; }
}
@media (max-width: 520px) {
  .flowers { aspect-ratio: 1.08; }
  .person, .animal { bottom: 25%; }
  .market-stall { width: 53%; left: 6%; }
  .flowers .town-badge { padding: 5px 9px; font-size: 14px; }
}
</style>
