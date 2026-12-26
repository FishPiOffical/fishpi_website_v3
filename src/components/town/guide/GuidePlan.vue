<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { valleyRoutes, type Town, type TownStop, type ValleyRoute } from '@/api/v3-town'
import type { Guide, GuideStops } from '@/api/v3-town-guide'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { routes } from '../town'
import { places } from '../walk/guide'
import { names, suggestions, walks, walkType } from './itinerary'
import GuideMap from './GuideMap.vue'
import GuidePicture from './GuidePicture.vue'

const props = defineProps<{ guide: Guide; state: Town; night: boolean }>()
defineEmits<{ light: [] }>()
const game = useTownStore()
const choices = computed(() => props.state.mountain?.pages.map(p => p.route) ?? [])
const borrowed = computed(() => !choices.value.length)
const available = computed(() => borrowed.value ? valleyRoutes : choices.value)
const page = ref<ValleyRoute>(available.value[0]!)
const path = ref<TownStop[]>([])
const ideas = computed(() => suggestions(props.guide.done))
const full = computed(() => path.value.length === 3)
const seen = computed(() => props.guide.done.some(route => route.join('/') === path.value.join('/')))
const kind = computed(() => full.value ? walkType(path.value) : -1)
const origin = computed(() => borrowed.value ? '街坊样本' : '我的画页')
watch(available, pages => { if (!pages.includes(page.value)) page.value = pages[0]! })
function select(stop: TownStop) {
  if (game.blocked) return
  const index = path.value.indexOf(stop)
  if (index >= 0) path.value.splice(index, 1)
  else if (!full.value) path.value.push(stop)
}
function suggest(index: number) {
  if (game.blocked) return
  const { options } = ideas.value[index]!
  const previous = options.findIndex(stops => stops.join('/') === path.value.join('/'))
  path.value = [...options[(previous + 1) % options.length]!]
}
function prepare(stops: GuideStops, previous?: ValleyRoute) {
  path.value = [...stops]
  page.value = previous && available.value.includes(previous) ? previous : available.value[0]!
}
function start() {
  const [a, b, c] = path.value
  if (game.blocked || !a || !b || !c || !available.value.includes(page.value)) return
  void game.submit('guide-start', { stops: [a, b, c], page: page.value, borrowed: borrowed.value })
}
defineExpose({ prepare })
</script>

<template>
  <div class="guide-main guide-planning">
    <div class="guide-scene">
      <GuideMap :stops="path" :night="night" :locked="game.blocked" @select="select" />
      <div class="guide-routes" role="group" aria-label="推荐路线，优先选没走过的，再点可换一条">
        <button v-for="(idea, index) in ideas" :key="idea.label" type="button" :disabled="game.blocked"
          :class="{ current: kind === index }" :title="idea.label + '，再点换一条路线'" @click="suggest(index)">
          <span>{{ idea.label }}</span><small>{{ idea.count }} / {{ idea.total }}</small>
        </button>
        <button class="guide-light" type="button" :aria-label="night ? '看白天' : '看夜景'" @click="$emit('light')">
          <PetIcon :name="night ? 'wake' : 'rest'" />
        </button>
      </div>
    </div>
    <aside class="guide-sheet">
      <div>
        <p class="guide-kicker">第三年 · 夏</p>
        <h2>带街坊去兜风</h2>
        <p class="guide-copy">点三个路牌，或用图下的推荐。再点推荐能换路线。</p>
      </div>
      <section aria-label="三站顺序">
        <div class="guide-subhead">
          <h3>沿途三站</h3>
          <button type="button" class="guide-link" :disabled="path.length < 2 || game.blocked" @click="path.reverse()">
            <PetIcon name="refresh" />倒过来走
          </button>
        </div>
        <div class="guide-thirds guide-order" aria-live="polite">
          <template v-for="n in 3" :key="n">
            <button v-if="path[n - 1]" type="button" :aria-label="'移除第' + n + '站' + places[path[n - 1]!].name"
              :disabled="game.blocked" @click="select(path[n - 1]!)">
              <b>{{ n }}</b>{{ names[path[n - 1]!] }}<PetIcon name="close" />
            </button>
            <span v-else><b>{{ n }}</b>待选</span>
          </template>
        </div>
      </section>
      <section aria-label="青竹谷画页">
        <div class="guide-subhead"><h3>带上青竹谷画页</h3><small>{{ origin }}</small></div>
        <div class="guide-thirds guide-pages">
          <button v-for="id in available" :key="id" type="button" :disabled="game.blocked" :aria-pressed="page === id"
            :aria-label="origin + '，' + routes[id].name" @click="page = id">
            <GuidePicture :page="id" />
            <span>{{ routes[id].name }}</span>
            <PetIcon v-if="page === id" name="check" />
          </button>
          <p v-if="available.length === 1">用你在青竹谷留下的画页，去找沿途的三处细节。</p>
        </div>
        <p v-if="borrowed" class="guide-note">先借一张街坊的画页，不计入收藏。</p>
      </section>
      <div class="guide-controls">
        <button class="town-cta" type="button" :disabled="game.blocked || !full" @click="start">
          <template v-if="!full">还差 {{ 3 - path.length }} 站</template>
          <template v-else>{{ seen ? '重走' : '出发' }} · {{ walks[kind] }}<PetIcon name="chevron" /></template>
        </button>
        <p class="guide-note">收下画签就会保存，沿途不盖章。</p>
      </div>
    </aside>
  </div>
</template>
