<script setup lang="ts">
import type { Guest } from '@/api/v3-town-harvest'
import type { Recipient } from '@/api/v3-town-post'
import HarvestGuest from '../harvest/HarvestGuest.vue'
import TrialArt from '@/components/farm/TrialArt.vue'
import { neighbors } from './letters'

defineProps<{ sender?: Guest; recipient?: Recipient; caption: string }>()
</script>

<template>
  <div class="post-scene" aria-hidden="true">
    <div :key="sender || recipient" class="post-actor">
      <HarvestGuest v-if="sender" :name="sender" />
      <TrialArt v-else-if="recipient" kind="visitor" :recipe="neighbors[recipient]" />
      <span class="post-sign">{{ caption }}</span>
    </div>
  </div>
</template>
