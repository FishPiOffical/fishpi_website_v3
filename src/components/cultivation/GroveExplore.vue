<script setup lang="ts">
import { ref } from 'vue'
import type { CultivationState, CultivationInput } from '@/api/v3-cultivation'

const props = defineProps<{ pet: NonNullable<CultivationState['world']['companion']> | null; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const path = ref<'' | 'footprints' | 'scent'>('')
function explore() {
  if (props.locked) return
  if (path.value === 'footprints') emit('command', { action: 'explore', path: 'footprints' })
  if (path.value === 'scent' && props.pet) emit('command', { action: 'explore', path: 'scent', petId: props.pet.id })
}
</script>
<template>
  <form @submit.prevent="explore">
    <fieldset class="cult-choices"><legend>青竹谷奇遇</legend>
      <label><input v-model="path" type="radio" name="grove-path" value="footprints">独行 · 沿脚印寻踪</label>
      <label><input v-model="path" type="radio" name="grove-path" value="scent" :disabled="!pet">
        {{ pet ? '携' + pet.name + '循气味寻踪' : '循气味寻踪（需灵宠）' }}</label>
    </fieldset>
    <small>出发用一次地图探索。初次走完的路线会记入洞府手记。</small>
    <button type="submit" class="cult-primary" :disabled="locked || !path || (path === 'scent' && !pet)">出发寻踪</button>
  </form>
</template>
