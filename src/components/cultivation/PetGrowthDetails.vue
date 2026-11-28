<script setup lang="ts">
import type { CultivationPetGrowth } from '@/api/v3-cultivation'
import { petSkillNames } from '@/components/pets/petActivityStatus'

defineProps<{ growth: CultivationPetGrowth; species: string }>()
const skills = new Map(Object.entries(petSkillNames))
</script>

<template>
  <div class="pet-growth">
    <p><strong>家园等级 {{ growth.level }}</strong> · {{ skills.get(growth.combatSkill) ?? growth.combatSkill }} {{ growth.combatExperience }} 经验 ·
      {{ skills.get(growth.fieldSkill) ?? growth.fieldSkill }} {{ growth.fieldExperience }} 经验</p>
    <p>战斗特长加 {{ growth.combatBonus }} 个百分点<template v-if="species === 'paixiaoyu'">，奇遇蓄势后的第一道浪另加 {{ growth.fieldBonus }} 个百分点</template>。</p>
    <p>{{ growth.nextTraining }}</p>
  </div>
</template>
<style scoped>
.pet-growth p { margin-block: .35rem; }
</style>
