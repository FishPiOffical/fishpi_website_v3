<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDateTime } from '@/utils/time'
import { petSpeciesChoices } from '@/components/pets/species'
import { petPortrait } from '@/components/pets/animations'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ world: CultivationState['world']; catalog: CultivationCatalog; realm: number }>()
defineEmits<{ visit: [region: number] }>()
const pet = computed(() => props.world.companion)
const portrait = computed(() => pet.value && petPortrait(pet.value.species))
const speciesName = computed(() => petSpeciesChoices.find(s => s.id === pet.value?.species)?.name)
const allRegions = computed(() => props.world.encounterJournal !== undefined)
const pages = computed(() => props.world.encounterJournal ?? (props.world.groveJournal ?? []).map(page => ({ ...page, region: 0 })))
const paths = ['footprints', 'scent'] as const
const oldGroveRoutes = { footprints: '沿脚印寻踪', scent: '循气味寻踪' }
const missingOnly = ref(false)
const groups = computed(() => {
  return props.catalog.world.regions.flatMap(area => {
    if (!allRegions.value && area.id !== 0) return []
    const titles = area.encounter ?? (area.id === 0 ? oldGroveRoutes : undefined)
    const recorded = pages.value.filter(page => page.region === area.id)
    const routes = paths.flatMap(path => {
      const page = recorded.find(entry => entry.path === path)
      const title = page?.title ?? titles?.[path]
      if (!title || (missingOnly.value && page)) return []
      return [{ path, title, page }]
    })
    if (!routes.length) return []
    const realmName = props.catalog.realms.find(realm => realm.id === area.id)?.name
    return [{ area, routes, count: recorded.length, realmName }]
  })
})
const destination = computed(() => props.catalog.world.regions.find(r => r.id === (allRegions.value ? props.world.region : 0)))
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
    <details id="cultivation-pet-journal"><summary>{{ allRegions ? '九境奇遇手记' : '青竹谷奇遇手记' }}（{{ pages.length }} / {{ allRegions ? 18 : 2 }}）</summary>
      <label class="cult-check"><input v-model="missingOnly" type="checkbox">只看未收录</label>
      <p v-if="missingOnly && !groups.length">当前路线目录里没有未收录的手记。</p>
      <details v-for="group in groups" :key="group.area.id" class="journal-region">
        <summary>{{ group.area.name }}（{{ group.count }} / 2）<span v-if="group.area.id > realm"> · {{ group.realmName ? group.realmName + '解锁' : '境界未解锁' }}</span></summary>
        <ul class="cult-list"><li v-for="route in group.routes" :key="route.path">
          <div><strong>{{ route.title }}</strong>
            <template v-if="route.page">
              <small>已收录 · {{ route.page.companion ? '同行 · ' + route.page.companion.name : '独行' }} · {{ formatDateTime(route.page.at) }}</small>
              <p>{{ route.page.story }}</p>
            </template>
            <small v-else>{{ route.path === 'footprints' ? '独行' : '携宠' }} · 未收录<span v-if="route.path === 'scent' && !pet"> · 需领养灵宠</span></small>
          </div>
        </li></ul>
        <button type="button" @click="$emit('visit', group.area.id)">查看{{ group.area.name }}地图</button>
      </details>
    </details>
  </section>
</template>
<style scoped>
.grove-pet { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; margin-bottom: .75rem; }
.grove-pet img { object-fit: contain; }
.journal-region { margin: .5rem 0 .5rem .75rem; }
</style>
