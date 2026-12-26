<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import SupperLetter from '@/components/farm/SupperLetter.vue'
import type { Pond } from '@/api/v3-town-pond'
import FerryScenery from './FerryScenery.vue'
import TownFixture from '../TownFixture.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import { day, milestones, progress, type PondTab } from './pond'

const props = defineProps<{ state: Pond }>()
defineEmits<{ open: [page: PondTab, start?: boolean]; lights: [] }>()
const ferry = computed(() => props.state.ferry)
</script>

<template>
  <button v-if="state.lights" type="button" class="town-row winter-trip" @click="$emit('lights')">
    <TownFixture name="sun" />
    <strong>渡口点灯</strong><span>{{ state.lights.active ? '接着点灯' : '去看灯会' }}</span><PetIcon name="chevron" />
  </button>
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
  <FerryScenery v-if="ferry.scenery" :scene="ferry.scenery" :contributed="ferry.contributed" />
  <div class="town-col pond-foot town-line">
    <strong>{{ ferry.contributed ? '本周已参与' : '本周还没点灯' }} · 个人累计 {{ state.contributions }} 次</strong>
    <small>自己放灯、和好友挂灯{{ state.lights ? '、点亮整组灯阵' : '' }}，每人每周合计一次。{{ day(ferry.nextWeek) }}零点起可再参与。渡口的变化会保留。</small>
    <button class="town-cta" type="button" @click="$emit('open', 'story', true)">{{ state.draft ? '去看我的灯' : state.lamps.length ? '再做一盏灯' : '去做灯' }}</button>
  </div>
</template>

<style scoped>
.winter-trip {
  color: var(--town-ink); padding: 8px 12px; border-radius: 10px;
  background: color-mix(in srgb, #628ec6 14%, transparent);
}
.winter-trip:hover { background: color-mix(in srgb, #628ec6 22%, transparent); }
.winter-trip .town-fixture { width: 36px; }
.winter-trip span:not(.town-fixture) { margin-left: auto; font-size: 13px; }
progress { width: 100%; accent-color: var(--town-green); }
ol { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 10px; min-height: 48px; font-weight: 600; }
li span { display: grid; place-items: center; width: 26px; aspect-ratio: 1; border: 1px solid var(--town-line); border-radius: 50%; }
li.complete { color: var(--town-green); }
li.complete span { background: var(--town-tint); border-color: currentColor; }
small { margin-left: auto; }
</style>
