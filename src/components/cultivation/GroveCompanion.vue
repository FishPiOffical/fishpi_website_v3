<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDateTime } from '@/utils/time'
import { encounterPageArt, encounterPagesForRegion, type EncounterPath } from '@/components/cultivation/encounterPages'
import { petSpeciesChoices } from '@/components/pets/species'
import { petPortrait } from '@/components/pets/animations'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ world: CultivationState['world']; catalog: CultivationCatalog; realm: number }>()
const emit = defineEmits<{
  visit: [region: number, path?: EncounterPath]
  'read-encounter': [region: number, path: EncounterPath, trigger: HTMLElement]
}>()
const pet = computed(() => props.world.companion)
const portrait = computed(() => pet.value && petPortrait(pet.value.species))
const speciesName = computed(() => petSpeciesChoices.find(s => s.id === pet.value?.species)?.name)
const allRegions = computed(() => props.world.encounterJournal !== undefined)
const pageCount = computed(() => (props.world.encounterJournal ?? props.world.groveJournal)?.length ?? 0)
const paths = ['footprints', 'scent'] as const
const oldGroveRoutes = { footprints: '沿脚印寻踪', scent: '循气味寻踪' }
const missingOnly = ref(false)
const groups = computed(() => {
  return props.catalog.world.regions.flatMap(area => {
    if (!allRegions.value && area.id !== 0) return []
    const titles = area.encounter ?? (area.id === 0 ? oldGroveRoutes : undefined)
    const recorded = encounterPagesForRegion(props.world, area.id) ?? []
    const routes = paths.flatMap(path => {
      const page = recorded.find(entry => entry.path === path)
      const title = page?.title ?? titles?.[path]
      if (!title || (missingOnly.value && page)) return []
      return [{ path, title, page, thumbnail: page && encounterPageArt(area.id, path, true) }]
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
    <details id="cultivation-pet-journal"><summary>{{ allRegions ? '九境奇遇手记' : '青竹谷奇遇手记' }}（{{ pageCount }} / {{ allRegions ? 18 : 2 }}）</summary>
      <label class="cult-check"><input v-model="missingOnly" type="checkbox">只看未收录</label>
      <p v-if="missingOnly && !groups.length">当前路线目录里没有未收录的手记。</p>
      <details v-for="group in groups" :key="group.area.id" class="journal-region">
        <summary>{{ group.area.name }}（{{ group.count }} / 2）<span v-if="group.area.id > realm"> · {{ group.realmName ? group.realmName + '解锁' : '境界未解锁' }}</span></summary>
        <ul class="cult-list"><li v-for="route in group.routes" :key="route.path">
          <button v-if="route.page && route.thumbnail" type="button" class="journal-page" :aria-label="'翻开画页 · ' + route.title"
            @click="emit('read-encounter', group.area.id, route.path, $event.currentTarget as HTMLElement)">
            <img class="journal-thumb" :src="route.thumbnail" width="84" height="56" loading="lazy" alt="">
            <span><strong>{{ route.title }}</strong>
              <small>{{ route.page.companion ? '同行 · ' + route.page.companion.name : route.path === 'footprints' ? '独行' : '同行灵宠未记录' }} · {{ route.page.at ? formatDateTime(route.page.at) : '时间未记录' }}</small>
            </span>
            <span class="journal-page-action">翻开画页</span>
          </button>
          <template v-else>
            <div class="journal-route"><strong>{{ route.title }}</strong>
              <p v-if="route.page">{{ route.page.story }}</p>
              <small v-else>{{ route.path === 'footprints' ? '独行' : '携宠' }} · 未收录<span v-if="route.path === 'scent' && !pet"> · 需领养灵宠</span></small>
            </div>
            <button type="button" :aria-label="'查看' + (route.path === 'scent' ? '携宠' : '独行') + '路线 · ' + route.title"
              @click="emit('visit', group.area.id, route.path)">查看{{ route.path === 'scent' ? '携宠' : '独行' }}路线</button>
          </template>
        </li></ul>
      </details>
    </details>
  </section>
</template>
<style scoped>
.grove-pet { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; margin-bottom: .75rem; }
.grove-pet img { object-fit: contain; }
.journal-region { margin: .5rem 0 .5rem .75rem; }
.journal-region .journal-page { display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: .65rem;
  align-items: center; width: 100%; padding: .3rem .65rem .3rem .3rem; text-align: start; }
.journal-thumb { width: 5.25rem; height: auto; border-radius: .25rem; }
.journal-page-action { font-size: .85rem; color: var(--cult-jade); }
.journal-route { flex: 1; min-width: 9rem; }
</style>
