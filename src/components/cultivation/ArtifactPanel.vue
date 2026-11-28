<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { CultivationArtifact, CultivationCatalog, CultivationInput, CultivationState, CultivationMirrorEvent } from '@/api/v3-cultivation'
import { formatDateTime } from '@/utils/time'
import BottleConversion from './BottleConversion.vue'

const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; locked: boolean; initialArtifact: CultivationArtifact; initialRegion?: number
}>()
const emit = defineEmits<{ command: [input: CultivationInput]; map: [region: number] }>()
const target = ref(props.initialArtifact)
const directory = computed(() => props.catalog.artifacts)
const state = computed(() => props.player.artifacts)
const selected = computed(() => directory.value?.items.find(item => item.id === target.value))
const owned = computed(() => state.value?.owned.includes(target.value))
const remaining = computed(() => Math.max(0, (directory.value?.weeklyLimit ?? 0) - (state.value?.weeklyUsed ?? 0)))
const affordable = computed(() => directory.value ? Math.max(0, Math.floor(props.player.gear.points / directory.value.drawPrice)) : 0)
const drawCount = computed(() => owned.value ? 0 : Math.min(affordable.value, remaining.value))
const chance = computed(() => directory.value ? 100 / directory.value.oddsDenominator : 0)
const cumulative = computed(() => directory.value && drawCount.value ? -Math.expm1(drawCount.value * Math.log1p(-1 / directory.value.oddsDenominator)) * 100 : 0)
const confirming = ref(false)
const startButton = ref<HTMLButtonElement>()
const cancelButton = ref<HTMLButtonElement>()
watch([target, remaining, () => props.player.gear.points, owned, () => directory.value?.drawPrice, () => directory.value?.oddsDenominator], () => { confirming.value = false }, { flush: 'sync' })
async function confirmPrice() {
  if (props.locked || owned.value || !drawCount.value) return
  confirming.value = true
  await nextTick()
  cancelButton.value?.focus()
}
async function cancelPrice() {
  confirming.value = false
  await nextTick()
  startButton.value?.focus()
}
function draw() {
  if (!confirming.value || props.locked || !directory.value || !state.value || !selected.value || owned.value || !drawCount.value) return
  confirming.value = false
  emit('command', { action: 'artifact-draw', artifact: target.value, price: directory.value.drawPrice })
}
const region = ref(props.initialRegion ?? props.player.expedition?.region ?? props.player.world.region)
const event = ref<CultivationMirrorEvent>('herbs')
const eventNames: Record<CultivationMirrorEvent, string> = { herbs: '灵草药脉', ore: '灵石矿脉', healer: '山间药师' }
const regionName = (id: number) => props.catalog.world.regions.find(r => r.id === id)?.name
const regionChoices = computed(() => props.catalog.world.regions.filter(r => r.id <= props.player.realm))
const mine = computed(() => state.value?.mirrorPending)
function designate() {
  if (props.locked || !owned.value || !state.value?.mirrorAvailable || mine.value || !regionChoices.value.some(r => r.id === region.value)) return
  emit('command', { action: 'artifact-designate', region: region.value, event: event.value })
}
</script>

<template>
  <section v-if="directory && state && selected" class="artifact-room">
    <fieldset class="artifact-shelf">
      <legend>选择神器</legend>
      <label v-for="item in directory.items" :key="item.id" :class="{ selected: target === item.id }">
        <input v-model="target" type="radio" name="cult-artifact" :value="item.id">
        <img :src="'/images/cultivation/artifact-' + item.id + '.webp'" alt="" width="92" height="92">
        <span><strong>{{ item.name }}</strong><small>{{ state.owned.includes(item.id) ? '已持有' : '可定向抽取' }}</small></span>
      </label>
    </fieldset>
    <div class="artifact-detail">
      <h3>{{ selected.name }}</h3>
      <p>{{ selected.description }}</p>
      <form v-if="!owned" aria-label="定向抽取" class="draw-form" @submit.prevent="draw">
        <dl class="draw-stats">
          <div><dt>单抽命中率</dt><dd>{{ chance }}%</dd></div>
          <div><dt>本周剩余</dt><dd>{{ remaining }} / {{ directory.weeklyLimit }}</dd></div>
          <div><dt>我的积分</dt><dd>{{ player.gear.points.toLocaleString('zh-CN') }}</dd></div>
        </dl>
        <small>两件神器共用次数，北京时间周一重置。每抽独立，无保底。</small>
        <small v-if="drawCount">按当前积分和周额度可抽 {{ drawCount }} 次，至少一次命中约 {{ cumulative.toFixed(2) }}%。</small>
        <p v-if="confirming" role="status">本次定向{{ selected.name }}，抽取后余额 {{ (player.gear.points - directory.drawPrice).toLocaleString('zh-CN') }} 积分。</p>
        <div class="cult-actions">
          <template v-if="confirming">
            <button ref="cancelButton" type="button" @click="cancelPrice">取消</button>
            <button class="cult-primary" type="submit" :disabled="locked || !drawCount">确认花 {{ directory.drawPrice }} 积分抽取</button>
          </template>
          <button v-else ref="startButton" type="button" :disabled="locked || !drawCount" @click="confirmPrice">抽一次 · {{ directory.drawPrice }} 积分</button>
          <small v-if="!remaining">下次开放 {{ formatDateTime(state.weekResetsAt) }}</small>
          <small v-else-if="!affordable">积分不足</small>
        </div>
      </form>
      <BottleConversion v-if="target === 'bottle'" :catalog="catalog" :player="player" :locked="locked" @command="emit('command', $event)" />
      <form v-else class="artifact-work" aria-labelledby="mirror-work-title" @submit.prevent="designate">
        <h4 id="mirror-work-title">{{ owned ? '指定奇遇' : '预演指定奇遇' }}</h4>
        <template v-if="mine">
          <p>镜中所见 · {{ regionName(mine.region) }} · {{ eventNames[mine.event] }}</p>
          <button type="button" @click="emit('map', mine.region)">去这张地图历练</button>
        </template>
        <template v-else>
          <div class="artifact-fields">
            <label>地图<select v-model="region" name="region"><option v-for="r in regionChoices" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
            <label>奇遇<select v-model="event" name="event"><option v-for="(label, key) in eventNames" :key="key" :value="key">{{ label }}</option></select></label>
          </div>
          <small>{{ regionName(region) }}的下一次有奖奇遇将遇到{{ eventNames[event] }}。今日领满或去别图都会留住这次指定。</small>
          <button v-if="owned" type="submit" :disabled="locked || !state.mirrorAvailable">{{ state.mirrorAvailable ? '确认指定奇遇' : '今日已兑现' }}</button>
        </template>
      </form>
    </div>
  </section>
</template>

<style scoped>
.artifact-room { display: grid; grid-template-columns: minmax(11rem, 1fr) minmax(0, 2.6fr); gap: clamp(.7rem,2vw,1.8rem); color: var(--cult-ink); align-items: start; }
.artifact-shelf { display: grid; gap: .55rem; border: 0; margin: 0; padding: 0; min-width: 0; }
.artifact-shelf legend { margin-bottom: .5rem; font-weight: 650; }
.artifact-shelf label { display: flex; align-items: center; gap: .4rem; padding: .45rem; border: 1px solid var(--cult-line); border-radius: .5rem; cursor: pointer; background: var(--fp-surface-subtle); }
.artifact-shelf label.selected { border-color: var(--cult-jade); background: var(--fp-primary-soft); }
.artifact-shelf input { accent-color: var(--cult-jade); }
.artifact-shelf img { width: clamp(2.5rem,5vw,4.4rem); height: auto; aspect-ratio: 1; object-fit: contain; }
.artifact-shelf strong, .artifact-shelf small { display: block; }
.artifact-detail { min-width: 0; }
.artifact-detail h3 { margin: 0; font: 650 1.55rem/1.3 var(--cult-display); }
.artifact-detail p { margin: .35rem 0 .55rem; }
.draw-form, .artifact-work { display: grid; justify-items: start; gap: .5rem; padding-block: .8rem; border-top: 1px solid var(--cult-line); }
.artifact-work h4 { margin: 0; font: 650 1.1rem var(--cult-display); }
.draw-stats, .artifact-fields { display: flex; gap: 1rem; flex-wrap: wrap; margin: 0; }
.draw-stats dt { font-size: .8rem; color: var(--cult-reading); }
.draw-stats dd { margin: 0; font-variant-numeric: tabular-nums; font-weight: 650; }
.artifact-fields select { margin-inline-start: .35rem; }
@media (max-width: 690px) { .artifact-room { grid-template-columns: 1fr; } .artifact-shelf { grid-template-columns: 1fr 1fr; } }
</style>
