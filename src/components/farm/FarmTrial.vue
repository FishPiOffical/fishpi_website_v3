<script setup lang="ts">
import { computed, watch } from 'vue'
import type { CropId, Farm } from '@/api/v3-farm'
import { trialCrops, type FarmTrial, type TrialCrop } from '@/api/v3-farm-trial'
import { useFarmStore } from '@/stores/farm'
import { remaining } from './farm'
import { maturity } from './mix'
import { heirlooms, trialResult } from './trial'
import FarmArt from './FarmArt.vue'
import TrialArt from './TrialArt.vue'

const props = defineProps<{ farm: Farm; trial: FarmTrial; now: number; plot: number }>()
const emit = defineEmits<{ target: [plot: number]; shop: [id: CropId, quantity: number]; warehouse: [] }>()
const store = useFarmStore()
const active = computed(() => props.trial.plot === props.plot)
const bed = computed(() => props.farm.beds[props.plot - 1])
const previous = computed(() => props.trial.previous[props.plot - 1])
const growing = computed(() => trialResult(previous.value, bed.value?.crop))
// 补种、整理仓库期间在本次手记里保留选择。未选择时，水稻后优先推荐还没学会的搭配。
const picked = defineModel<TrialCrop>('choice')
const choice = computed(() => {
  const next = previous.value === 'rice' && trialCrops.find(id => !props.trial.recipes.some(r => r.crop === id))
  return picked.value ?? growing.value ?? (next || props.trial.recipes.at(-1)?.crop || 'scallion')
})
const story = computed(() => heirlooms[choice.value])
const recipe = computed(() => props.trial.recipes.find(r => r.crop === choice.value))
const crop = (id: CropId) => props.farm.crops.find(c => c.id === id)!
const seed = computed(() => crop(previous.value === 'rice' ? choice.value : 'rice'))
const last = computed(() => previous.value ? crop(previous.value).name : '暂无记录')
const estimate = computed(() => remaining(maturity(props.farm, seed.value.minutes, props.now)))
const full = computed(() => props.farm.used >= props.farm.tier.capacity)

watch([() => props.plot, () => props.trial.recipes.length], () => { picked.value = undefined })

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
        <span class="town-kicker">作物传承 · {{ trial.recipes.length }} / {{ trialCrops.length }}</span>
        <h2>{{ active ? '试验田' : trial.plot ? '移动试种牌' : '选一块试验田' }}</h2>
      </div>
      <select aria-label="选择试验田" :value="plot" :disabled="store.busy || store.confirming"
        @change="emit('target', Number(($event.target as HTMLSelectElement).value))">
        <option v-for="(_, index) in farm.beds" :key="index" :value="index + 1">
          第 {{ index + 1 }} 块{{ trial.plot === index + 1 ? ' · 有牌' : '田' }}
        </option>
      </select>
    </div>
    <div class="town-row rotation">
      <span class="town-inline"><FarmArt v-if="previous" :name="previous" />上茬 · {{ last }}</span>
      <span v-if="bed" class="town-inline"><FarmArt :name="bed.crop" />{{ crop(bed.crop).name }} · {{ remaining(bed.readyAt - now) }}</span>
      <span v-else>{{ previous === 'rice' ? '接着选一种搭配' : '先收一茬水稻' }}</span>
    </div>
    <div class="paths" role="group" aria-label="查看传承种法">
      <button v-for="id in trialCrops" :key="id" type="button" :aria-pressed="choice === id" @click="picked = id">
        <span class="illustration">
          <TrialArt :crop="id" kind="crop" /><TrialArt :crop="id" kind="dish" />
        </span>
        <strong>{{ heirlooms[id].name }}</strong>
        <span>水稻 → {{ crop(id).name }}</span>
        <b v-if="trial.recipes.some(r => r.crop === id)">已学会</b>
      </button>
    </div>
    <div class="town-inline neighbor" aria-live="polite">
      <TrialArt :crop="choice" kind="guest" />
      <div>
        <h3>{{ story.dish }} <span>· {{ story.guest }}</span></h3>
        <p v-if="recipe" class="town-small">{{ recipe.day }} 在第 {{ recipe.plot }} 块田学会</p>
        <p v-else-if="choice === 'scallion' && previous === 'rice' && !bed" class="town-small">稻子收好啦，下一茬想种什么？我想带两个葱香饭团上船。</p>
        <p v-else class="town-small">{{ story.hint }}</p>
        <RouterLink v-if="recipe" class="town-link" :to="{ path: '/town', query: { page: 'harvest', special: choice } }">
          {{ trial.featured === choice ? '去夜市看主打菜' : recipe.servedDay ? '去夜市换主打菜' : '去夜市招待' + story.guest }} ›
        </RouterLink>
      </div>
    </div>
    <template v-if="!active">
      <p class="town-small" v-if="trial.plot">牌在第 {{ trial.plot }} 块田。换地后，每块田都记得自己的上一茬，学过的种法也会保留。</p>
      <p class="town-small" v-else>插牌后，在同一块田先收水稻，再收小葱或番茄。收获时牌还在，就能学会一道菜。</p>
      <button type="button" class="town-cta" :disabled="store.blocked" @click="move(plot)">
        {{ trial.plot ? '把牌移到第 ' + plot + ' 块田' : '在第 ' + plot + ' 块田插上试种牌' }}
      </button>
      <button v-if="trial.plot" type="button" class="town-link" @click="emit('target', trial.plot)">返回第 {{ trial.plot }} 块田</button>
    </template>
    <template v-else>
      <template v-if="!bed">
        <button v-if="seed.seeds" type="button" class="town-cta" :disabled="store.blocked"
          @click="store.submit('sow', { plot, crop: seed.id })">种下{{ seed.name }} · 约 {{ estimate }}后收</button>
        <button v-else type="button" class="town-cta" @click="emit('shop', seed.id, 1)">去商店补{{ seed.name }}种子</button>
      </template>
      <template v-else-if="bed.readyAt > now">
        <progress :value="now - bed.plantedAt" :max="bed.readyAt - bed.plantedAt || 1" :aria-label="crop(bed.crop).name + '生长进度'" />
        <p class="town-small">{{ growing ? '这一茬是' + heirlooms[growing].name + '，收获后按' + crop(bed.crop).name + '入库。'
          : bed.crop === 'rice' ? '水稻收完，再种小葱或番茄就能学会种法。' : '这一茬照常收获，下一茬再从水稻开始。' }}</p>
        <button v-if="!bed.watered" type="button" class="town-cta" :disabled="store.blocked"
          @click="store.submit('water', { plot })">浇水 · 缩短 {{ farm.waterPercent }}%</button>
      </template>
      <button v-else-if="full" type="button" class="town-cta" @click="emit('warehouse')">仓库已满，先去整理</button>
      <button v-else type="button" class="town-cta" :disabled="store.blocked" @click="store.submit('harvest', { plot })">
        收获{{ growing ? heirlooms[growing].name + ' · ' + crop(bed.crop).name + '入库' : crop(bed.crop).name }}
      </button>
      <div class="town-row trial-footer">
        <small>{{ bed ? '点别的田地可以移牌' : seed.name + '种子 × ' + seed.seeds + ' · 每次用 1 份' }}</small>
        <button type="button" class="town-link" :disabled="store.blocked" @click="move(0)">收起试种牌</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.farm-trial { container-type: inline-size; gap: 12px; }
.trial-heading h2 { margin-top: 3px; font-size: 22px; }
.trial-heading select {
  font: inherit; font-size: 14px; font-weight: 700; min-height: 42px; max-width: 49%; padding: 4px 7px;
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
.illustration .trial-art { width: min(22cqw, 80px); }
.illustration .dish { width: min(19cqw, 70px); margin-left: -6cqw; }
.neighbor { min-height: 84px; gap: 10px; }
.neighbor .guest { width: min(24cqw, 88px); }
.neighbor h3 { font-size: 17px; margin-bottom: 3px; }
.neighbor h3 span { font-size: 13px; font-family: inherit; color: var(--town-amber); }
.neighbor a { display: inline-flex; align-items: center; font-size: 14px; min-height: 36px; }
.farm-trial button.town-link { min-height: 36px; font-size: 14px; }
@container (max-width: 310px) {
  .trial-heading h2 { font-size: 19px; }
  .trial-heading select { font-size: 13px; padding-inline: 3px; }
  .rotation .farm-art { display: none; }
  .neighbor { gap: 6px; }
}
@media (pointer: coarse) {
  .farm-trial :is(button.town-link, select, a) { min-height: 44px; }
}
</style>
