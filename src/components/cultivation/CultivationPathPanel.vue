<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, ref, watch } from 'vue'
import { readCultivationPathSpar, type CultivationCatalog, type CultivationDiscipline, type CultivationInput,
  type CultivationOath, type CultivationSparScenario, type CultivationState } from '@/api/v3-cultivation'
import GearIcon from './GearIcon.vue'
import MaterialCost from './MaterialCost.vue'
import { gearHint, sparLoadout } from './gearDetails'
import { showsWard, useSparReport } from './useSparReport'
import { compareGearEffects } from './gearBattleReport'
import PetBattleHelp from './PetBattleHelp.vue'
import { disciplines, nextPathLevel, oaths, pathName, techniqueText, type PathRefinement } from './pathDetails'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; practiceOnly?: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput]; gather: [target: PathRefinement] }>()
const path = computed(() => props.player.path)
const rules = computed(() => props.catalog.path)
const method = ref<CultivationDiscipline>(path.value?.discipline || 'body')
const direction = ref<CultivationOath | ''>(path.value?.oath || '')
const region = ref(0), scenario = ref<CultivationSparScenario>('normal')
const confirming = ref(false), cancel = ref<HTMLButtonElement | null>(null), choose = ref<HTMLButtonElement | null>(null)
const canPreviewOath = computed(() => !!rules.value && props.player.realm >= rules.value.oathRealm)
const level = computed(() => rules.value?.levels.find(row => row.level === (path.value?.level || 1)))
const next = computed(() => nextPathLevel(props.catalog, props.player))
const tier = computed(() => props.catalog.realms.find(row => row.id === next.value?.realm))
const source = computed(() => props.catalog.world.regions.find(row => row.id === next.value?.realm))
const recipeItems = computed(() => props.catalog.gear.items.filter(i => i.discipline === method.value &&
  (direction.value ? i.oath === direction.value : !i.oath)))
const decision = computed<CultivationInput | undefined>(() => {
  if (!rules.value || !path.value || props.practiceOnly) return
  if (!path.value.discipline && props.player.realm >= rules.value.disciplineRealm) return { action: 'path-discipline', discipline: method.value }
  if (path.value.discipline && !path.value.oath && direction.value && canPreviewOath.value) return { action: 'path-oath', oath: direction.value }
})
const choiceName = computed(() => decision.value?.action === 'path-discipline' ? disciplines[method.value] : direction.value && oaths[direction.value])
const alternative = computed(() => decision.value?.action === 'path-discipline' ? disciplines[method.value === 'body' ? 'qi' : 'body'] : oaths[direction.value === 'immortal' ? 'demon' : 'immortal'])
const regions = computed(() => props.catalog.world.regions.filter(row => row.id <= props.player.realm))
const map = computed(() => regions.value.find(row => row.id === region.value))
const { result, pending, error, expired, clear: clearReport, run } = useSparReport(
  () => props.player.buffs?.wardPercent ?? 0,
  signal => readCultivationPathSpar(region.value, scenario.value, method.value, direction.value, signal),
  '试修失败，请重试。',
)
watch([method, direction, region, scenario], () => { clearReport(); confirming.value = false }, { flush: 'sync' })
watch(() => [path.value?.discipline, path.value?.oath, path.value?.level].join('/'), () => {
  if (path.value?.discipline) method.value = path.value.discipline
  direction.value = path.value?.oath || ''
  clearReport(); confirming.value = false
})
watch(() => sparLoadout(props.player, true), clearReport, { flush: 'sync' })
function preview() {
  if (map.value) return run()
}
async function startConfirmation() { if (decision.value && !props.locked) { confirming.value = true; await nextTick(); cancel.value?.focus() } }
async function cancelConfirmation() { confirming.value = false; await nextTick(); choose.value?.focus() }
function confirm() {
  if (!confirming.value || !decision.value || props.locked) return
  emit('command', decision.value); confirming.value = false
}
function gather() {
  if (next.value && path.value?.discipline) emit('gather', { discipline: path.value.discipline,
    oath: path.value.oath, level: next.value.level, realm: next.value.realm })
}
</script>

<template>
  <section v-if="path && rules && level" class="path-room" :data-discipline="method" :data-oath="direction || 'base'" aria-label="体法修行">
    <div class="path-book">
      <header class="path-book-head"><small>{{ player.stageName }}</small><h3>{{ pathName(path.discipline, path.oath) }}</h3><span v-if="path.level" class="path-level-badge">功法第 {{ path.level }} 重</span></header>
      <fieldset><legend>主修</legend>
        <button v-for="(name, key) in disciplines" :key="key" type="button" :aria-pressed="method === key" :disabled="!!path.discipline && path.discipline !== key" @click="method = key">{{ name }}</button>
      </fieldset>
      <fieldset v-if="canPreviewOath"><legend>道途</legend>
        <button v-if="!path.oath" type="button" :aria-pressed="!direction" @click="direction = ''">本门基础</button>
        <button v-for="(name, key) in oaths" :key="key" type="button" :aria-pressed="direction === key" :disabled="!!path.oath && path.oath !== key" @click="direction = key">{{ name }}</button>
      </fieldset>
      <p>{{ techniqueText(method, direction, level.percent) }}</p>
      <ul class="path-recipes"><li v-for="i in recipeItems" :key="i.id" tabindex="0" :data-item-name="i.name" v-bind="gearHint(catalog, player, i, null)"><GearIcon :catalog="catalog" :item="i" />{{ i.name }}</li></ul>
      <template v-if="!practiceOnly">
        <div v-if="confirming && decision" class="path-confirm" role="group" aria-label="永久选择确认">
          <strong>永久选择{{ choiceName }}？</strong>
          <p>本次开放{{ catalog.gear.items.filter(i => i.discipline === method && (decision?.action === 'path-discipline' ? !i.oath : i.oath === direction)).map(i => i.name).join('、') }}。此角色以后无法修炼{{ alternative }}。</p>
          <button ref="cancel" type="button" @click="cancelConfirmation">再想想</button><button type="button" :disabled="locked" @click="confirm">永久确认{{ choiceName }}</button>
        </div>
        <button v-else-if="decision" ref="choose" type="button" class="cult-primary" :disabled="locked" @click="startConfirmation">{{ decision.action === 'path-discipline' ? '定主修' : '立仙魔道' }} · {{ choiceName }}</button>
        <small v-else-if="!path.discipline">达到筑基可定主修，现在可以免费试修。</small>
        <small v-else-if="!path.oath">{{ canPreviewOath ? '选择仙道或魔道可试修、立道。' : '化神开放仙魔立道。' }}</small>
        <details v-if="next && tier" :id="'cultivation-path-refine-' + next.level" :key="next.level" class="path-refine"><summary>精修至第 {{ next.level }} 重 · {{ tier.name }}解锁</summary>
          <p>{{ techniqueText(path.discipline || method, path.oath, next.percent) }}</p>
          <MaterialCost compact ingredient-label="精修用料" :catalog="catalog" :player="player" :realm="next.realm" :herb="next.herb" :beast="next.beast" :stones="next.stones" v-slot="{ affordable, hasStock }">
            <button type="button" :disabled="locked || player.realm < next.realm || !affordable" @click="emit('command', { action: 'path-refine', level: next.level })">{{ player.realm < next.realm ? '境界尚未达到' : affordable ? '消耗材料精修' : '材料或灵石不足' }}</button>
            <button v-if="source && hasStock && !affordable && player.realm >= next.realm" type="button" :disabled="locked" @click="gather">去{{ source.name }}备料</button>
          </MaterialCost>
        </details>
      </template>
    </div>
    <div class="path-trial"><header class="opponent"><img v-if="map" :src="cultivationImage('monster-' + map.id + '-' + (scenario === 'normal' ? 'normal' : 'elite') + '.webp')" alt="" width="64" height="52"><h3>试剑台 · 路线对练</h3></header>
      <form @submit.prevent="preview">
        <label>地图<select v-model="region"><option v-for="r in regions" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
        <label>对手<select v-model="scenario"><option value="normal">{{ map?.ordinaryName }}</option><option value="full">满血{{ map?.eliteName }}</option><option value="wounded">残血{{ map?.eliteName }} · 25%</option></select></label>
        <button class="cult-primary" :disabled="pending">{{ pending ? '交手中…' : '免费试修' }}</button>
      </form>
      <p v-if="expired" role="status">{{ expired }}</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-if="result" class="cult-scroll" role="status">
        <small v-if="result.loanItem">双方借用{{ catalog.gear.items.find(i => i.id === result?.loanItem)?.name }}。</small>
        <table><caption>{{ result.monsterName }} · 起始气血 {{ result.monsterHp }} / {{ result.monsterMaxHp }}</caption>
          <thead><tr><th scope="col">战报</th><th scope="col">当前装配</th><th scope="col">{{ pathName(result.discipline, result.oath) }}</th></tr></thead>
          <tbody><tr v-for="row in ([['hits','有效出招'],['counters','遭到反击'],['totalDamage','有效伤害'],['damageTaken','累计承伤'],['remainingHp','人物余血'],['monsterRemainingHp','魔兽余血']] as const)" :key="row[0]"><th scope="row">{{ row[1] }}</th><td>{{ result.current[row[0]] }}</td><td>{{ result.candidate[row[0]] }}</td></tr>
          <tr v-for="row in ([['damage','功法实际多打'],['blocked','功法实际少挨'],['triggers','功法触发次数']] as const)" :key="row[0]">
            <th scope="row">{{ row[1] }}</th><td v-for="side in [result.current,result.candidate]">{{ side.pathReport?.[row[0]] ?? '未定主修' }}</td></tr>
          <tr v-if="result.current.pathReport?.lastDamageHit || result.candidate.pathReport?.lastDamageHit"><th scope="row">最近加伤</th><td v-for="side in [result.current,result.candidate]">{{ side.pathReport?.lastDamageHit ? '第 ' + side.pathReport.lastDamageHit + ' 击' : '—' }}</td></tr>
          <tr v-if="result.current.pathReport?.lastBlockCounter || result.candidate.pathReport?.lastBlockCounter"><th scope="row">最近格挡</th><td v-for="side in [result.current,result.candidate]">{{ side.pathReport?.lastBlockCounter ? '第 ' + side.pathReport.lastBlockCounter + ' 次反击' : '—' }}</td></tr>
          <tr v-if="result.current.petReport || result.candidate.petReport"><th scope="row">灵宠</th><td v-for="side in [result.current, result.candidate]"><PetBattleHelp v-if="side.petReport" :report="side.petReport" /></td></tr>
          <tr v-if="showsWard(player.buffs?.wardPercent, [result.current, result.candidate])"><th scope="row">金甲丹抵挡</th><td v-for="side in [result.current, result.candidate]">{{ side.wardBlocked ?? '—' }}</td></tr>
          <tr v-if="result.current.markDamage || result.candidate.markDamage"><th scope="row">破锋纹追加伤害</th><td v-for="side in [result.current, result.candidate]">{{ side.markDamage ?? '—' }}</td></tr>
          <tr v-if="result.current.markBlocked || result.candidate.markBlocked"><th scope="row">守元纹抵挡伤害</th><td v-for="side in [result.current, result.candidate]">{{ side.markBlocked ?? '—' }}</td></tr>
          <tr v-for="row in compareGearEffects(result.current, result.candidate)" :key="row.label"><th scope="row">{{ row.label }}</th>
            <td v-for="(effect, side) in row.cells" :key="side">{{ effect }}</td></tr>
          </tbody></table>
      </div>
      <p v-else-if="!error && !expired" class="trial-hint">用同一只魔兽比较出招、承伤与余血。试修不消耗补给。</p>
    </div>
  </section>
</template>

<style scoped>
.path-room { display: grid; grid-template-columns: minmax(0, .88fr) minmax(0, 1.12fr); gap: 1.35rem; color: var(--cult-ink); }
.path-book {
  padding: .95rem 1.05rem;
  border-radius: .6rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 48%, var(--cult-line));
  background: linear-gradient(165deg, var(--cult-paper-elevated), var(--cult-paper-deep));
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.path-room[data-discipline="body"] .path-book { border-top: 3px solid #b8813a; }
.path-room[data-discipline="qi"] .path-book { border-top: 3px solid var(--cult-jade); }
.path-room[data-oath="demon"] .path-book { border-top: 3px solid var(--cult-cinnabar); }
.path-book-head { padding-bottom: .55rem; border-bottom: 1px solid var(--cult-line); }
.path-level-badge {
  display: inline-block;
  padding: .1rem .5rem;
  border-radius: 999px;
  background: var(--fp-primary-soft);
  color: var(--cult-jade);
  font-size: .78rem;
  font-weight: 650;
}
.path-room h3 { font: 700 1.28rem var(--cult-display); margin: .25rem 0 .45rem; }
.path-room fieldset { display: flex; flex-wrap: wrap; gap: .38rem; padding: 0; border: 0; margin: .7rem 0; }
.path-room legend, .path-room small { color: var(--cult-reading); font-size: .85rem; }
.path-room button { padding: .4rem .68rem; }
.path-room button[aria-pressed=true] {
  color: var(--cult-jade);
  border-color: var(--cult-jade);
  background: var(--fp-primary-soft);
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.path-room p { line-height: 1.6; margin: .55rem 0; }
.path-recipes { display: flex; flex-wrap: wrap; padding: 0; gap: .55rem; list-style: none; margin: .75rem 0; }
.path-recipes li {
  display: grid;
  justify-items: center;
  gap: .15rem;
  padding: .42rem .55rem;
  border-radius: .45rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 36%, var(--cult-line));
  background: var(--cult-paper-elevated);
  font-size: .85rem;
  --gear-width: 3.4rem;
}
.path-confirm, .path-refine {
  margin-top: .65rem;
  padding: .68rem .78rem;
  border-radius: .48rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 42%, var(--cult-line));
  background: var(--cult-paper-elevated);
}
.path-confirm { border-inline-start: 3px solid var(--cult-cinnabar); background: var(--cult-cinnabar-soft); }
.path-confirm button + button { margin-inline-start: .35rem; }
.path-trial form { display: flex; gap: .55rem; flex-wrap: wrap; align-items: end; }
.opponent { display: flex; align-items: center; gap: .55rem; margin-bottom: .35rem; }
.opponent img { object-fit: contain; flex: none; }
.path-trial label { display: grid; gap: .2rem; margin: 0; }
.path-trial select { padding: .4rem 2rem .4rem .6rem; }
.path-trial table { margin-top: .65rem; width: 100%; table-layout: fixed; font-size: .9rem; }
.path-trial table :is(th, td) { padding: .24rem .38rem; line-height: 1.45; }
.path-trial table th:first-child { width: 36%; }
.path-trial table :is(th, td):last-child { background: var(--fp-primary-soft); }
.path-trial .trial-hint { color: var(--cult-reading); }
@media (max-width: 42rem) {
  .path-room { grid-template-columns: 1fr; }
}
</style>
