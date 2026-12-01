<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationJourneyPage } from '@/api/v3-cultivation'
import { formatDate } from '@/utils/time'
import { journeyPageArt, journeyPageDisplay } from './journeyPageDisplay'

const props = defineProps<{
  catalog: CultivationCatalog; page: CultivationJourneyPage
  frame: 'plain' | 'bamboo'; inscription: 'story' | 'place'; signature: boolean
}>()
const routeName = computed(() => props.catalog.journey.routes.find(r => r.id === props.page.route)?.name ?? props.page.route)
const title = computed(() => [props.catalog.world.regions.find(r => r.id === props.page.region)?.name, routeName.value].filter(Boolean).join(' · '))
const travelers = computed(() => props.page.travelers
  ? [props.page.travelers.hostName, props.page.travelers.guestName].filter(Boolean).join('、')
  : props.page.authorName)
const companion = computed(() => {
  const p = props.page, display = journeyPageDisplay(p)
  return [p.pet && display.petName, p.vehicle?.name, p.mount && display.mountName].filter(Boolean).join(' · ')
})
</script>

<template>
  <div class="mounted-print" :data-frame="frame">
    <figure class="print-mat" :aria-label="title">
      <img :src="journeyPageArt(page.region, page.route)" width="840" height="456" :alt="title + '旅行画'">
      <figcaption class="print-legend">
        <strong>{{ title }}</strong>
        <p v-if="inscription === 'story' && page.story">{{ page.story }}</p>
        <small v-if="companion">{{ companion }}</small>
        <div v-if="signature || page.travelers" class="print-sign">
          <span>{{ travelers || '旅人' }}{{ signature ? '留记' : '同行' }}<span v-if="page.completedAt"> · {{ formatDate(page.completedAt) }}</span></span>
          <b v-if="signature" aria-hidden="true">山海</b>
        </div>
      </figcaption>
    </figure>
  </div>
</template>

<style scoped>
.mounted-print {
  margin: 0; min-width: 0; align-self: start; padding: .4rem;
  background: linear-gradient(125deg,#876b49,#b29c71 40%,#715a3e);
  box-shadow: inset 0 0 0 1px #6b5439,0 .2rem .65rem #283c3024;
}
.mounted-print[data-frame=bamboo] {
  padding: .54rem; background-color: #566747;
  background-image: repeating-linear-gradient(90deg,transparent 0 3.1rem,#314d2a 3.13rem,#aeb17e 3.22rem,transparent 3.32rem),
    repeating-linear-gradient(0deg,#566e48 0,#91a574 2px,#788960 4px,#566e48 6px);
  box-shadow: inset 0 0 0 1px #556447,0 .2rem .65rem #283c3024;
}
.print-mat { margin: 0; padding: .55rem; background: #f7f2df; box-shadow: inset 0 0 0 1px #c1ac7b; }
.print-mat > img { display: block; inline-size: 100%; height: auto; aspect-ratio: 1.9; object-fit: cover; }
.print-legend { padding: .55rem .3rem .1rem; color: #243f35; font-family: var(--cult-display); overflow-wrap: anywhere; }
.print-legend > strong { font-size: 1.1rem; font-weight: 650; }
.print-legend p { margin: .18rem 0; font-size: .87rem; line-height: 1.55; }
.print-legend small, .print-sign { color: #505e4e; font-size: .78rem; }
.print-sign { display: flex; align-items: center; justify-content: end; gap: .4rem; margin-block-start: .25rem; }
.print-sign b { color: #8d402c; border: 1px solid currentColor; padding: 0 .15rem; font: 650 .72rem/1.4 var(--cult-display); }
</style>
