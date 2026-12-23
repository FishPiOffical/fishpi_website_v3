<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { cultivationImage } from '@/utils/cultivationImages'
import { useCultivationStore } from '@/stores/cultivation'
import { useTownStore } from '@/stores/town'
import type { CultivationInput } from '@/api/v3-cultivation'
import { valleyRoutes, type Town, type ValleyRoute } from '@/api/v3-town'
import { remaining } from '@/components/farm/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import { hasPage, routes, type TownPanel } from './town'

type Trip = Extract<CultivationInput, { action: 'trip-go' | 'garden-gather' | 'garden-plant' | 'garden-harvest' }>
const props = defineProps<{ state: Town; now: number; paused?: boolean }>()
const emit = defineEmits<{ open: [panel: TownPanel] }>()
const path = defineModel<ValleyRoute>('path', { required: true })
const town = useTownStore()
const game = useCultivationStore()
const mountain = computed(() => props.state.mountain)
const plot = computed(() => mountain.value?.plot)
const page = computed(() => mountain.value?.pages.find(item => item.route === path.value))
const station = computed(() => ({ path: '/cultivation', query: { tab: 'station', route: path.value, region: '0', from: 'town', trail: path.value } }))
const busy = ref(false)
const note = ref('')
const locked = computed(() => busy.value || game.busy || game.loading || !!game.pending || town.blocked)
let active = true
onBeforeUnmount(() => { active = false })

// 只有本人点击出游或种植时才进入原玩法，沿用原账号、原命令与原核单流程。
async function run(input: Trip) {
  if (locked.value) return
  const owner = town.identity
  const current = () => active && !props.paused && town.identity === owner
  busy.value = true
  note.value = ''
  try {
    if (!game.state || game.readError || input.action === 'garden-harvest') await game.load()
    if (!current() || game.readError || game.pending || !game.state) return
    const oldPlot = game.state.journey.plot
    if (input.action === 'garden-harvest' && (!oldPlot || oldPlot.region !== 0 || oldPlot.readyAt !== plot.value?.readyAt)) {
      note.value = '灵圃已经变化，已重新查看。'
    } else if (input.action !== 'trip-go' || !game.state.journey.pages.some(p => p.region === 0 && p.route === input.route)) {
      await game.submit(input)
      if (current()) note.value = game.message
    }
    if (!game.pending && town.identity === owner) await town.reload()
  } finally {
    busy.value = false
  }
}
async function reread() {
  const owner = town.identity
  await game.load()
  if (active && town.identity === owner) await town.reload()
}
</script>

<template>
  <div class="town-row"><h2>青竹谷</h2><small>首游画页 {{ mountain?.pages.length ?? 0 }} / 3</small></div>
  <div v-if="game.pending && !game.busy" role="alert" class="town-col">
    还有一次修仙操作需要核对。
    <RouterLink class="town-secondary" :to="station">到灵宠修仙核对</RouterLink>
  </div>
  <div v-else-if="game.readError" class="town-col" role="alert">
    {{ game.readError }}<button type="button" class="town-secondary" :disabled="game.loading" @click="reread">重新读取灵圃</button>
  </div>
  <div class="town-picks" role="group" aria-label="选择山路">
    <button v-for="id in valleyRoutes" :key="id" type="button" :disabled="busy" :aria-pressed="path === id" @click="path = id; note = ''">
      <img :src="cultivationImage('page-0-' + id + '.webp')" alt="" />{{ routes[id].name }}
      <PetIcon v-if="hasPage(state, id)" name="check" />
    </button>
  </div>
  <p>{{ page?.story ?? routes[path].hint + '，带回「' + routes[path].sound + '」的画页。' }}</p>
  <button v-if="page" type="button" class="town-secondary" @click="emit('open', 'book')">查看画页与风铃</button>
  <RouterLink v-else-if="path === 'cart' && !state.parking" class="town-secondary" to="/parking?from=town&back=valley&trail=cart">先去开通车库</RouterLink>
  <RouterLink v-else-if="path === 'pet' && !state.pet" class="town-secondary" to="/pets?from=town&back=valley&trail=pet">先去免费领养</RouterLink>
  <button v-else type="button" class="town-cta" :disabled="locked" @click="run({ action: 'trip-go', region: 0, route: path })">
    {{ routes[path].name }} · 出发
  </button>
  <RouterLink :to="station" class="town-row town-link">去山海驿站邀请搭子或应邀 <PetIcon name="chevron" /></RouterLink>
  <div class="town-inline town-line town-relic">
    <img :src="cultivationImage((mountain?.dye || plot?.region === 0 ? 'flower' : 'seed') + '-0.webp')" alt="" />
    <div class="town-col">
      <h3>灵圃 · 霜竹</h3>
      <small v-if="mountain?.dye">已掌握青竹霜，可以反复染绳。</small>
      <small v-else-if="plot?.region === 0">{{ now >= plot.readyAt ? '染方已成熟，可以收取。' : remaining(plot.readyAt - now) + '后成熟，离线也能生长。' }}</small>
      <small v-else-if="plot">灵圃已有其他染种，先回洞府查看。</small>
      <small v-else>用一份染种，培育 8 小时。灵圃与农场各有自己的地。</small>
    </div>
  </div>
  <template v-if="!mountain?.dye">
    <button v-if="plot?.region === 0" type="button" class="town-secondary" :disabled="locked || plot.readyAt > now" @click="run({ action: 'garden-harvest' })">收取青竹霜</button>
    <RouterLink v-else-if="plot" class="town-secondary" to="/cultivation?from=town">回洞府照看灵圃</RouterLink>
    <button v-else-if="mountain?.hasSeed" type="button" class="town-secondary" :disabled="locked" @click="run({ action: 'garden-plant', region: 0 })">种下霜竹</button>
    <RouterLink v-else-if="mountain && !mountain.inValley" class="town-secondary" to="/cultivation?from=town&tab=valley">去大地图回青竹谷采种</RouterLink>
    <button v-else type="button" class="town-secondary" :disabled="locked" @click="run({ action: 'garden-gather', region: 0 })">采一份霜竹染种</button>
  </template>
  <small v-if="!mountain">首次进山会开启灵宠修仙存档，步行和采种都免费。</small>
  <p v-if="note && note !== page?.story" role="status" class="town-kicker">{{ note }}</p>
</template>
