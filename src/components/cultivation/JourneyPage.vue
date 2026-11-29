<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationJourneyPage } from '@/api/v3-cultivation'
import { petPortrait } from '@/components/pets/animations'
import { mountAssets } from '@/utils/mounts'
import { formatDateTime, timeISO } from '@/utils/time'
import { journeyPageArt, journeyPageDisplay } from './journeyPageDisplay'

const props = defineProps<{ page: CultivationJourneyPage; catalog: CultivationCatalog }>()
const mapName = computed(() => props.catalog.world.regions.find(r => r.id === props.page.region)?.name)
const routeName = computed(() => props.catalog.journey.routes.find(r => r.id === props.page.route)?.name ?? props.page.route)
const portrait = computed(() => petPortrait(props.page.pet))
const mountArt = computed(() => Object.hasOwn(mountAssets, props.page.mount) ? mountAssets[props.page.mount] : undefined)
const title = computed(() => [mapName.value ?? '地图 ' + props.page.region, routeName.value].join(' · '))
const art = computed(() => mapName.value && journeyPageArt(props.page.region, props.page.route))
const display = computed(() => journeyPageDisplay(props.page))
</script>

<template>
  <slot v-if="$slots.default" :title="title" :art="art" :detail="display.detail" />
  <figure v-else class="journey-page">
    <img v-if="art" class="page-art" :src="art" width="640" height="320" alt="" loading="lazy">
    <figcaption><strong>{{ title }}</strong>
      <small v-if="page.completedAt !== undefined">成行于 <time :datetime="timeISO(page.completedAt)">{{ formatDateTime(page.completedAt) }}</time></small>
    </figcaption>
    <p>{{ page.story }}</p>
    <dl v-if="page.travelers || page.pet || page.vehicle || page.mount">
      <template v-if="page.travelers">
        <dt>发起人</dt><dd>{{ page.travelers.hostName }}</dd>
        <dt>应邀搭子</dt><dd>{{ page.travelers.guestName }}</dd>
      </template>
      <template v-if="page.vehicle"><dt>驿车</dt><dd>{{ page.vehicle.name }}</dd></template>
      <template v-if="page.mount"><dt>坐骑外观</dt><dd>
        <img v-if="mountArt" :src="mountArt" width="36" height="36" alt="">
        {{ display.mountName }}
      </dd></template>
      <template v-if="page.pet"><dt>{{ display.petRole }}</dt><dd>
        <img v-if="portrait" :src="portrait" width="36" height="36" alt="">
        {{ display.petName }}
      </dd></template>
    </dl>
  </figure>
</template>

<style scoped>
.journey-page { margin: 0; min-width: 0; width: 100%; }
.journey-page dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: center; gap: .35rem .75rem; margin: .5rem 0; }
.journey-page dt { color: var(--fp-muted); }
.journey-page dd { margin: 0; }
.journey-page img { object-fit: contain; vertical-align: middle; margin-inline-end: .25rem; }
.journey-page img.page-art {
  width: 100%;
  height: auto;
  aspect-ratio: 2;
  object-fit: cover;
  border-radius: .5rem;
  border: 2px solid color-mix(in srgb, var(--cult-gilt) 52%, var(--cult-line));
  box-shadow: 0 4px 12px rgba(24, 48, 41, .14);
  margin: 0 0 .7rem;
}
</style>
