<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import type { CultivationCatalog, CultivationState, CultivationInput } from '@/api/v3-cultivation'

const props = defineProps<{ player: CultivationState; catalog: CultivationCatalog; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput]; map: [region: number] }>()
const selected = ref(''), healGrade = ref(0), healThreshold = ref(0)
const trial = computed(() => props.player.trial)
const realm = computed(() => props.catalog.realms.find(r => r.id === props.player.realm))
const cooling = computed(() => trial.value.readyAt > props.player.serverNow)
const available = computed(() => trial.value.options.filter(o => o.quantity > 0 && o.consumes))
const option = computed(() => available.value.find(v => v.guard + v.grade === selected.value))
watch([() => props.player.realm, () => trial.value.failures], () => { selected.value = '' })
watch(available, rows => { if (!rows.some(o => o.guard + o.grade === selected.value)) selected.value = '' })
watch([() => props.player.autoheal.grade, () => props.player.autoheal.threshold], ([grade, threshold]) => {
  healGrade.value = grade
  healThreshold.value = threshold
}, { immediate: true })
function attempt() {
  const guard = option.value
  emit('command', { action: 'breakthrough', realm: props.player.realm, ...(guard ? { guard: guard.guard, grade: guard.grade } : {}) })
}
</script>
<template>
  <div class="cult-split trial-layout">
    <section class="cult-panel">
      <h2 id="cultivation-trial" tabindex="-1">大境界突破</h2>
      <p v-if="player.ascended">已飞升。</p>
      <template v-else>
        <p>目标 <strong>{{ catalog.realms.find(r => r.id === player.realm + 1)?.name ?? (player.realm === 8 ? '飞升' : '下个境界') }}</strong>
          · <PillIcon pill="entry" /> {{ trial.opened ? '引境丹药力已锁定' : '本境修满后，在行囊服用' + (realm?.entryName || '本境引境丹') }}</p>
        <label v-if="!trial.guaranteed"><span class="pill-setting"><PillIcon :pill="option?.guard ?? 'guard'" :grade="option?.grade" /> 本次护劫丹</span>
          <select v-model="selected"><option value="">不用护劫丹</option>
            <option v-for="o in available" :key="o.guard + o.grade" :value="o.guard + o.grade">{{ catalog.grades[o.grade] }}{{ catalog.pills.find(p => p.id === o.guard)?.name }}（本次 +{{ o.chance - trial.chance }} 个百分点）</option>
          </select>
        </label>
        <p v-if="!trial.guaranteed">基础 {{ trial.base }}% ＋ 引境 {{ trial.entryBonus }} ＋ 护劫 {{ option ? option.chance - trial.chance : 0 }} ＋ 失败加成 {{ trial.chance - trial.base - trial.entryBonus }} 个百分点（按本次实际加成）</p>
        <p><strong>本次成功率 {{ option?.chance ?? trial.chance }}%</strong>
          <small>{{ trial.guaranteed ? (trial.failures >= 3 ? '第四次保底必成，保留护劫丹。' : '第一次筑基必成，保留护劫丹。') : '前三次成功率上限为 95%，第四次必成。' }}</small>
        </p>
        <p v-if="cooling">调息至 {{ new Date(trial.readyAt).toLocaleString('zh-CN') }}。<PillIcon pill="recovery" /> 归元丹可缩短剩余时间。</p>
        <button class="cult-primary" :disabled="locked || !trial.opened || cooling" @click="attempt">开始突破</button>
      </template>
    </section>
    <section class="cult-panel">
      <h2>历练补给</h2>
      <p>历练{{ player.hunting ? '进行中' : '已暂停' }}，离线最多累计 {{ catalog.offlineHours }} 小时。</p>
      <template v-if="realm">
        <h3>每小时收获</h3>
        <ul class="hourly-loot" aria-label="每小时历练物资">
          <li><MaterialIcon kind="herb" :realm="player.realm" /> {{ realm.herbName }} × {{ catalog.hunt.herb }}</li>
          <li><MaterialIcon kind="beast" :realm="player.realm" /> {{ realm.beastName }} × {{ catalog.hunt.beast }}</li>
          <li><MaterialIcon kind="catalyst" :grade="0" /> {{ catalog.catalysts[0] }} × {{ catalog.hunt.common }}</li>
          <li><MaterialIcon kind="stones" /> 灵石 × {{ realm.stoneRate }}</li>
        </ul>
        <small><MaterialIcon kind="food" /> 每累计 {{ catalog.hunt.foodHours }} 个巡猎小时再得一份灵宠兽粮。</small>
        <small>遇到药脉（{{ catalog.hunt.veinChance }}%）时额外获得 <MaterialIcon kind="herb" :realm="player.realm" /> {{ realm.herbName }} × {{ catalog.hunt.veinHerb }}、<MaterialIcon kind="catalyst" :grade="0" /> {{ catalog.catalysts[0] }} × {{ catalog.hunt.veinCommon }}。</small>
      </template>
      <button @click="emit('map', player.expedition?.region ?? player.realm)">查看历练安排</button>
      <p><PillIcon pill="spirit" /> 聚灵加速 {{ player.buffs.spiritPct }}% · 剩余 {{ (player.buffs.spiritMs / 3600000).toFixed(1) }} 巡猎小时<br><PillIcon pill="treasure" /> 寻珍抽取率 {{ player.buffs.treasurePct }}% · 剩余 {{ (player.buffs.treasureMs / 3600000).toFixed(1) }} 巡猎小时</p>
      <h3 class="pill-setting"><PillIcon pill="heal" :grade="healGrade" /> 自动服用回春丹</h3>
      <label>气血降至此百分比或更低时服用（0 关闭）
        <input v-model.number="healThreshold" type="number" min="0" max="99" step="1">
      </label>
      <label>回春丹品质<select v-model="healGrade">
        <option v-for="(name, i) in catalog.grades" :key="i" :value="i">{{ name }}</option>
      </select></label>
      <button :disabled="locked || !Number.isInteger(healThreshold) || healThreshold < 0 || healThreshold > 99 || (healGrade === player.autoheal.grade && healThreshold === player.autoheal.threshold)" @click="emit('command', { action: 'autoheal', threshold: healThreshold, grade: healGrade })">保存服药设置</button>
    </section>
  </div>
</template>
<style scoped>
.trial-layout { --pill-size: 1.6rem; }
.trial-layout :deep(.pill-icon) { vertical-align: middle; }
.pill-setting { display: inline-flex; align-items: center; gap: .35rem; }
.hourly-loot { display: flex; flex-wrap: wrap; gap: .35rem .8rem; list-style: none; padding: 0; margin: .5rem 0; }
.hourly-loot li { display: inline-flex; align-items: center; gap: .25rem; font-variant-numeric: tabular-nums; }
</style>
