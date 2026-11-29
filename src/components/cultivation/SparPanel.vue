<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { readCultivationSpar, type CultivationCatalog, type CultivationMark, type CultivationState, type CultivationSpar } from '@/api/v3-cultivation'
import GearIcon from './GearIcon.vue'
import { combatItem, gearHint, sparLoadout } from './gearDetails'
import PathBattleHelp from './PathBattleHelp.vue'
import { pathAllows, pieceLabel } from './pathDetails'
import PetBattleHelp from './PetBattleHelp.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; initial: string; initialMark?: CultivationMark }>()
const items = computed(() => props.catalog.gear.items.filter(i => combatItem(i) && i.minRealm <= props.player.realm && pathAllows(i, props.player.path)).flatMap(blueprint => {
  const pieces = props.player.gear.owned.filter(o => o.id === blueprint.id)
  if (!pieces.length) return [{ id: blueprint.id, name: blueprint.name, blueprint, piece: undefined as typeof pieces[number] | undefined }]
  return pieces.map((piece, index) => ({
    id: piece.instanceId || piece.id, blueprint, piece,
    name: [blueprint.name, pieceLabel(piece, blueprint), pieces.length > 1 ? '第' + (index + 1) + '件' : ''].filter(Boolean).join(' · '),
  }))
}))
const item = ref(items.value.find(i => i.id === props.initial)?.id ?? items.value[0]?.id ?? '')
const target = ref(props.initialMark ? 'elite' : 'normal'), seal = ref('attack'), result = shallowRef<CultivationSpar | null>(null)
const option = computed(() => items.value.find(i => i.id === item.value))
const candidate = computed(() => option.value?.blueprint)
const recipe = computed(() => props.catalog.gear.marks?.find(row => row.slot === candidate.value?.slot))
const compareMark = ref(!!props.initialMark && props.initialMark === recipe.value?.id)
const mark = computed(() => compareMark.value ? recipe.value?.id : undefined)
const candidateHint = computed(() => candidate.value && gearHint(props.catalog, props.player, candidate.value, option.value?.piece))
const region = computed(() => props.catalog.world.regions.find(r => r.id === (mark.value ? recipe.value?.realm : props.player.realm)))
const trialTier = computed(() => {
  const i = candidate.value
  if (!i) return ''
  const held = option.value?.piece
  const tier = held?.realm ?? (i.source === 'craft' ? props.player.realm : i.minRealm)
  return props.catalog.realms.find(r => r.id === tier)?.name
})
const pending = ref(false), error = ref('')
let active: AbortController | undefined
function clear() { active?.abort(); active = undefined; pending.value = false; error.value = ''; result.value = null }
watch(item, () => { compareMark.value = false }, { flush: 'sync' })
watch(option, choice => { if (!choice) item.value = '' }, { flush: 'sync' })
watch([item, mark, target, seal, () => sparLoadout(props.player, true),
  () => JSON.stringify(option.value?.piece)], clear, { flush: 'sync' })
onBeforeUnmount(clear)
async function compare() {
  if (!option.value || pending.value) return
  clear()
  const request = new AbortController()
  active = request; pending.value = true
  try {
    const report = await readCultivationSpar(item.value, target.value, seal.value, request.signal, mark.value)
    if (active === request) result.value = report
  } catch (e) {
    if (active === request) error.value = e instanceof Error ? e.message : '试打失败，请重试'
  } finally { if (active === request) pending.value = false }
}
</script>
<template>
  <section class="cult-panel spar" :class="{ 'has-result': result }">
    <p>{{ mark ? '在青竹谷用同一件器物各打一场，只切换这道器纹。' : '用当前装配和候选装备，各挑战一次同样的魔兽。' }}试打免费，丹药和材料均可保留。</p>
    <form aria-label="试剑配置" @submit.prevent="compare">
      <div class="contenders">
        <div class="contender-card"><label :data-item-name="candidate?.name">
          <span class="contender-art"><GearIcon v-if="candidate" :item="candidate" :grade="option?.piece?.grade" :catalog="catalog" /></span>
          试用器物<select v-model="item" name="item" v-bind="candidateHint"><option v-if="!option" value="" disabled>请选择试用器物</option><option v-for="i in items" :key="i.id" :value="i.id">{{ i.name }}</option></select></label></div>
        <div class="contender-vs" aria-hidden="true"><span>对阵</span></div>
        <div class="contender-card"><div class="contender-art"><img v-if="region && region.id >= 0 && region.id < 9" :src="'/images/cultivation/monster-' + region.id + '-' + target + '.webp'" alt="" width="112" height="92" loading="lazy" decoding="async"></div>
          <label>模拟魔兽<select v-model="target" name="target"><option value="normal">{{ mark ? '青竹谷普通魔兽' : '本境普通魔兽' }}</option><option value="elite">{{ mark ? '青竹谷狼王' : '本境区域精英' }}</option></select></label>
          <small v-if="region">{{ target === 'elite' ? region.eliteName : region.ordinaryName }}</small></div>
      </div>
      <div v-if="recipe" class="spar-modes" role="group" aria-label="对照方式">
        <button type="button" :aria-pressed="!compareMark" @click="compareMark = false">对比当前装配</button>
        <button type="button" :aria-pressed="compareMark" @click="compareMark = true">{{ recipe.name }} · 刻纹前后</button>
      </div>
      <label v-if="item === 'tide-seal' || player.gear.active === 'tide-seal'">潮印蓄满后<select v-model="seal" name="seal"><option value="attack">放印出击</option><option value="guard">结印护身</option></select></label>
      <p v-if="mark && recipe">{{ recipe.description }}</p>
      <p v-else-if="candidate">试用{{ trialTier }}阶{{ candidate.name }}{{ candidate.technique ? '，本场激活其专属战技' : '' }}。</p>
      <button class="cult-primary" :disabled="pending || !option">{{ pending ? '正在试打…' : '免费试打' }}</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="result" role="status" class="spar-results"><div tabindex="0" role="region" aria-label="试剑战报" class="cult-scroll report">
      <div class="spar-banner">
        <div class="spar-side" :class="{ won: result.current.won }">
          <small>{{ mark ? '未刻' + recipe?.name : '当前装配' }}</small>
          <strong>{{ result.current.won ? '胜' : '竭' }}</strong>
          <span>余血 {{ result.current.remainingHp }}</span>
          <div class="spar-bar" aria-hidden="true"><i :style="{ width: Math.min(100, (result.current.totalDamage / Math.max(1, result.monsterHp)) * 100) + '%' }"></i></div>
        </div>
        <div class="spar-delta">
          <small>有效伤害差</small>
          <strong>{{ result.candidate.totalDamage - result.current.totalDamage >= 0 ? '+' : '' }}{{ result.candidate.totalDamage - result.current.totalDamage }}</strong>
        </div>
        <div class="spar-side candidate" :class="{ won: result.candidate.won }">
          <small>{{ mark ? '已刻' + recipe?.name : candidate?.name }}</small>
          <strong>{{ result.candidate.won ? '胜' : '竭' }}</strong>
          <span>余血 {{ result.candidate.remainingHp }}</span>
          <div class="spar-bar" aria-hidden="true"><i :style="{ width: Math.min(100, (result.candidate.totalDamage / Math.max(1, result.monsterHp)) * 100) + '%' }"></i></div>
        </div>
      </div>
      <p v-if="mark && recipe" class="mark-impact"><strong>{{ recipe.name }}</strong>触发 {{ mark === 'edge' ? result.candidate.edgeTriggers : result.candidate.guardTriggers }} 次，{{ mark === 'edge' ? '实际多打 ' + result.candidate.markDamage : '实际少挨 ' + result.candidate.markBlocked }} 点伤害。</p>
      <table><caption>{{ result.monsterName }} · 气血 {{ result.monsterHp }}</caption>
        <thead><tr><th scope="col">战报</th><th scope="col">{{ mark ? '未刻' + recipe?.name : '当前装配' }}</th><th scope="col">{{ mark ? '已刻' + recipe?.name : candidate?.name }}</th></tr></thead>
        <tbody>
          <tr><th scope="row">结果</th><td>{{ result.current.won ? '击败魔兽' : '力竭' }}</td><td>{{ result.candidate.won ? '击败魔兽' : '力竭' }}</td></tr>
          <tr><th scope="row">有效出招</th><td>{{ result.current.hits }}</td><td>{{ result.candidate.hits }}</td></tr>
          <tr><th scope="row">遭到反击</th><td>{{ result.current.counters }}</td><td>{{ result.candidate.counters }}</td></tr>
          <tr><th scope="row">有效伤害</th><td>{{ result.current.totalDamage }}</td><td>{{ result.candidate.totalDamage }}</td></tr>
          <tr><th scope="row">累计承伤</th><td>{{ result.current.damageTaken }}</td><td>{{ result.candidate.damageTaken }}</td></tr>
          <tr v-if="result.candidate.accessoryDamage !== undefined && (result.candidate.accessoryDamage || result.current.accessoryDamage || ['crown','bracer','boots'].includes(candidate?.slot ?? ''))"><th scope="row">冠腕靴追加伤害</th><td>{{ result.current.accessoryDamage }}</td><td>{{ result.candidate.accessoryDamage }}</td></tr>
          <tr v-if="result.candidate.accessoryBlocked !== undefined && (result.candidate.accessoryBlocked || result.current.accessoryBlocked || ['crown','bracer','boots'].includes(candidate?.slot ?? ''))"><th scope="row">冠腕靴抵挡伤害</th><td>{{ result.current.accessoryBlocked }}</td><td>{{ result.candidate.accessoryBlocked }}</td></tr>
          <tr v-if="result.current.markDamage !== undefined"><th scope="row">器纹追加伤害</th><td>{{ result.current.markDamage }}</td><td>{{ result.candidate.markDamage }}</td></tr>
          <tr v-if="result.current.markBlocked !== undefined"><th scope="row">器纹抵挡伤害</th><td>{{ result.current.markBlocked }}</td><td>{{ result.candidate.markBlocked }}</td></tr>
          <tr v-if="result.current.techniqueDamage || result.candidate.techniqueDamage"><th scope="row">战技追加伤害</th><td>{{ result.current.techniqueDamage }}</td><td>{{ result.candidate.techniqueDamage }}</td></tr>
          <tr v-if="result.current.techniqueBlocked || result.candidate.techniqueBlocked"><th scope="row">战技抵挡伤害</th><td>{{ result.current.techniqueBlocked }}</td><td>{{ result.candidate.techniqueBlocked }}</td></tr>
          <tr><th scope="row">剩余气血</th><td>{{ result.current.remainingHp }}</td><td>{{ result.candidate.remainingHp }}</td></tr>
          <tr><th scope="row">魔兽余血</th><td>{{ result.current.monsterRemainingHp }}</td><td>{{ result.candidate.monsterRemainingHp }}</td></tr>
          <tr v-if="result.current.pathReport || result.candidate.pathReport"><th scope="row">修行功法</th><td v-for="side in [result.current, result.candidate]"><PathBattleHelp v-if="side.pathReport" :report="side.pathReport" /><span v-else>未定主修</span></td></tr>
          <tr v-if="result.candidate.affixDamage !== undefined"><th scope="row">词缀加伤／减伤</th><td v-for="side in [result.current, result.candidate]">{{ side.affixDamage }} / {{ side.affixBlocked }}</td></tr>
          <tr v-if="result.current.petReport || result.candidate.petReport"><th scope="row">灵宠特长</th>
            <td><PetBattleHelp v-if="result.current.petReport" :report="result.current.petReport" /></td>
            <td><PetBattleHelp v-if="result.candidate.petReport" :report="result.candidate.petReport" /></td></tr>
        </tbody>
      </table>
    </div></div>
  </section>
</template>
<style scoped>
.contenders { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: stretch; gap: .6rem; margin-bottom: .5rem; }
.contender-card {
  padding: .6rem .7rem;
  border-radius: .5rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 36%, var(--cult-line));
  background: var(--cult-paper-elevated);
}
.contender-vs { display: grid; place-items: center; }
.contender-vs span {
  display: grid;
  place-items: center;
  width: 2.15rem;
  height: 2.15rem;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--cult-cinnabar) 55%, var(--cult-gilt));
  background: var(--cult-cinnabar-soft);
  color: var(--cult-cinnabar);
  font: 700 .84rem/1 var(--cult-display);
}
.contender-art { display: grid; place-items: center; --gear-width: 6.2rem; min-block-size: 5.5rem; background: radial-gradient(ellipse at center, color-mix(in srgb, var(--cult-jade) 15%, transparent), transparent 72%); }
.contender-art img { object-fit: contain; max-inline-size: 100%; block-size: 5.4rem; }
.contenders label { margin-block: .45rem 0; }
.spar-modes { display: flex; gap: .35rem; flex-wrap: wrap; }
.spar-modes [aria-pressed=true] { border-color: var(--cult-jade); background: var(--fp-primary-soft); }
.spar-banner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: .55rem;
  padding: .68rem .75rem;
  margin-bottom: .65rem;
  border-radius: .55rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 48%, var(--cult-line));
  background: linear-gradient(180deg, var(--cult-paper-elevated), var(--cult-paper-deep));
}
.spar-side { display: grid; gap: .18rem; min-width: 0; }
.spar-side small { margin: 0; font-size: .78rem; color: var(--cult-reading); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spar-side strong {
  display: inline-grid;
  place-items: center;
  width: 1.65rem;
  height: 1.65rem;
  border-radius: 50%;
  border: 1px solid var(--cult-line);
  background: var(--cult-paper);
  font: 700 .85rem/1 var(--cult-display);
  color: var(--cult-reading);
}
.spar-side.won strong { border-color: var(--cult-jade); background: var(--fp-primary-soft); color: var(--cult-jade); }
.spar-side span { font-size: .8rem; font-variant-numeric: tabular-nums; color: var(--cult-ink); }
.spar-bar { height: .3rem; border-radius: 999px; background: var(--cult-paper); overflow: hidden; }
.spar-bar i { display: block; height: 100%; background: var(--cult-reading); }
.spar-side.candidate .spar-bar i { background: linear-gradient(90deg, var(--cult-jade), var(--cult-gilt)); }
.spar-delta { text-align: center; padding-inline: .35rem; font-variant-numeric: tabular-nums; }
.spar-delta small { margin: 0; font-size: .72rem; }
.spar-delta strong { font: 700 1.05rem/1.2 var(--cult-display); color: var(--cult-jade); }
.mark-impact { color: var(--cult-ink); padding: .48rem .72rem; border-radius: .35rem; background: var(--fp-primary-soft); border-inline-start: 3px solid var(--cult-jade); }
.mark-impact strong { margin-inline-end: .55rem; }
.report { margin-block-start: 1.15rem; }
.report td { font-variant-numeric: tabular-nums; }
.report th:first-child { width: 8em; white-space: nowrap; }
.report td:last-child { background: var(--fp-primary-soft); }
@container (min-width: 42rem) {
  .spar.has-result { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); column-gap: 1.2rem; align-items: start; }
  .has-result > p { grid-column: 1 / -1; }
  .has-result .spar-results { min-width: 0; border-inline-start: 1px solid var(--cult-line); padding-inline-start: 1rem; }
  .has-result .report { margin-block-start: 0; }
  .has-result .mark-impact { margin-top: 0; }
  .has-result .contender-art { --gear-width: 5.25rem; min-block-size: 4.5rem; }
  .has-result .contender-art img { height: 4.5rem; }
  .has-result .contenders { gap: .45rem; }
  .has-result :is(th, td) { padding: .28rem .35rem; }
}
@media (max-width: 520px) {
  .contenders { grid-template-columns: 1fr; }
  .contender-vs { display: none; }
}
@media (pointer: coarse) {
  .spar :is(button, select) { min-block-size: 44px; }
}
</style>
