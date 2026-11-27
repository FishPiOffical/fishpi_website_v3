<script setup lang="ts">
import { computed } from 'vue'
import { formatDateTime } from '@/utils/time'
import { petSpeciesChoices } from '@/components/pets/species'
import { petPortrait } from '@/components/pets/animations'
import type { CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ world: CultivationState['world'] }>()
defineEmits<{ visit: [] }>()
const pet = computed(() => props.world.companion)
const portrait = computed(() => pet.value && petPortrait(pet.value.species))
const speciesName = computed(() => petSpeciesChoices.find(s => s.id === pet.value?.species)?.name)
</script>
<template>
  <section v-if="world.groveJournal !== undefined" class="cult-panel">
    <h2>洞府灵宠</h2>
    <div v-if="pet" class="grove-pet">
      <img v-if="portrait" :src="portrait" alt="" width="80" height="80">
      <div><strong>{{ pet.name }}</strong><small v-if="speciesName">{{ speciesName }}</small>
        <p>能陪你出战，也能在青竹谷循着气味寻路。</p>
        <RouterLink to="/pets">去家园照料{{ pet.name }}</RouterLink>
      </div>
    </div>
    <p v-else>你可以独自去青竹谷寻踪，也可以先到<RouterLink to="/pets">宠物家园领养灵宠</RouterLink>。</p>
    <button type="button" @click="$emit('visit')">前往青竹谷</button>
    <details><summary>青竹谷奇遇手记（{{ world.groveJournal.length }} / 2）</summary>
      <p v-if="!world.groveJournal.length">第一次走完独行或携宠路线，就能留下这一页。</p>
      <ul v-else class="cult-list"><li v-for="page in world.groveJournal" :key="page.path">
        <div><strong>{{ page.title }}</strong><small>{{ page.companion ? '同行 · ' + page.companion.name : '独行' }} · {{ formatDateTime(page.at) }}</small>
          <p>{{ page.story }}</p></div>
      </li></ul>
    </details>
  </section>
</template>
<style scoped>
.grove-pet { display: flex; align-items: center; flex-wrap: wrap; gap: .75rem; margin-bottom: .75rem; }
.grove-pet img { object-fit: contain; }
</style>
