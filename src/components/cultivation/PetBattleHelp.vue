<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationPetReport } from '@/api/v3-cultivation'

const props = defineProps<{ report: CultivationPetReport; realm?: CultivationCatalog['realms'][number]; omitName?: boolean }>()
const effects = computed(() => {
  const r = props.report
  const lines = []
  if (r.opening > 0) lines.push(`先手多打 ${r.opening} 点`)
  if (r.pursuit > 0) lines.push(`追击多打 ${r.pursuit} 点`)
  if (r.armorBreak > 0) lines.push(`敲甲多打 ${r.armorBreak} 点`)
  if (r.wave > 0) lines.push(`逐浪多打 ${r.wave} 点`)
  if (r.blocked > 0) lines.push(`荷叶挡下 ${r.blocked} 点反击伤害`)
  if (r.convertedBeast || r.convertedHerb) {
    lines.push(`用 ${r.convertedBeast} 份${props.realm?.beastName ?? '兽材'}换得 ${r.convertedHerb} 份${props.realm?.herbName ?? '灵植'}`)
  }
  if (r.usedTide) lines.push('用掉奇遇积攒的一层水势')
  return lines.length ? lines.join('，') : '本场特长收益为 0'
})
const growth = computed(() => {
  const r = props.report
  if (r.growthDamage === undefined || r.growthBlocked === undefined) return ''
  return r.species === 'hexiaotun' ? `其中家园养成多挡 ${r.growthBlocked} 点` : `其中家园养成多打 ${r.growthDamage} 点`
})
</script>
<template>
  <small><template v-if="!omitName">{{ report.name }} · </template>{{ effects }}<template v-if="growth">，{{ growth }}</template></small>
</template>
