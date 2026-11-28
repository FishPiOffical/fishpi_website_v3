<script setup lang="ts">
import type { CultivationPathReport } from '@/api/v3-cultivation'
import { pathName } from './pathDetails'
defineProps<{ report: CultivationPathReport }>()
</script>
<template>
  <small class="path-report">{{ pathName(report.discipline, report.oath) }} · 触发 {{ report.triggers }} 次，实际多打 {{ report.damage }} 点、少挨 {{ report.blocked }} 点。<template v-if="report.lastDamageHit">最近一次加伤在第 {{ report.lastDamageHit }} 击。</template><template v-if="report.lastBlockCounter">最近一次格挡在第 {{ report.lastBlockCounter }} 次反击。</template></small>
</template>
<style scoped>.path-report { display: block; color: var(--cult-ink); }</style>
