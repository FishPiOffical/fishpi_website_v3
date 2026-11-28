<script setup lang="ts">
import type { CultivationHomeGrowth } from '@/api/v3-cultivation'
import { petSkillName } from '@/components/pets/petActivityStatus'

defineProps<{ receipt: CultivationHomeGrowth }>()
</script>

<template>
  <small>{{ receipt.petName }}<template v-if="receipt.archived">（已归入旧宠档案）</template> · 家园经验 +{{ receipt.experience }}<template
    v-if="receipt.skillId">，{{ petSkillName(receipt.skillId) }}经验 +{{ receipt.skillExperience }}</template>。
    <template v-if="receipt.neededHomeExperience && receipt.skillId && !receipt.archived">在家园再学 {{ receipt.neededHomeExperience }} 点{{ petSkillName(receipt.skillId) }}经验，就能继续在历练中巩固。</template>
  </small>
</template>
