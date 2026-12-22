<script setup lang="ts">
import { computed } from 'vue'
import { valleyRoutes, type Town, type ValleyRoute } from '@/api/v3-town'
import { useTownStore } from '@/stores/town'
import { cultivationImage } from '@/utils/cultivationImages'
import { gameScene } from '@/utils/parkGameArt'
import { canHang, hasPage, hasThread, menu, routes, type TownPanel } from './town'
import TownArt from './TownArt.vue'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{ state: Town }>()
const emit = defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const path = defineModel<ValleyRoute>('path', { required: true })
const page = computed(() => props.state.mountain?.pages.find(item => item.route === path.value))
const ready = computed(() => canHang(props.state, path.value))
const hanging = computed(() => props.state.tune === path.value)
const missing = computed(() => !hasPage(props.state, path.value) ? '去青竹谷收画页' : !props.state.mountain?.dye ? '去灵圃种霜竹' : '去夜市取风铃线')
function chime() {
  if (ready.value) void game.submit('chime', { route: hanging.value ? '' : path.value })
}
</script>

<template>
  <div class="town-row"><h2>窗前的风铃</h2><small>音色 {{ state.souvenirs.length }} / 3</small></div>
  <div class="town-picks" role="group" aria-label="风铃音色">
    <button v-for="id in valleyRoutes" :key="id" type="button" :aria-pressed="path === id" @click="path = id">
      <img :src="cultivationImage('page-0-' + id + '.webp')" alt="" />{{ routes[id].sound }}
      <PetIcon v-if="state.souvenirs.includes(id)" name="check" />
    </button>
  </div>
  <div class="town-inline town-relic">
    <img v-if="state.pet?.forestChime" :src="gameScene('chime')" alt="" />
    <TownArt v-else name="chime" />
    <div class="town-col">
      <strong>{{ state.pet?.forestChime ? '森林风铃' : '竹片风铃' }} · {{ routes[path].sound }}</strong>
      <small>{{ routes[path].name }}　{{ state.mountain?.dye ? '青竹霜' : '缺青竹霜' }}　{{ hasThread(state) ? '风铃线' : '缺风铃线' }}</small>
    </div>
  </div>
  <div v-if="page" class="town-col">
    <p>{{ page.story }}</p>
    <small v-if="page.hostName">{{ page.hostName }} 与 {{ page.guestName }} 同游</small>
    <small v-if="page.petName || page.carName">{{ page.petName || page.carName }} · 首游留影</small>
  </div>
  <small v-else>这张画页还空着。{{ routes[path].hint }}，把沿途的声音带回家。</small>
  <button v-if="ready" type="button" class="town-cta" :disabled="game.blocked" @click="chime">
    {{ hanging ? '收起这段声音' : '挂上' + routes[path].sound }}
  </button>
  <button v-else type="button" class="town-cta" @click="emit('open', !page || !state.mountain?.dye ? 'valley' : 'market')">{{ missing }}</button>
  <small v-if="state.tune">窗前正在响的是「{{ routes[state.tune].sound }}」。点一下风铃就能听见。</small>
  <button v-if="state.album !== undefined" type="button" class="town-row town-line town-link" @click="emit('open', 'album')">
    <span class="town-inline"><PetIcon name="course" />冬日画册</span>
    <small>{{ state.album ? '第 ' + state.album.edition + ' 版 · ' + state.album.day : '挑选回忆，装订第一版' }}</small>
  </button>
  <div class="town-row town-line">
    <span class="town-inline"><TownArt name="pinwheel" />纸风车</span>
    <button type="button" class="town-secondary" :disabled="game.blocked"
      @click="game.submit('pinwheel', { place: !state.pinwheel })">{{ state.pinwheel ? '收起风车' : '免费摆放' }}</button>
  </div>
  <div class="town-col town-line">
    <div class="town-row"><b>摊边菜谱</b><button type="button" class="town-link" @click="emit('open', 'market')">去夜市</button></div>
    <small v-if="!hasThread(state)">做一碗鱼丸，摊主会送你风铃线。</small>
    <div v-for="r in state.market.recipes" :key="r.dish" class="town-row">
      <strong>{{ menu[r.dish].name }}</strong><small>{{ r.runnerName }} × {{ r.cookName }} · {{ r.stars }} 星</small>
    </div>
    <div v-for="id in state.recipes" :key="'own-' + id" class="town-row">
      <strong>{{ menu[id].name }}</strong><small>独自掌勺</small>
    </div>
    <button v-if="state.harvest" type="button" class="town-row town-link" @click="emit('open', 'harvest')">
      丰收夜市<small>食谱 {{ state.harvest.pages.length }} / 12 · 摊旗 {{ state.harvest.banners.length }} / 4</small>
    </button>
    <RouterLink v-if="state.pet" class="town-link" :to="{ path: '/pets', query: { from: 'town', back: 'book', trail: path }, hash: '#pet-courtyard' }">布置宠物小院</RouterLink>
  </div>
</template>
