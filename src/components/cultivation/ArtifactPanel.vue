<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, ref, shallowRef, watch } from 'vue'
import type { CultivationArtifact, CultivationDrawGear, CultivationCatalog, CultivationInput, CultivationState, CultivationRefinedPill, CultivationPortraitVariant } from '@/api/v3-cultivation'
import GearIcon from './GearIcon.vue'
import { formatDateTime } from '@/utils/time'
import BottleConversion from './BottleConversion.vue'
import ArtifactMirror from './ArtifactMirror.vue'
import PillIcon from './PillIcon.vue'
import PointsPaymentDialog from './PointsPaymentDialog.vue'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean; initialArtifact: CultivationArtifact; initialRegion?: number
  tabsHost?: HTMLElement | null; converted?: CultivationRefinedPill | null; variant?: CultivationPortraitVariant
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; map: [region: number]; fitting: [id: CultivationDrawGear] }>()
const target = ref(props.initialArtifact)
const directory = computed(() => props.catalog.artifacts)
const state = computed(() => props.player.artifacts)
const targets = computed(() => [...directory.value?.items ?? [], ...directory.value?.gearTargets ?? []])
const selected = computed(() => targets.value.find(item => item.id === target.value))
const gearTarget = computed(() => directory.value?.gearTargets?.find(item => item.id === target.value))
const piece = computed(() => gearTarget.value && props.catalog.gear.items.find(item => item.id === gearTarget.value!.id))
const owned = computed(() => gearTarget.value ? props.player.gear.owned.some(item => item.id === target.value)
  : state.value?.owned.some(id => id === target.value))
const realmLocked = computed(() => !!gearTarget.value && props.player.realm < gearTarget.value.minRealm)
const unlockRealm = computed(() => props.catalog.realms.find(realm => realm.id === gearTarget.value?.minRealm)?.name)
const remaining = computed(() => Math.max(0, (directory.value?.weeklyLimit ?? 0) - (state.value?.weeklyUsed ?? 0)))
const dailyDraws = computed(() => state.value?.drawPeriod === 'day')
const affordable = computed(() => directory.value ? Math.max(0, Math.floor(props.player.gear.points / directory.value.drawPrice)) : 0)
const drawCount = computed(() => owned.value || realmLocked.value ? 0 : Math.min(affordable.value, remaining.value))
const chance = computed(() => directory.value ? 100 / directory.value.oddsDenominator : 0)
const cumulative = computed(() => directory.value && drawCount.value ? -Math.expm1(drawCount.value * Math.log1p(-1 / directory.value.oddsDenominator)) * 100 : 0)
const quote = shallowRef<Extract<CultivationInput, { action: 'artifact-draw' }>>()
watch([target, () => selected.value?.name, dailyDraws, remaining, () => state.value?.weekResetsAt, () => props.player.gear.points,
  owned, realmLocked, () => directory.value?.drawPrice, chance], () => { quote.value = undefined }, { flush: 'sync' })
function confirmPrice() {
  if (props.locked || quote.value || !directory.value || !selected.value || !drawCount.value) return
  quote.value = { action: 'artifact-draw', artifact: target.value, price: directory.value.drawPrice }
}
function draw() {
  const order = quote.value
  if (props.locked || !order || !state.value || !drawCount.value || selected.value?.id !== order.artifact || directory.value?.drawPrice !== order.price) return
  quote.value = undefined
  emit('command', order)
}
const region = ref(props.initialRegion ?? props.player.expedition?.region ?? props.player.world.region)
const bottle = computed(() => target.value === 'bottle')
const mirrorRegion = computed(() => state.value?.mirrorPending?.region ?? region.value)
const landscape = computed(() => gearTarget.value ? 'https://file.fishpi.cn/yui/files/2026/11/30/275243.webp' :
  bottle.value ? 'https://file.fishpi.cn/yui/files/2026/11/30/275018.webp' : cultivationImage('map-' + mirrorRegion.value + '.webp'))
const sceneLabel = computed(() => gearTarget.value ? (gearTarget.value.kind === 'relic' ? '本命法宝' : '整套时装') : bottle.value ? props.player.realmName + ' · 洞府' :
  (props.catalog.world.regions.find(r => r.id === mirrorRegion.value)?.name ?? '') + ' · 镜境')
const portrait = computed(() => !gearTarget.value && selected.value ? cultivationImage('artifact-' + selected.value.id + '.webp') : undefined)
const risen = ref<CultivationRefinedPill | null>(null)
// 重新打开丹瓶时，旧回执不会再次触发成丹。
watch(() => props.converted, pill => { risen.value = bottle.value ? pill ?? null : null })
watch(target, () => { risen.value = null })
</script>

<template>
  <section v-if="directory && state && selected" class="artifact-room">
    <Teleport :to="tabsHost ?? 'body'" :disabled="!tabsHost">
      <fieldset class="artifact-tabs cult-tab-strip">
        <legend class="visually-hidden">选择定向宝物</legend>
        <label v-for="item in targets" :key="item.id">
          <input v-model="target" type="radio" name="cult-artifact" :value="item.id">
          <span class="cult-tab-choice">{{ item.name }}</span>
        </label>
      </fieldset>
    </Teleport>
    <div class="artifact-workbench">
      <div class="artifact-left">
        <div class="artifact-stage" :class="{ 'for-draw': !owned }">
          <img class="artifact-landscape" :src="landscape" alt="">
          <span class="artifact-ring" aria-hidden="true"></span>
          <span v-if="piece" class="artifact-portrait"><GearIcon large :catalog="catalog" :item="piece" :gear="player.gear" :variant="variant" /></span>
          <img v-else-if="portrait" class="artifact-portrait" :src="portrait" alt="" width="224" height="224">
          <Transition name="artifact-rise">
            <span v-if="risen && bottle" class="risen-pill" aria-hidden="true"><PillIcon :pill="risen.pill" :grade="risen.grade" /></span>
          </Transition>
          <div class="artifact-inscription">
            <small>{{ sceneLabel }}</small>
            <h3>{{ selected.name }}</h3>
            <span v-if="!owned" class="artifact-unowned">未持有</span>
          </div>
        </div>
        <section v-if="!owned" aria-label="定向抽取" class="draw-form">
          <dl class="draw-stats">
            <div><dt>单抽命中率</dt><dd>{{ chance }}%</dd></div>
            <div><dt>{{ dailyDraws ? '今日剩余' : '本周剩余' }}</dt><dd>{{ remaining }} / {{ directory.weeklyLimit }}</dd></div>
            <div><dt>我的社区积分</dt><dd>{{ player.gear.points.toLocaleString('zh-CN') }}</dd></div>
          </dl>
          <small>所有定向宝物共用{{ dailyDraws ? '每天' : '每周' }} {{ directory.weeklyLimit }} 抽，北京时间{{ dailyDraws ? '零点' : '周一零点' }}重置。每抽独立，无保底。</small>
          <small v-if="drawCount">按当前积分和剩余次数可抽 {{ drawCount }} 次，至少一次命中约 {{ cumulative.toFixed(2) }}%。</small>
          <div class="cult-actions">
            <button type="button" aria-haspopup="dialog" :disabled="locked || !drawCount" @click="confirmPrice">抽一次 · {{ directory.drawPrice.toLocaleString('zh-CN') }} 社区积分</button>
            <small v-if="realmLocked">{{ unlockRealm }}解锁</small>
            <small v-else-if="!remaining">下次开放 {{ formatDateTime(state.weekResetsAt) }}</small>
            <small v-else-if="!affordable">积分不足</small>
          </div>
          <PointsPaymentDialog v-if="quote" :item="selected.name" :price="quote.price" :balance="player.gear.points"
            :draw-chance="chance" :locked="locked || !drawCount" @cancel="quote = undefined" @confirm="draw">
            <template #icon>
              <GearIcon v-if="piece" :catalog="catalog" :item="piece" :gear="player.gear" :variant="variant" />
              <img v-else-if="portrait" :src="portrait" alt="" width="72" height="64">
            </template>
          </PointsPaymentDialog>
        </section>
      </div>
      <div class="artifact-detail">
        <div v-if="gearTarget" class="draw-piece">
          <span>{{ unlockRealm }}解锁 · {{ owned ? '已永久持有' : '定向获得' }}</span>
          <h3>{{ gearTarget.kind === 'outfit' ? '时装试穿' : '法宝战技' }}</h3>
          <p>{{ gearTarget.description }}</p>
          <button v-if="piece" id="artifact-fitting" type="button" :disabled="realmLocked" @click="emit('fitting', gearTarget.id)">{{ gearTarget.kind === 'outfit' ? '上身试穿' : '去试剑台试打' }}</button>
        </div>
        <KeepAlive>
          <BottleConversion v-if="bottle" :catalog="catalog" :player="player" :locked="locked"
            @pick="risen = null" @command="emit('command', $event)" />
          <ArtifactMirror v-else-if="target === 'mirror'" v-model:region="region" :catalog="catalog" :player="player" :locked="locked"
            @command="emit('command', $event)" @map="emit('map', $event)" />
        </KeepAlive>
      </div>
    </div>
  </section>
</template>

<style scoped>
.artifact-room { container-type: inline-size; color: var(--cult-ink); }
.artifact-tabs label { display: block; position: relative; margin: 0; }
.artifact-tabs input, .artifact-tabs .visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); }
.artifact-tabs input:focus-visible + span { outline: 2px solid var(--cult-jade); outline-offset: -2px; }
.artifact-workbench { display: grid; grid-template-columns: minmax(0,.86fr) minmax(0,1.14fr); }
.artifact-left { min-width: 0; display: flex; flex-direction: column; }
.artifact-stage { flex: 1; isolation: isolate; position: relative; display: grid; place-items: center; min-height: 21.5rem; overflow: hidden; background: #274e42; }
.artifact-stage.for-draw { min-height: 10rem; }
.artifact-landscape { position: absolute; z-index: -3; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .43; }
.artifact-stage::after { content: ''; position: absolute; z-index: -2; inset: 0; background: radial-gradient(ellipse at 50% 34%, #ffebb12e, transparent 58%), linear-gradient(0deg,#15382ef0,transparent 50%); }
.artifact-ring { position: absolute; left: 50%; top: 43%; width: min(72%, 15rem); aspect-ratio: 1; transform: translate(-50%, -50%); border: 1px solid #e9ce9599; border-radius: 50%; box-shadow: 0 0 0 4px #f3d39b13; }
.artifact-portrait { position: absolute; top: 8%; width: 69%; height: 66%; object-fit: contain; filter: drop-shadow(0 .65rem .65rem #123a31a6); }
.artifact-portrait :deep(.gear-icon) { inline-size: 100%; block-size: 100%; }
.artifact-inscription { position: absolute; inset: auto 1.25rem 1.1rem; color: #fff4d6; text-shadow: 0 1px 4px #103027; pointer-events: none; }
.artifact-inscription small { margin: 0 0 .1rem; color: #ebdcb2; font-size: .82rem; letter-spacing: .14em; }
.artifact-inscription h3 { color: inherit; font: 500 clamp(1.45rem, 4.4cqw, 2.25rem)/1.16 var(--cult-display); letter-spacing: .1em; margin: 0; }
.artifact-unowned { font-size: .78rem; }
.artifact-stage.for-draw .artifact-portrait { left: 42%; top: 3%; width: 52%; height: 91%; }
.artifact-stage.for-draw .artifact-ring { left: 68%; top: 46%; width: min(43%,9rem); }
.artifact-detail { min-width: 0; padding: clamp(.85rem,2.2cqw,1.45rem); }
.draw-piece { display: grid; align-content: center; justify-items: start; gap: .7rem; min-height: 100%; }
.draw-piece > span { color: var(--cult-reading); font-size: .85rem; }
.draw-piece h3 { margin: 0; font: 500 1.7rem/1.25 var(--cult-display); }
.draw-piece p { margin: 0 0 .35rem; line-height: 1.7; }
.risen-pill { --pill-size: clamp(2.8rem,7cqw,4rem); position: absolute; left: 55%; top: 9%; }
.artifact-rise-enter-active { transition: transform .65s ease-out, opacity .5s; }
.artifact-rise-enter-from { transform: translate(-.6rem, 2.3rem) scale(.52); opacity: 0; }
.draw-form { display: grid; gap: .25rem; padding: .7rem 1rem .85rem; border-block-start: 2px solid var(--cult-line); }
.draw-form small { margin: 0; color: var(--cult-reading); }
.draw-stats { display: flex; flex-wrap: wrap; gap: .5rem 1.2rem; margin: 0 0 .25rem; }
.draw-stats dt { font-size: .79rem; color: var(--cult-reading); }
.draw-stats dd { margin: 0; font-weight: 650; font-variant-numeric: tabular-nums; }
@container (max-width: 35rem) {
  .artifact-workbench { grid-template-columns: 1fr; }
  .artifact-stage, .artifact-stage.for-draw { min-height: 7.75rem; }
  .artifact-ring, .artifact-stage.for-draw .artifact-ring { left: 68%; top: 48%; width: 6.75rem; }
  .artifact-portrait, .artifact-stage.for-draw .artifact-portrait { left: 48%; top: 1%; width: 40%; height: 96%; }
  .risen-pill { left: 72%; top: 4%; }
}
@media (prefers-reduced-motion: reduce) { .artifact-rise-enter-active { transition: none; } }
</style>
