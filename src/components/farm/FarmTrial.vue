<script setup lang="ts">
import { computed, useId, watch } from 'vue'
import type { CropId, Farm } from '@/api/v3-farm'
import { trialPair, type FarmTrial, type TrialId } from '@/api/v3-farm-trial'
import { useFarmStore } from '@/stores/farm'
import { remaining } from './farm'
import { maturity } from './mix'
import { heirlooms, routesFor, trialGroups, trialResult } from './trial'
import FarmArt from './FarmArt.vue'
import TrialArt from './TrialArt.vue'
import TrialPager from './TrialPager.vue'

const props = defineProps<{ farm: Farm; trial: FarmTrial; now: number; plot: number }>()
const emit = defineEmits<{ target: [plot: number]; shop: [id: CropId, quantity: number]; warehouse: []; expand: [] }>()
const store = useFarmStore()
const plotId = useId()
const active = computed(() => props.trial.plot === props.plot)
const bed = computed(() => props.farm.beds[props.plot - 1])
const previous = computed(() => props.trial.previous[props.plot - 1])
const growing = computed(() => trialResult(previous.value, bed.value?.crop, props.trial.expanded))
const crop = (id: CropId) => props.farm.crops.find(c => c.id === id)!
const groups = computed(() => trialGroups(props.farm, props.trial))
const picked = defineModel<TrialId>('choice')
const nextGroup = computed(() => groups.value.find(g => g.id === (bed.value?.crop ?? previous.value)))
// 手动翻页、补种返回时保留玩家的选择。默认先看这块田能接着种的搭配。
const choice = computed(() => {
  if (picked.value && routesFor(props.trial).some(id => id === picked.value)) return picked.value
  if (growing.value) return growing.value
  // 刚学会就刷新，仍能在这块地找到等待上菜的常客。
  if (!bed.value && previous.value) {
    const pending = props.trial.recipes.filter(r =>
      r.plot === props.plot && !r.servedDay && trialPair(r.id)[1] === previous.value).at(-1)
    if (pending) return pending.id
  }
  return nextGroup.value?.suggested.id ?? props.trial.recipes.at(-1)?.id ?? groups.value[0]!.suggested.id
})
const group = computed(() => groups.value.find(g => g.id === trialPair(choice.value)[0])!)
const pair = computed(() => group.value.pairs.find(p => p.id === choice.value)!)
const second = computed(() => previous.value === group.value.id)
const seed = computed(() => second.value ? pair.value.next : group.value.first)
const story = computed(() => heirlooms[choice.value])
const recipe = computed(() => props.trial.recipes.find(r => r.id === choice.value))
const last = computed(() => previous.value ? crop(previous.value).name : '暂无记录')
const estimate = computed(() => remaining(maturity(props.farm, seed.value.minutes, props.now)))
const full = computed(() => props.farm.used >= props.farm.tier.capacity)

function browse(id: CropId) {
  picked.value = groups.value.find(g => g.id === id)?.suggested.id
}
watch(() => props.plot, () => { picked.value = undefined })
// 收完第二茬时留在刚学会的菜谱，避免上茬刚变就把玩家带到另一位客人面前。
watch(() => props.trial.recipes, (now, before) => {
  const found = now.find(r => r.plot === props.plot && !before.some(old => old.id === r.id))
  if (found) picked.value = found.id
})

function move(plot: number) {
  void store.submit('trial-mark', { plot }, plot ? undefined : {
    title: '收起试种牌？', message: '作物会继续生长，地里的收成和学过的种法都会保留。收获时要有牌，才能学到新种法。',
  })
}
</script>

<template>
  <section class="farm-trial town-col" aria-label="试验田手记">
    <div class="town-row trial-heading">
      <div>
        <span class="town-kicker">作物传承 · {{ trial.recipes.length }} / {{ routesFor(trial).length }}</span>
        <h2>{{ active ? '试验田' : trial.plot ? '移动试种牌' : '选一块试验田' }}</h2>
      </div>
      <label :for="plotId" class="plot-label">选择试验田</label>
      <select :id="plotId" :value="plot" :disabled="store.busy || store.confirming"
        @change="emit('target', Number(($event.target as HTMLSelectElement).value))">
        <option v-for="(_, index) in farm.beds" :key="index" :value="index + 1">
          {{ index + 1 }} 号田{{ trial.plot === index + 1 ? ' · 有牌' : '' }}
        </option>
      </select>
    </div>
    <div class="town-row rotation">
      <span class="town-inline"><FarmArt v-if="previous" :name="previous" />上茬 · {{ last }}</span>
      <span v-if="bed" class="town-inline"><FarmArt :name="bed.crop" />{{ crop(bed.crop).name }} · {{ remaining(bed.readyAt - now) }}</span>
      <button v-else-if="nextGroup && !second" type="button" class="town-link" @click="browse(nextGroup.id)">看{{ nextGroup.first.name }}的后茬</button>
      <span v-else-if="pair.locked">{{ pair.plots }} 块田开放</span>
      <span v-else>{{ second ? '接着选一种搭配' : '先收一茬' + group.first.name }}</span>
    </div>
    <TrialPager v-if="trial.expanded" label="查种法" previous="上一种作物" next="下一种作物"
      :options="groups" :current="group.id" @choose="browse" />
    <div class="paths" role="group" aria-label="查看传承种法">
      <button v-for="p in group.pairs" :key="p.id" type="button" :aria-pressed="choice === p.id" @click="picked = p.id">
        <span class="illustration">
          <TrialArt :recipe="p.id" kind="crop" /><TrialArt :recipe="p.id" kind="dish" />
        </span>
        <strong>{{ heirlooms[p.id].name }}</strong>
        <span>{{ group.first.name }} → {{ p.next.name }}</span>
        <b v-if="p.known">已学会</b>
        <b v-else-if="p.locked" class="need">{{ p.plots }} 块田</b>
      </button>
    </div>
    <div class="town-inline neighbor" aria-live="polite">
      <TrialArt :recipe="choice" kind="guest" />
      <div>
        <h3>{{ story.dish }} <span>· {{ story.guest }}</span></h3>
        <p v-if="recipe" class="town-small">{{ recipe.day }} 在第 {{ recipe.plot }} 块田学会</p>
        <p v-else-if="choice === 'scallion' && second && !bed" class="town-small">稻子收好啦，下一茬想种什么？我想带两个葱香饭团上船。</p>
        <p v-else class="town-small">{{ story.hint }}</p>
        <RouterLink v-if="recipe" class="town-link" :to="{ path: '/town', query: { page: 'harvest', special: choice } }">
          {{ trial.featured === choice ? '去夜市看主打菜' : recipe.servedDay ? '去夜市换主打菜' : '去夜市招待' + story.guest }} ›
        </RouterLink>
      </div>
    </div>
    <template v-if="!active">
      <p v-if="trial.plot" class="town-small">牌在第 {{ trial.plot }} 块田。换地后，每块田都记得自己的上一茬，学过的种法也会保留。</p>
      <p v-else class="town-small">插牌后，在同一块田按顺序收获两茬。第二茬收获时有牌，就能学会这道菜。</p>
      <button type="button" class="town-cta" :disabled="store.blocked" @click="move(plot)">
        {{ trial.plot ? '把牌移到第 ' + plot + ' 块田' : '在第 ' + plot + ' 块田插上试种牌' }}
      </button>
      <button v-if="trial.plot" type="button" class="town-link" @click="emit('target', trial.plot)">返回第 {{ trial.plot }} 块田</button>
    </template>
    <template v-else>
      <template v-if="!bed">
        <button v-if="pair.locked" type="button" class="town-secondary" @click="emit('expand')">
          扩建至 {{ pair.plots }} 块田可试种 · 查看条件
        </button>
        <button v-else-if="seed.seeds" type="button" class="town-cta" :disabled="store.blocked"
          @click="store.submit('sow', { plot, crop: seed.id })">
          {{ previous && !second && trial.expanded ? '改种' : '种下' }}{{ seed.name }} · 约 {{ estimate }}后收
        </button>
        <button v-else type="button" class="town-cta" @click="emit('shop', seed.id, 1)">去商店补{{ seed.name }}种子</button>
      </template>
      <template v-else-if="bed.readyAt > now">
        <progress :value="now - bed.plantedAt" :max="bed.readyAt - bed.plantedAt || 1" :aria-label="crop(bed.crop).name + '生长进度'" />
        <p v-if="growing" class="town-small">这一茬是{{ heirlooms[growing].name }}，收获后按{{ crop(bed.crop).name }}入库。</p>
        <p v-else-if="bed.crop === group.id" class="town-small">收完{{ group.first.name }}再种{{ pair.next.name }}，收获时记得留着牌。</p>
        <p v-else class="town-small">田里种的是{{ crop(bed.crop).name }}。查看其他种法不会改变这一茬。</p>
        <button v-if="!bed.watered" type="button" class="town-cta" :disabled="store.blocked"
          @click="store.submit('water', { plot })">浇水 · 缩短 {{ farm.waterPercent }}%</button>
      </template>
      <button v-else-if="full" type="button" class="town-cta" @click="emit('warehouse')">仓库已满，先去整理</button>
      <button v-else type="button" class="town-cta" :disabled="store.blocked" @click="store.submit('harvest', { plot })">
        收获{{ growing ? heirlooms[growing].name + ' · ' + crop(bed.crop).name + '入库' : crop(bed.crop).name }}
      </button>
      <div class="town-row trial-footer">
        <small>{{ bed || pair.locked ? '点别的田地可以移牌' : seed.name + '种子 × ' + seed.seeds + ' · 每次用 1 份' }}</small>
        <button type="button" class="town-link" :disabled="store.blocked" @click="move(0)">收起试种牌</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.farm-trial { container-type: inline-size; gap: 9px; }
.plot-label { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
.paths .need { background: #855222; }
.trial-footer small { min-width: 0; }
.trial-footer button { flex: none; }
.trial-heading h2 { margin-top: 3px; font-size: 22px; }
.trial-heading select {
  font: inherit; font-size: 14px; font-weight: 700; min-height: 44px; max-width: 52%;
  color: var(--town-green); background-color: var(--town-plain); border: 1px solid var(--town-line); border-radius: 10px;
}
.trial-heading select:focus-visible { outline: 3px solid #219e8b; outline-offset: 2px; }
.rotation { min-height: 29px; font-size: 13px; color: var(--town-muted); gap: 6px; flex-wrap: wrap; }
.rotation .town-inline { gap: 4px; }
.rotation .farm-art { width: 28px; }
.rotation > :last-child { color: var(--town-green); font-weight: 700; }
.paths { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.paths button {
  position: relative; display: grid; justify-items: center; gap: 2px; padding: 7px 2px 9px;
  background: var(--town-plain); border-radius: 13px; border: 1px solid var(--town-line); font-size: 13px;
}
.paths button:hover, .paths button[aria-pressed=true] { border-color: var(--town-green); color: var(--town-green); }
.paths button[aria-pressed=true] { background: var(--town-tint); box-shadow: inset 0 0 0 1px currentColor; }
.paths strong { font: 900 17px/1.3 var(--town-title); }
.paths b {
  position: absolute; top: 5px; right: 5px; font-size: 11px; background: #1d6755;
  color: #fff9e3; padding: 2px 5px; border-radius: 6px;
}
.illustration { display: flex; align-items: end; justify-content: center; min-height: 60px; }
.illustration .trial-art { width: min(21cqw, 76px); }
.illustration .dish { width: min(18cqw, 65px); margin-left: -6cqw; }
.neighbor { min-height: 78px; gap: 10px; }
.neighbor .guest { width: min(22cqw, 82px); }
.neighbor h3 { font-size: 16px; margin-bottom: 3px; }
.neighbor h3 span { font-size: 13px; font-family: inherit; color: var(--town-amber); white-space: nowrap; }
.neighbor a { display: inline-flex; align-items: center; font-size: 14px; min-height: 36px; }
.farm-trial button.town-link { min-height: 36px; font-size: 14px; }
@container (max-width: 310px) {
  .trial-heading h2 { font-size: 19px; }
  .trial-heading select { font-size: 13px; }
  .rotation .farm-art { display: none; }
  .neighbor { gap: 6px; }
}
@media (pointer: coarse) {
  .farm-trial :is(button.town-link, select, a) { min-height: 44px; }
}
</style>
