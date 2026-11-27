<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationPaperDoll } from '@/api/v3-cultivation'
import { dyeColor } from './itemArt'
import CultivationAvatar from './CultivationAvatar.vue'
import { paperDollDescription } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; outfit: string; dye: string; large?: boolean; paperDoll?: CultivationPaperDoll | null }>()
const name = (id: string) => props.catalog.gear.items.find(item => item.id === id)?.name
const portrait = computed(() => props.outfit === '' ? 'robe' : props.outfit === 'fisher' ? 'fisher' : null)
const shade = computed(() => dyeColor(props.catalog, props.dye))
const base = computed(() => '/images/cultivation/outfit-' + portrait.value)
</script>
<template>
  <span class="cult-look dress" :class="{ 'dress--large': large }">
    <CultivationAvatar v-if="paperDoll" :look="paperDoll" :dye="shade" :size="large ? 'large' : 'small'" />
    <span v-else-if="portrait" class="dress-art" aria-hidden="true">
      <img :src="base + '.webp'" alt="" width="168" height="224" loading="lazy" decoding="async">
      <span v-if="shade" class="dress-dye" :style="{ '--dye': shade, '--cloth': 'url(' + base + '-mask.webp)' }"></span>
    </span>
    <span class="dress-name"><span>{{ paperDoll ? paperDollDescription(paperDoll) : name(outfit) || outfit || '素色道袍' }}</span><template v-if="!paperDoll || paperDoll.robe"> · <span class="dye-name"><i v-if="shade" aria-hidden="true" :style="{ backgroundColor: shade }"></i>{{ name(dye) || dye || '原色' }}</span></template></span>
  </span>
</template>
<style scoped>
.dress { vertical-align: middle; max-inline-size: 100%; }
.dress-art { isolation: isolate; position: relative; display: inline-block; inline-size: 4rem; aspect-ratio: 3 / 4; flex: none; }
.dress-art img, .dress-dye { display: block; inline-size: 100%; block-size: 100%; object-fit: cover; }
.dress-dye { display: none; }
.dress--large { flex-direction: column; align-items: center; inline-size: 100%; text-align: center; }
.dress--large .dress-art { inline-size: min(100%, clamp(8rem, 24vw, 12rem)); }
.dress-name { font-weight: 600; }
.dye-name { display: inline-block; }
.dress-name i { display: inline-block; vertical-align: -.1em; margin-inline-end: .35em; }
@supports (mask-image: url("")) or (-webkit-mask-image: url("")) {
  .dress-dye {
    display: block;
    position: absolute;
    inset: 0;
    background: var(--dye);
    -webkit-mask: var(--cloth) center / cover no-repeat;
    mask: var(--cloth) center / cover no-repeat;
    mix-blend-mode: color;
  }
}
</style>
