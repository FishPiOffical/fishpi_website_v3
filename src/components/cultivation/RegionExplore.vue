<script setup lang="ts">
import { ref, useId } from 'vue'
import type { CultivationCatalog, CultivationState, CultivationInput } from '@/api/v3-cultivation'

const props = defineProps<{
  area: CultivationCatalog['world']['regions'][number]
  pages: NonNullable<CultivationState['world']['groveJournal']>
  regional: boolean
  pet: NonNullable<CultivationState['world']['companion']> | null
  locked: boolean
  initialPath?: 'footprints' | 'scent'
}>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const legendId = useId()
const path = ref<'' | 'footprints' | 'scent'>(props.initialPath ?? '')
function status(route: 'footprints' | 'scent') {
  return props.pages.some(page => page.path === route) ? '已收录' : '未收录'
}
function explore() {
  if (props.locked) return
  const region = props.regional ? props.area.id : undefined
  if (path.value === 'footprints') emit('command', { action: 'explore', path: 'footprints', region })
  if (path.value === 'scent' && props.pet) emit('command', { action: 'explore', path: 'scent', region, petId: props.pet.id })
}
</script>
<template>
  <form :aria-labelledby="legendId" @submit.prevent="explore">
    <fieldset class="cult-choices"><legend :id="legendId">{{ area.name }}奇遇</legend>
      <label><input v-model="path" type="radio" name="encounter-path" value="footprints">
        独行 · {{ area.encounter?.footprints ?? '沿脚印寻踪' }} · {{ status('footprints') }}</label>
      <label><input v-model="path" type="radio" name="encounter-path" value="scent" :disabled="!pet">
        {{ pet ? '携' + pet.name : '需灵宠' }} · {{ area.encounter?.scent ?? '循气味寻踪' }} · {{ status('scent') }}</label>
    </fieldset>
    <small>出发用一次地图探索。第一次走完本图的这条路线会记入洞府手记。</small>
    <button type="submit" class="cult-primary" :disabled="locked || !path || (path === 'scent' && !pet)">出发寻踪</button>
  </form>
</template>
