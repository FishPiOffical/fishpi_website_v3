<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import { petBattlePoster } from '@/components/pets/animations'
import { petSpeciesChoices } from '@/components/pets/species'
import PetIcon from '@/components/pets/PetIcon.vue'
import AbodeGallery from './AbodeGallery.vue'
import AbodeGardenPlot from './AbodeGardenPlot.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput]; station: [region: number, route: string]; atelier: [source?: string, work?: string]; companion: []; garden: [] }>()
const pet = computed(() => props.player.world.companion)
const species = computed(() => props.catalog.petSpecialties?.find(s => s.species === pet.value?.species))
const portrait = computed(() => pet.value && petBattlePoster(pet.value.species))
const petName = computed(() => pet.value?.name ?? (pet.value === null ? '尚未领养' : '暂缺灵宠资料'))
const speciesName = computed(() => species.value?.speciesName ?? petSpeciesChoices.find(s => s.id === pet.value?.species)?.name ?? pet.value?.species)
const petDetail = computed(() => {
  if (!pet.value) return pet.value === null ? '可去宠物家园领养，也可以独行寻找奇遇。' : '当前修仙存档未提供灵宠资料，可到宠物家园查看。'
  return [speciesName.value, pet.value.growth && '家园等级 ' + pet.value.growth.level,
    species.value && (species.value.name + ' · ' + species.value.encounter),
    '在奇遇手记中可查看已走过的路线。'].filter(Boolean).join('\n')
})
</script>

<template>
  <div class="abode-affairs">
    <div class="abode-rooms">
      <AbodeGallery :catalog="catalog" :player="player" :locked="locked" @command="emit('command', $event)" @atelier="(source, work) => emit('atelier', source, work)" @station="(r, path) => emit('station', r, path)" />
      <div class="abode-side">
        <section class="abode-detail-card" aria-label="洞府灵宠">
          <div class="abode-specimen" tabindex="0" role="img" :aria-label="petName" :data-item-name="petName" :aria-description="petDetail">
            <img v-if="portrait" :src="portrait" alt="" width="100" height="100"><PetIcon v-else name="care" />
          </div>
          <div class="abode-specimen-copy">
            <h3>洞府灵宠</h3><strong>{{ petName }}</strong><small v-if="speciesName">{{ speciesName }}</small>
            <div class="abode-card-actions">
              <button v-if="player.world.groveJournal !== undefined" id="abode-open-pet" type="button" @click="emit('companion')">奇遇手记</button>
              <RouterLink to="/pets">{{ pet === null ? '去领养' : '宠物家园' }}</RouterLink>
            </div>
          </div>
        </section>
        <AbodeGardenPlot overview :catalog="catalog" :player="player" :locked="locked"
          @harvest="emit('command', { action: 'garden-harvest' })" @manage="emit('garden')" />
      </div>
    </div>
  </div>
</template>
