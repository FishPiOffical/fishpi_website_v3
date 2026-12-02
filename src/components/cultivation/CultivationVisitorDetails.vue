<script setup lang="ts">
import { ref } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import CultivationLook from './CultivationLook.vue'

defineProps<{ catalog: CultivationCatalog; visitor: CultivationState['world']['nearby'][number] }>()
const open = ref(false)
</script>

<template>
  <details @toggle="open = ($event.currentTarget as HTMLDetailsElement).open">
    <summary>{{ visitor.name }}（{{ visitor.x + 1 }}，{{ visitor.y + 1 }}）</summary>
    <CultivationLook v-if="open" :catalog="catalog" :outfit="visitor.outfit" :dye="visitor.dye"
      :paper-doll="visitor.paperDoll" :variant="visitor.portraitVariant" :relic="visitor.relic" />
  </details>
</template>
