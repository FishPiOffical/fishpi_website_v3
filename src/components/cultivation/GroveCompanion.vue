<script setup lang="ts">
import { computed } from 'vue'
import { formatDateTime } from '@/utils/time'
import { petSpeciesChoices } from '@/components/pets/species'
import { petPortrait } from '@/components/pets/animations'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ world: CultivationState['world']; regions: CultivationCatalog['world']['regions'] }>()
defineEmits<{ visit: [region: number] }>()
const pet = computed(() => props.world.companion)
const portrait = computed(() => pet.value && petPortrait(pet.value.species))
const speciesName = computed(() => petSpeciesChoices.find(s => s.id === pet.value?.species)?.name)
const allRegions = computed(() => props.world.encounterJournal !== undefined)
const pages = computed(() => props.world.encounterJournal ?? (props.world.groveJournal ?? []).map(page => ({ ...page, region: 0 })))
const groups = computed(() => props.regions.map(area => ({
  area, pages: pages.value.filter(page => page.region === area.id),
})).filter(group => group.pages.length))
const destination = computed(() => props.regions.find(r => r.id === (allRegions.value ? props.world.region : 0)))
</script>
<template>
  <section v-if="world.groveJournal !== undefined" class="cult-panel">
    <h2>洞府灵宠</h2>
    <div v-if="pet" class="grove-pet">
      <img v-if="portrait" :src="portrait" alt="" width="80" height="80">
      <div><strong>{{ pet.name }}</strong><small v-if="speciesName">{{ speciesName }}</small>
        <p>能陪你出战，也能帮你在历练途中找线索。</p>
        <RouterLink to="/pets">去家园照料{{ pet.name }}</RouterLink>
      </div>
    </div>
    <p v-else>你可以独自出门寻踪，也可以先到<RouterLink to="/pets">宠物家园领养灵宠</RouterLink>。</p>
    <button v-if="destination" type="button" @click="$emit('visit', destination.id)">前往{{ destination.name }}</button>
    <details><summary>{{ allRegions ? '九境奇遇手记' : '青竹谷奇遇手记' }}（{{ pages.length }} / {{ allRegions ? 18 : 2 }}）</summary>
      <p v-if="!pages.length">第一次走完一张地图的独行或携宠路线，就能留下这一页。</p>
      <details v-for="group in groups" :key="group.area.id" class="journal-region">
        <summary>{{ group.area.name }}（{{ group.pages.length }} / 2）</summary>
        <ul class="cult-list"><li v-for="page in group.pages" :key="page.path">
          <div><strong>{{ page.title }}</strong><small>{{ page.companion ? '同行 · ' + page.companion.name : '独行' }} · {{ formatDateTime(page.at) }}</small>
            <p>{{ page.story }}</p></div>
        </li></ul>
      </details>
    </details>
  </section>
</template>
<style scoped>
.grove-pet { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; margin-bottom: .75rem; }
.grove-pet img { object-fit: contain; }
.journal-region { margin: .5rem 0 .5rem .75rem; }
</style>
