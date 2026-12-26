<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { gameScene } from '@/utils/parkGameArt'
import { townImage } from '@/utils/townImageUrls'

defineProps<{ scene: 'parking' | 'partners' | 'garden' }>()
const pictures = {
  parking: cultivationImage('page-0-cart.webp'),
  partners: gameScene('stall'),
  garden: townImage('town/wallet.webp'),
}
</script>

<template>
  <div class="panorama" :class="scene" aria-hidden="true">
    <img :src="pictures[scene]" alt="" />
  </div>
</template>

<style scoped>
/* 退到纸面右端，避免桌面上的长金额、手机底部的驿站链接印在图上。 */
.panorama {
  position: absolute;
  inset: 0 0 0 auto;
  width: min(65%, 740px);
  z-index: -1;
  pointer-events: none;
  mask-image: linear-gradient(to right, transparent, #000 42%);
}
.panorama img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 54%; }
.panorama.partners img { object-position: center 43%; }
/* 钱包画里的猫和铜钱在右侧。宽屏保留耳朵和柜台，窄屏优先裁掉左边的远山。 */
.panorama.garden { max-width: 480px; }
.panorama.garden img { object-position: 94% 54%; }
@media (max-width: 980px) {
  .panorama { width: 57%; }
  .panorama.garden { width: 46%; }
}
@media (max-width: 700px) {
  .panorama { width: 57%; mask-image: linear-gradient(to right, transparent, #000 40%); }
  .panorama img { object-position: 46% center; }
  .panorama.garden { width: 51%; mask-image: linear-gradient(to right, transparent, #000 29%); }
  .panorama.partners img { object-position: 57% center; }
  .panorama:not(.garden) {
    bottom: 38px;
    mask-image: linear-gradient(to right, transparent, #000 42%), linear-gradient(to top, transparent, #000 22%);
    mask-composite: intersect;
  }
}
</style>
