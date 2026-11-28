<script setup lang="ts">
import type { CultivationPetGrowth } from '@/api/v3-cultivation'
import { petSkillName } from '@/components/pets/petActivityStatus'

defineProps<{ growth: CultivationPetGrowth; species: string }>()
</script>

<template>
  <div class="pet-growth">
    <p><strong>家园等级 {{ growth.level }}</strong> · {{ petSkillName(growth.combatSkill) }} {{ growth.combatExperience }} 经验<template
      v-if="growth.combatHomeExperience !== undefined">（家园学得 {{ growth.combatHomeExperience }} 点）</template> ·
      {{ petSkillName(growth.fieldSkill) }} {{ growth.fieldExperience }} 经验<template
      v-if="growth.fieldHomeExperience !== undefined">（家园学得 {{ growth.fieldHomeExperience }} 点）</template></p>
    <p v-if="growth.combatHomeExperience !== undefined">同一技能在家园每学满 10 点，历练最多再巩固 2 点。</p>
    <p>战斗特长加 {{ growth.combatBonus }} 个百分点<template v-if="species === 'paixiaoyu'">，奇遇蓄势后的第一道浪另加 {{ growth.fieldBonus }} 个百分点</template>。</p>
    <p>{{ growth.nextTraining }}</p>
  </div>
</template>
<style scoped>
.pet-growth p { margin-block: .35rem; }
</style>
