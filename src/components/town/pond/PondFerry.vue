<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import SupperLetter from '@/components/farm/SupperLetter.vue'
import type { Pond } from '@/api/v3-town-pond'
import PetIcon from '@/components/pets/PetIcon.vue'
import { day, milestones, progress, type PondTab } from './pond'

const props = defineProps<{ state: Pond }>()
defineEmits<{ open: [page: PondTab, start?: boolean] }>()
const ferry = computed(() => props.state.ferry)
</script>

<template>
  <button v-if="state.trail?.pet?.seat" type="button" class="town-secondary" @click="$emit('open', 'trail')">
    <PetIcon name="pet" />船工给{{ state.trail.pet.name }}留了座 · 重走小路
  </button>
  <SupperLetter v-if="state.supper" :route="state.supper.route" :menu="state.supper">
    <RouterLink class="town-link" to="/farm?from=town&back=pond&tab=supper">回农场换菜单</RouterLink>
  </SupperLetter>
  <div class="town-col pond-heading">
    <span class="town-kicker">镇志　·　第一季</span>
    <h2>一起修渡口</h2>
    <p>每个人放下的灯，都让这条老水路热闹一点。</p>
  </div>
  <div class="town-col">
    <div class="town-row">
      <strong>累计 {{ ferry.total }} 次</strong><small>本周 {{ ferry.thisWeek }} 人参与</small>
    </div>
    <progress :max="ferry.goals[2]" :value="ferry.total" aria-label="共建进度"></progress>
    <b class="town-label">{{ progress(ferry) }}</b>
  </div>
  <ol>
    <li v-for="(step, index) in milestones" :key="step" :class="{ complete: index < ferry.stage }">
      <span><PetIcon v-if="index < ferry.stage" name="check" /><template v-else>{{ index + 1 }}</template></span>
      {{ step }}<small>{{ index < ferry.stage ? '已完成' : '累计 ' + ferry.goals[index] + ' 次' }}</small>
    </li>
  </ol>
  <RouterLink v-if="state.supper === null" class="town-secondary" to="/farm?from=town&back=pond&tab=supper">
    渡口开饭 · 去农场试排
  </RouterLink>
  <div class="town-col pond-foot town-line">
    <strong>{{ ferry.contributed ? '本周已参与' : '本周还没点灯' }} · 个人累计 {{ state.contributions }} 次</strong>
    <small>自己放灯或和好友一起挂灯，每人每周记一次。{{ day(ferry.nextWeek) }}零点起可再参与。渡口的变化会保留。</small>
    <button class="town-cta" type="button" @click="$emit('open', 'story', true)">{{ state.draft ? '去看我的灯' : state.lamps.length ? '再做一盏灯' : '去做灯' }}</button>
  </div>
</template>

<style scoped>
progress { width: 100%; accent-color: var(--town-green); }
ol { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 10px; min-height: 48px; font-weight: 600; }
li span { display: grid; place-items: center; width: 26px; aspect-ratio: 1; border: 1px solid var(--town-line); border-radius: 50%; }
li.complete { color: var(--town-green); }
li.complete span { background: var(--town-tint); border-color: currentColor; }
small { margin-left: auto; }
</style>
