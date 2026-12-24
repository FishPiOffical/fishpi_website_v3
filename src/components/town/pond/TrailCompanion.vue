<script setup lang="ts">
import { computed } from 'vue'
import type { TrailPet } from '@/api/v3-town-trail'
import PetAnimation from '@/components/pets/PetAnimation.vue'
import { petAnimationClip, type PetAnimationAction } from '@/components/pets/animations'

const props = defineProps<{ pet: TrailPet; action: PetAnimationAction; active?: boolean; step?: number }>()
// 同一动作的本地静帧也走物种白名单。新物种可以参与，未准备好素材时只显示名字。
const image = computed(() => petAnimationClip(props.pet.species, props.action)
  ? '/images/pets/animations/' + props.pet.species + '-v1/' + props.action + '.webp' : '')
</script>

<template>
  <PetAnimation v-if="image && !pet.busy" :key="pet.id" :alt="pet.name" :species="pet.species"
    :action="action" :active="active" :loop="false" :image="image" :playback-key="step" />
</template>
