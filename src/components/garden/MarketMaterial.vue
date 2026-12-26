<script setup lang="ts">
import { computed } from 'vue'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{ name: string }>()
const kind = computed(() => props.name.includes('芦苇') ? 'reed' : props.name.includes('种子') ? 'seed'
  : props.name.includes('贝') ? 'shell' : '')
</script>

<template>
  <span class="gp-material" aria-hidden="true">
    <span v-if="kind" class="material-art" :class="kind" />
    <PetIcon v-else name="material" />
  </span>
</template>

<style scoped>
.gp-material {
  display: grid; place-items: center; width: 46px; height: 46px; flex: none; border-radius: 10px;
  background: var(--cult-paper-deep, #f5f1dc); color: var(--cult-jade, #367c60);
}
.material-art { width: 40px; aspect-ratio: 1; background: var(--art-town-crafts) no-repeat 0 100% / 300% 200%; }
.seed { background-position-x: 50%; }
.shell { background-position-x: 100%; }
svg { width: 28px; }
</style>
