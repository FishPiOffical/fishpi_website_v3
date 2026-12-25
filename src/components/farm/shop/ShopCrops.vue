<script setup lang="ts">
import { starterIds } from '@/api/v3-farm-mix'
import type { PuzzleSeed } from '@/api/v3-farm-puzzles'
import type { ShopWeights } from '@/api/v3-farm-shop'
import FarmArt from '../FarmArt.vue'
import PetIcon from '@/components/pets/PetIcon.vue'

defineProps<{
  names: Record<string, string>
  weights: ShopWeights
  disabled: boolean
  picked?: PuzzleSeed[]
  hint?: PuzzleSeed
}>()
defineEmits<{ choose: [crop: PuzzleSeed] }>()
</script>

<template>
  <div class="shop-crops" role="group" :aria-label="picked ? '挑两样招牌' : '给试排盘添一格'">
    <button v-for="crop in starterIds" :key="crop" type="button" :aria-pressed="picked?.includes(crop)"
      :aria-disabled="disabled" :class="{ suggested: hint === crop }" :data-crop="crop"
      :aria-label="(picked ? '招牌' : '添一格') + names[crop] + '，' + weights[crop] + ' 两'"
      @click="!disabled && $emit('choose', crop)">
      <FarmArt :name="crop" />
      <span>{{ names[crop] }}</span>
      <small>{{ weights[crop] }} 两</small>
      <PetIcon v-if="picked?.includes(crop)" name="check" />
    </button>
  </div>
</template>
