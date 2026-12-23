<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useFarmStore } from '@/stores/farm'
import type { Farm, CropId } from '@/api/v3-farm'
import { supperRoutes, type FarmMix, type SeedCounts, type SupperRoute } from '@/api/v3-farm-mix'
import FarmArt from './FarmArt.vue'
import FarmMixEditor from './FarmMixEditor.vue'
import SupperLetter from './SupperLetter.vue'
import SupperArt from './SupperArt.vue'
import { remaining, tasks } from './farm'
import { describe } from './mix'
import { stalls } from './supper'

const props = defineProps<{ farm: Farm; mix: FarmMix; now: number }>()
const choice = defineModel<SupperRoute>('choice')
const draft = defineModel<SeedCounts>({ required: true })
const emit = defineEmits<{ shop: [id: CropId, quantity: number]; warehouse: [] }>()
const store = useFarmStore()
const supper = computed(() => props.mix.supper)
const journey = computed(() => supper.value.journey)
const route = computed(() => journey.value?.route ?? choice.value)
const pending = computed(() => journey.value?.pending)
const shown = computed(() => supper.value.display)
const shownMenu = computed(() => shown.value && supper.value.opened[shown.value])
const selected = ref<number>()
const ready = computed(() => tasks(props.farm, props.now).harvest)
const crops = computed(() => pending.value?.plots.flatMap(id => {
  const bed = props.farm.beds[id - 1]
  const crop = props.farm.crops.find(c => c.id === bed?.crop)
  return bed && crop ? [{ id, crop, left: bed.readyAt - props.now }] : []
}) ?? [])

function choose(id?: SupperRoute) {
  choice.value = id
  draft.value = {}
  selected.value = undefined
}
function stop() {
  if (!journey.value) return choose()
  void store.submit('supper-stop', { route: journey.value.route }, {
    title: '结束本次筹备', message: '这次的三茬进度会清空，已经开张的菜单和布置会保留。田里的作物照常生长，已播的种子不会退回。',
  })
}
function open() {
  const id = journey.value?.route
  const round = selected.value
  const counts = round && journey.value?.rounds[round - 1]
  if (!id || !round || !counts) return
  const replace = supper.value.opened[id] ? '将替换这条路线原来的招牌菜。' : ''
  void store.submit('supper-open', { route: id, round }, {
    title: '确认开张', message: '用第 ' + round + ' 茬「' + describe(props.farm.crops, counts)
      + '」在渡口摆好' + stalls[id].name + '。' + replace + '收成和游园币都会保留。',
  })
}
</script>

<template>
  <section class="town-col farm-supper" aria-label="渡口开饭">
    <template v-if="!route">
      <template v-if="shown && shownMenu">
        <SupperLetter :menu="shownMenu" :route="shown">
          <small>招牌菜 · {{ describe(farm.crops, shownMenu.counts) }}</small>
        </SupperLetter>
        <RouterLink to="/town?page=pond" class="town-cta">去渡口看看</RouterLink>
        <template v-for="id in supperRoutes" :key="id">
          <button v-if="supper.opened[id] && shown !== id" type="button" class="town-secondary" :disabled="store.blocked"
            @click="store.submit('supper-show', { route: id })">换成{{ stalls[id].name }}</button>
        </template>
      </template>
      <div class="supper-intro" :class="{ 'town-line': shown }">
        <span class="town-kicker">摆渡人的口信</span>
        <h2>{{ shown ? '下一桌，招待谁？' : '今晚招待谁？' }}</h2>
        <p>六块田，种三茬。收齐后挑一份菜单，在渡口留下自己的招牌。</p>
      </div>
      <button v-for="id in supperRoutes" :key="id" type="button" class="supper-choice" :disabled="store.blocked" @click="choose(id)">
        <SupperArt :route="id" />
        <span>
          <strong>{{ stalls[id].name }}<em v-if="supper.opened[id]">再开一回</em></strong>
          <small>{{ stalls[id].note }}</small>
        </span>
      </button>
      <small>只用普通种子，客人会等你。种下第一茬才开始筹备，收成归你，开张不收菜、不发币。</small>
    </template>
    <template v-else>
      <div class="town-row supper-header">
        <SupperArt :route="route" />
        <div>
          <span class="town-kicker">{{ journey?.rounds.length === 3 ? '准备开张' : '第 ' + ((journey?.rounds.length ?? 0) + 1) + ' 茬 / 3' }}</span>
          <h3>{{ stalls[route].name }}</h3>
        </div>
        <button type="button" :disabled="store.blocked" @click="stop">{{ journey ? '结束筹备' : '换一桌' }}</button>
      </div>
      <template v-if="pending">
        <h3>这一茬已收 {{ 6 - pending.plots.length }} / 6 块</h3>
        <progress :value="6 - pending.plots.length" max="6" aria-label="本茬已收地块"></progress>
        <p class="town-small">{{ describe(farm.crops, pending.counts) }}</p>
        <p v-if="pending.changed" role="alert">这茬有地块已经变动，请结束本次筹备后重选。现有作物会保留。</p>
        <template v-else>
          <div class="supper-beds">
            <div v-for="item in crops" :key="item.id" class="town-row">
              <span class="town-inline"><FarmArt :name="item.crop.id" />{{ item.id }} 号 · {{ item.crop.name }}</span>
              <small v-if="item.left > 0">{{ remaining(item.left) }}</small>
              <button v-else type="button" class="town-link" :aria-label="'收获第 ' + item.id + ' 块地'"
                :disabled="store.blocked || farm.used >= farm.tier.capacity" @click="store.submit('harvest', { plot: item.id })">收获</button>
            </div>
          </div>
          <button v-if="ready && ready + farm.used > farm.tier.capacity" type="button" class="town-secondary" @click="emit('warehouse')">空间不足，去整理仓库</button>
          <button v-else-if="ready" type="button" class="town-cta" :disabled="store.blocked" @click="store.submit('harvest', { plot: 0 })">
            收获全场成熟作物 · {{ ready }} 块
          </button>
          <p class="town-small">这六块可以分次收，成熟后不会枯萎。已收的田可另种，全部收齐后这份种法会自动记下。</p>
        </template>
      </template>
      <template v-else-if="journey?.rounds.length === 3">
        <fieldset class="supper-menus" :disabled="store.blocked">
          <legend>哪一茬做招牌菜？</legend>
          <label v-for="(recipe, i) in journey.rounds" :key="i">
            <input v-model="selected" type="radio" name="supper-menu" :value="i + 1" />
            <span><strong>第 {{ i + 1 }} 茬</strong><small>{{ describe(farm.crops, recipe) }}</small></span>
          </label>
        </fieldset>
        <button type="button" class="town-cta" :disabled="store.blocked || !selected" @click="open">在渡口开张</button>
        <small>用收过的种法招待客人，仓库和游园币不变。</small>
      </template>
      <FarmMixEditor v-else v-model="draft" :farm="farm" :mix="mix" :now="now" :route="route"
        @shop="(id, n) => emit('shop', id, n)" />
    </template>
  </section>
</template>

<style scoped>
.supper-intro h2 { margin-block: 5px 10px; }
.supper-intro p { line-height: 1.8; }
.supper-choice {
  display: flex; align-items: center; gap: 11px; border: 1px solid var(--town-line); border-radius: 13px;
  padding: 12px 10px; background: var(--town-plain); text-align: left;
}
.supper-choice .supper-art { width: min(33%, 100px); }
.supper-choice:hover:not(:disabled), .supper-menus label:has(:checked) { background: var(--town-tint); border-color: var(--town-green); }
.supper-choice strong { font: 900 18px/1.6 var(--town-title); }
.supper-choice em { font: 600 12px/1.5 sans-serif; color: var(--town-green); margin-left: 6px; }
.supper-choice small, .supper-menus small { display: block; }
.supper-header .supper-art { width: 49px; }
.supper-header button { color: var(--town-muted); font-size: 13px; margin-left: auto; min-height: 44px; }
.supper-beds .farm-art { width: 34px; }
.supper-beds .town-row { min-height: 47px; border-bottom: 1px dashed var(--town-line); }
.supper-beds button { min-height: 44px; min-width: 44px; }
.supper-menus { padding: 0; border: 0; min-width: 0; margin: 0; }
.supper-menus legend { padding: 0; font-weight: 700; }
.supper-menus label {
  display: flex; align-items: center; gap: 10px; padding: 11px; border: 1px solid var(--town-line);
  background: var(--town-plain); border-radius: 11px; margin-top: 9px; cursor: pointer;
}
.supper-menus input { accent-color: var(--town-green); }
</style>
