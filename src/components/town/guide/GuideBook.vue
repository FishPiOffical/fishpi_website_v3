<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TownStop, ValleyRoute } from '@/api/v3-town'
import type { Guide, GuideStops } from '@/api/v3-town-guide'
import PetIcon from '@/components/pets/PetIcon.vue'
import { routes } from '../town'
import { places } from '../walk/guide'
import GuideMap from './GuideMap.vue'
import GuidePicture from './GuidePicture.vue'
import { details, names, walks, walkType } from './itinerary'

const props = defineProps<{ guide: Guide; night: boolean }>()
defineEmits<{ back: []; prepare: [stops: GuideStops, page?: ValleyRoute] }>()
const offset = ref(0)
const index = computed(() => Math.max(0, props.guide.pages.length - 1 - offset.value))
const page = computed(() => props.guide.pages[index.value])
const mark = computed(() => page.value && details[page.value.page][page.value.detail])
const order = (stops: readonly TownStop[]) => stops.map(s => names[s]).join(' → ')
const all = computed(() => [...props.guide.done].reverse().map(stops => ({
  stops, page: props.guide.pages.find(p => p.stops.join('/') === stops.join('/'))?.page,
})))
</script>

<template>
  <div class="guide-main">
    <div class="guide-scene">
      <GuideMap view-only :night="night" :stops="page?.stops ?? guide.active?.stops ?? []" />
      <div class="guide-location">
        <strong><PetIcon name="course" />导游手记</strong>
        <span>已走通 {{ guide.done.length }} / 120 条路线</span>
      </div>
    </div>
    <aside class="guide-sheet">
      <template v-if="page && mark">
        <div aria-live="polite">
          <p class="guide-kicker">{{ page.day }} · {{ walks[walkType(page.stops)] }}</p>
          <h2>在{{ places[page.found].name }}找到{{ mark.name }}</h2>
          <p class="guide-copy">{{ order(page.stops) }}</p>
        </div>
        <figure class="guide-memory">
          <GuidePicture class="guide-focus" :page="page.page" :unavailable="'画页暂时打不开，找到的是' + mark.name + '。'">
            <i aria-hidden="true" :style="{ left: mark.x + '%', top: mark.y + '%' }"></i>
          </GuidePicture>
          <figcaption>{{ routes[page.page].name }} · {{ page.borrowed ? '街坊样本' : '我的画页' }}</figcaption>
        </figure>
        <p class="guide-copy">{{ places[page.found].line }}</p>
        <div v-if="guide.pages.length > 1" class="guide-recent" role="group" aria-label="最近六条不同路线的手记">
          <button type="button" class="guide-link" :disabled="index === 0" @click="offset++">
            <PetIcon name="chevron" />上一篇
          </button>
          <span role="status">第 {{ index + 1 }} / {{ guide.pages.length }} 篇</span>
          <button type="button" class="guide-link" :disabled="offset === 0" @click="offset--">
            下一篇<PetIcon name="chevron" />
          </button>
        </div>
        <button v-if="!guide.active" type="button" class="town-cta" @click="$emit('prepare', page.stops, page.page)">
          再排这条路<PetIcon name="chevron" />
        </button>
      </template>
      <div v-else>
        <p class="guide-kicker">第一篇手记</p>
        <h2>等一阵夏日的风</h2>
        <p class="guide-copy">走过三站，收好三张画签，找到街坊说的那处风景，就能把这趟路记下来。</p>
      </div>
      <button type="button" :class="guide.active || !page ? 'town-cta' : 'town-secondary'" @click="$emit('back')">
        {{ guide.active ? '接着带路' : '去选路线' }}
      </button>
      <p class="guide-note">手记仅自己可见。最近六条路线留画，走过的路线都会记下。</p>
    </aside>
    <details v-if="all.length" class="guide-archive">
      <summary>走过的路线 · {{ all.length }} / 120</summary>
      <div>
        <button v-for="route in all" :key="route.stops.join('/')" type="button" :disabled="!!guide.active"
          @click="$emit('prepare', route.stops, route.page)">
          {{ order(route.stops) }}<PetIcon v-if="!guide.active" name="chevron" />
        </button>
      </div>
    </details>
  </div>
</template>
