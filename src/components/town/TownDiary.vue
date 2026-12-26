<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import { gameScene } from '@/utils/parkGameArt'
import { computed, ref } from 'vue'
import { cultivationImage } from '@/utils/cultivationImages'
import PetIcon from '@/components/pets/PetIcon.vue'
import { useTownPond } from '@/stores/townPond'
import PondArt from './pond/PondArt.vue'
import PostMark from './post/PostMark.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import TownFixture from './TownFixture.vue'
import TownArt from './TownArt.vue'
import type { PondPage } from './pond/pond'
import type { Town, ValleyRoute } from '@/api/v3-town'
import { guestReady } from '@/api/v3-town-harvest'
import { returnNote } from './flower/fair'
import { remaining } from '@/components/farm/farm'
import { dayNotes, hasThread, nextTask, routes, type TownPanel } from './town'

const props = defineProps<{ state: Town; now: number; path: ValleyRoute }>()
const emit = defineEmits<{ open: [panel: TownPanel, initial?: PondPage | 'tables'] }>()
const pond = useTownPond()
const expanded = ref(false)
const resume = computed<{ page: TownPanel; name: string } | undefined>(() => {
  const s = props.state
  if (s.fair?.active) return { page: 'flower', name: '渡口花市' }
  if (s.host?.active) return { page: 'host', name: '一日东家' }
  if (s.guide?.active) return { page: 'guide', name: '小镇导游' }
  if (s.post?.active) return { page: 'post', name: '两岸通邮' }
  if (s.shift?.active) return { page: 'shift', name: '换班掌勺' }
  if (s.window?.active) return { page: 'window', name: '窗前小展' }
  return undefined
})
const pondTitle = computed(() => {
  if (pond.pending) return '核对操作'
  if (pond.error) return '重试池塘'
  if (pond.state?.draft?.offer) return '查看灯笺'
  if (pond.state?.draft) return '查看灯船'
  return pond.state?.lamps.length ? '我的池塘' : '池塘来信'
})
const ready = computed(() => guestReady(props.state.harvest, props.now))
const tables = computed(() => props.state.harvest?.tables)
const tableNote = computed(() => {
  const seat = tables.value?.active
  if (!seat) return tables.value?.memories.length ? '再摆一席' : '去接单'
  return seat.orders.length ? '接着上菜' : seat.harvest.length === 6 ? '去开席' : '已收 ' + seat.harvest.length + '/6'
})
const next = computed(() => nextTask(props.state, props.now))
const farmLink = computed(() => props.state.farm?.space === 0 ? '/farm?from=town&tab=warehouse' : '/farm?from=town')
const today = computed(() => dayNotes(props.state, props.now))
const entry = computed(() => {
  const s = props.state
  const m = s.mountain
  const plot = m?.plot
  const tone = s.tune || m?.pages[0]?.route
  return [
    { name: '游青竹谷，收一张画页', panel: 'valley', done: !!m?.pages.length, hint: tone ? routes[tone].name : '选路线' },
    { name: '种下霜竹，收青竹霜', panel: 'valley', done: !!m?.dye, hint: m?.dye ? '已掌握'
      : plot ? plot.region !== 0 ? '灵圃已占用' : remaining(plot.readyAt - props.now) : m?.hasSeed ? '待播种' : '采染种' },
    { name: '夜市掌勺，换风铃线', panel: 'market', done: hasThread(s), hint: hasThread(s) ? '已拿到' : '去做菜' },
    { name: '给风铃选一段声音', panel: 'book', done: !!s.tune, hint: s.tune ? routes[s.tune].sound : '挑音色' },
  ] as const
})
</script>

<template>
  <template v-if="state.fair">
    <button type="button" class="fair-invite town-row" @click="emit('open', 'flower')">
      <FarmArt :name="state.fair.active?.crop || 'sunflower'" variant />
      <span><strong>渡口花市</strong><small>{{ returnNote(state.fair) }}</small></span>
      <PetIcon name="chevron" />
    </button>
    <div v-if="resume && resume.page !== 'flower'" class="town-row">
      <b>上次玩到</b><button type="button" class="town-link" @click="emit('open', resume.page)">继续{{ resume.name }}</button>
    </div>
  </template>
  <nav class="town-stories" :class="{ four: state.album !== undefined }" aria-label="小院故事">
    <button type="button" class="town-postcard" aria-label="去青竹谷看路线" @click="emit('open', 'valley')">
      <img :src="cultivationImage('page-0-' + (state.tune || state.mountain?.pages[0]?.route || path) + '.webp')" alt="" />
      <span>青竹谷</span>
    </button>
    <button type="button" class="town-postcard pond-post" aria-label="第二章，池塘来信" @click="emit('open', 'pond')">
      <img :src="townImage('town/pond.webp')" alt="" />
      <PondArt :name="pond.state?.placed || 'letter'" />
      <span>{{ pondTitle }}</span>
    </button>
    <button v-if="state.harvest" type="button" class="town-postcard harvest-post" :class="{ ready }"
      :aria-label="ready ? '第三章，丰收夜市，有客人到了' : '第三章，丰收夜市'" @click="emit('open', 'harvest')">
      <img :src="townImage('town/harvest/postcard.webp')" alt="" />
      <span>丰收夜市</span>
    </button>
    <button v-if="state.album !== undefined" type="button" class="town-postcard winter-post" aria-label="第四章，冬日画册" @click="emit('open', 'album')">
      <img :src="townImage('town/album/postcard.webp')" alt="" />
      <i v-if="state.album" :class="state.album.snow" aria-hidden="true"></i>
      <span>冬日画册</span>
    </button>
  </nav>
  <button v-if="state.fair" type="button" class="town-row story-index" :aria-expanded="expanded" @click="expanded = !expanded">
    <strong>四季故事目录</strong><span>{{ expanded ? '收起' : '查看往期' }}<PetIcon name="chevron" /></span>
  </button>
  <div v-show="!state.fair || expanded" v-if="pond.state?.lights || pond.state?.trail || tables || state.window || state.post || state.shift || state.guide || state.host || state.exhibit || state.farm?.seedSeals != null || state.farm?.shopOrders" class="outings"
    :class="{ trio: state.host || state.exhibit || (state.window && tables && pond.state?.trail),
      seasons: state.host || state.exhibit || !!pond.state?.lights || !!state.post || !!state.shift || !!state.guide || state.farm?.seedSeals != null || !!state.farm?.shopOrders }">
    <button v-if="state.host" type="button" class="trail-shortcut town-row hosting cookery" @click="emit('open', 'host')">
      <img :src="gameScene('clear-cup')" alt="" width="36" height="36" />
      <strong>一日东家</strong>
      <span>{{ state.host.active ? (state.host.active.order ? '招待回访' : state.host.active.menu ? '安排出餐' : '拟定菜单')
        : state.host.pages.length ? '回访 ' + state.host.pages.length + '/12' : '去请客' }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="state.exhibit" type="button" class="trail-shortcut town-row showcase winter" @click="emit('open', 'exhibit')">
      <img :src="townImage('town/album/bird-small.webp')" alt="" width="36" height="36" />
      <strong>三年小展</strong>
      <span>{{ state.exhibit.active ? (state.exhibit.active.revisited ? '给新人留题' : '重访老店')
        : state.exhibit.edition ? '第 ' + state.exhibit.edition.edition + ' 版' : '去办展' }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="state.guide" type="button" class="trail-shortcut town-row guiding" @click="emit('open', 'guide')">
      <TownArt name="chime" />
      <strong>小镇导游</strong>
      <span>{{ state.guide.active ? (state.guide.active.signal ? '风铃 ' + state.guide.active.marks.length + '/3' : '画页寻访')
        : state.guide.done.length ? '路线 ' + state.guide.done.length + '/120' : '选三站带路' }}</span>
      <PetIcon name="chevron" />
    </button>
    <RouterLink v-if="state.farm?.shopOrders" class="trail-shortcut town-row shop-shortcut" to="/farm?from=town&tab=old-shop">
      <FarmArt name="harvest" />
      <strong>老铺新传</strong>
      <span>{{ state.farm.shopOrders.stage === 'second' ? '换法重种' : state.farm.shopOrders.stage === 'first' ? '继续试排'
        : state.farm.shopOrders.completed ? '成单 ' + state.farm.shopOrders.completed + '/' + state.farm.shopOrders.total : '六格出题' }}</span>
      <PetIcon name="chevron" />
    </RouterLink>
    <RouterLink v-if="state.farm?.seedSeals != null" class="trail-shortcut town-row fair-shortcut" to="/farm?from=town&tab=seed-fair">
      <FarmArt name="wheat" />
      <strong>邻里种子会</strong>
      <span>种子印 {{ state.farm.seedSeals }}/6</span>
      <PetIcon name="chevron" />
    </RouterLink>
    <button v-if="state.post" type="button" class="trail-shortcut town-row postal" @click="emit('open', 'post')">
      <span class="farm-art post-envelope"><PostMark /></span>
      <strong>两岸通邮</strong>
      <span>{{ state.post.active ? (state.post.active.stamps === 2 ? '找收信人' : '接着送信')
        : state.post.letters.length ? '回信 ' + state.post.letters.length + '/18' : '去捎话' }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="state.shift" type="button" class="trail-shortcut town-row cookery" @click="emit('open', 'shift')">
      <img :src="gameScene('kelp-pot')" alt="" width="36" height="36" />
      <strong>换班掌勺</strong>
      <span>{{ state.shift.active ? (state.shift.active.first ? '搭档换位' : '接手菜单')
        : state.shift.pages.length ? '招牌 ' + state.shift.pages.length + '/9' : '去开摊' }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="pond.state?.lights" type="button" class="trail-shortcut town-row winter" @click="emit('open', 'pond', 'lights')">
      <TownFixture name="sun" />
      <strong>渡口点灯</strong>
      <span>{{ pond.state.lights.active ? '接着点灯' : pond.state.lights.pages.length
        ? '灯册 ' + pond.state.lights.pages.length + '/9' : '去看灯会' }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="pond.state?.trail" type="button" class="trail-shortcut town-row" @click="emit('open', 'pond', 'trail')">
      <img :src="townImage('pets/weapons/leaf.png')" width="36" height="36" alt="">
      <strong>荷塘小路</strong>
      <span>{{ pond.state.trail.active ? '接着走' : pond.state.trail.pages.length ? '重游渡口' : '去找菜篮' }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="tables" type="button" class="trail-shortcut town-row feast" @click="emit('open', 'harvest', 'tables')">
      <FarmArt name="harvest" />
      <strong>丰收换桌</strong>
      <span>{{ tableNote }}</span>
      <PetIcon name="chevron" />
    </button>
    <button v-if="state.window" type="button" class="trail-shortcut town-row exhibit" @click="emit('open', 'window')">
      <img :src="townImage('town/album/rabbit-small.webp')" width="36" height="36" alt="">
      <strong>窗前小展</strong>
      <span>{{ state.window.active ? (state.window.active.end ? '去寄画' : '听风辨路') : state.window.letters.length ? '看回信' : '去布展' }}</span>
      <PetIcon name="chevron" />
    </button>
  </div>
  <div class="town-col">
    <span class="town-kicker">小院故事　·　{{ state.tune ? '风从山里来' : '第一章' }}</span>
    <h2>{{ state.tune ? routes[state.tune].sound : '把山风挂在窗前' }}</h2>
    <p v-if="state.tune">青竹染了细绳，风把山里的声音也带来了。点点窗前的风铃，听一听。</p>
    <p v-else>在青竹谷听一段山风，带回一抹竹青，再去夜市帮个忙。哪一步都可以先来。</p>
  </div>
  <div v-if="state.tune" class="town-steps town-today town-line" aria-label="今天的进度">
    <template v-for="item in today" :key="item.panel">
      <RouterLink v-if="item.panel === 'farm'" :to="farmLink" :class="{ ready: item.ready }">
        <PetIcon :name="item.icon" />{{ item.name }}<small>{{ item.hint }}</small>
      </RouterLink>
      <button v-else type="button" :class="{ ready: item.ready }" @click="emit('open', item.panel)">
        <PetIcon :name="item.icon" /><b>{{ item.name }}</b><small>{{ item.hint }}</small>
      </button>
    </template>
  </div>
  <div v-else class="town-steps town-line">
    <button v-for="(item, i) in entry" :key="item.name" type="button" :class="{ done: item.done }" @click="emit('open', item.panel)">
      <span><PetIcon v-if="item.done" name="check" /><template v-else>{{ i + 1 }}</template></span>
      {{ item.name }}<small>{{ item.hint }}</small>
    </button>
  </div>
  <RouterLink v-if="next.panel === 'farm'" :to="farmLink" class="town-cta">{{ next.text }} <PetIcon name="chevron" /></RouterLink>
  <button v-else type="button" class="town-cta" @click="emit('open', next.panel)">{{ next.text }} <PetIcon name="chevron" /></button>
</template>

<style scoped>
.fair-invite { justify-content: flex-start; text-align: left; background: var(--town-tint); border: 1px solid var(--town-line); border-radius: 13px; padding: 6px 13px; color: var(--town-green); }
.fair-invite .farm-art { width: 48px; }
.fair-invite > svg { margin-left: auto; width: 18px; }
.fair-invite small { display: block; }
.story-index { min-height: 40px; border-block: 1px dashed var(--town-line); }
.story-index span { display: flex; align-items: center; gap: 3px; color: var(--town-green); font-size: 13px; }
.story-index svg { width: 16px; rotate: 90deg; }
.story-index[aria-expanded=true] svg { rotate: -90deg; }
.trail-shortcut {
  min-height: 46px; color: var(--town-green); gap: 7px; padding: 3px 10px;
  border-block: 1px dashed var(--town-line); background: color-mix(in srgb, var(--town-tint) 62%, transparent);
}
.trail-shortcut img { object-fit: contain; }
.trail-shortcut:hover { background: var(--town-tint); }
.trail-shortcut span:not(.farm-art) { font-size: 13px; margin-left: auto; }
.outings { display: flex; gap: 5px; }
.outings .trail-shortcut { flex: 1; }
.outings.seasons { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.outings :is(.fair-shortcut,.shop-shortcut) { text-decoration: none; }
.outings .shop-shortcut { color: var(--town-amber); background: color-mix(in srgb, #e69b63 16%, transparent); }
.outings .shop-shortcut:hover { background: color-mix(in srgb, #e69b63 24%, transparent); }
.outings.seasons .trail-shortcut:last-child:nth-child(odd) { grid-column: 1 / -1; }
.outings .cookery { color: var(--town-amber); background: color-mix(in srgb, #e37f3a 14%, transparent); }
.outings .winter { color: var(--town-ink); background: color-mix(in srgb, #628ec6 14%, transparent); }
.outings .winter:hover { background: color-mix(in srgb, #628ec6 22%, transparent); }
.outings .winter .town-fixture { width: 30px; grid-row: 1/3; }
.outings .guiding .town-art { grid-row: 1/3; width: 30px; margin: 0; }
.outings .postal { background: color-mix(in srgb, #249898 12%, transparent); }
.outings .post-envelope { display: grid; place-items: center; }
.outings .postal .post-envelope .post-mark { display: block; width: 100%; height: auto; grid-area: auto; }
.outings .exhibit { color: var(--town-ink); background: color-mix(in srgb, #7198cf 14%, transparent); }
.outings .exhibit:hover { background: color-mix(in srgb, #7198cf 23%, transparent); }
.outings.trio { container-type: inline-size; }
.outings.trio .trail-shortcut {
  display: grid; grid-template-columns: 27px 1fr; grid-template-rows: auto auto; gap: 1px 4px;
  justify-items: start; font-size: 14px; line-height: 1.4; padding: 6px;
}
.outings.trio :is(img, .farm-art) { width: 27px; height: 27px; }
.outings.trio svg { display: none; }
@container (max-width: 350px) {
  .outings.trio .trail-shortcut { grid-template-columns: 1fr; justify-items: center; padding-inline: 1px; font-size: 13px; }
  .outings.trio .trail-shortcut :is(img, .farm-art, .town-fixture, .town-art) { display: none; }
}
.outings .feast { color: var(--town-amber); background: color-mix(in srgb, var(--town-amber) 9%, transparent); }
.outings .feast:hover { background: color-mix(in srgb, var(--town-amber) 16%, transparent); }
.outings .farm-art { width: 32px; height: 32px; }
.outings:not(.trio) .trail-shortcut:not(:only-child) {
  display: grid; grid-template-columns: 30px 1fr auto; grid-template-rows: auto auto;
  justify-items: start; padding: 6px; gap: 0 5px; line-height: 1.4;
}
.outings .trail-shortcut:not(:only-child) :is(img, .farm-art) { grid-row: 1/3; width: 30px; height: 30px; }
.outings .trail-shortcut:not(:only-child) svg { grid-area: 1/3/3/4; width: 14px; }
.outings .trail-shortcut:not(:only-child) span:not(.farm-art) { margin: 0; font-size: 12px; }
.town-stories { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; }
.town-postcard {
  display: block; position: relative; width: calc(100% - 6px); margin: 5px 3px;
  background: #fffef3; padding: 6px; border: 1px solid #91692b30; box-shadow: 0 3px 6px #8343121c; rotate: -1.4deg;
}
.town-postcard::before { content: ""; position: absolute; height: 17px; width: 30%; left: 34%; top: -7px; background: #e6d696c9; rotate: 3deg; }
.town-postcard span:last-child {
  position: absolute; bottom: -5px; right: -5px; color: #bb4026; border-radius: 5px; border: 3px double;
  background: #fff5da; rotate: 9deg; line-height: 1; font: 900 15px/1.08 var(--town-title); padding: 4px;
}
.town-postcard img { width: 100%; object-fit: cover; height: clamp(90px, 8vw, 116px); display: block; }
.town-postcard:hover { translate: 0 -2px; }
.harvest-post::before { background: #dfa17ed9; rotate: -4deg; }
.harvest-post span:last-child { color: #974b12; rotate: 5deg; }
.harvest-post.ready::after {
  content: ""; position: absolute; right: 0; top: 0; width: 11px; height: 11px;
  border: 2px solid white; border-radius: 50%; background: #d33d22;
}
.winter-post { rotate: 2deg; }
.winter-post i {
  position: absolute; left: 26%; bottom: 23%; width: 48%; aspect-ratio: 1; max-width: 49px;
  background: center / contain no-repeat;
}
.winter-post .rabbit { background-image: var(--art-town-album-rabbit-small); }
.winter-post .cat { background-image: var(--art-town-album-cat-small); }
.winter-post .bird { background-image: var(--art-town-album-bird-small); }
.winter-post::before { background: #aeccd9db; rotate: 7deg; }
.winter-post span:last-child { color: #325484; rotate: -5deg; }
.four { gap: 4px; }
.four .town-postcard { padding: 4px; }
.four .town-postcard img { height: clamp(68px, 6.8vw, 88px); }
.four .town-postcard span:last-child { font-size: 13px; padding: 3px; white-space: nowrap; }
.four .pond-post .pond-art { width: 47%; left: 9%; bottom: 23%; }
.pond-post { rotate: 2deg; }
.pond-post::before { rotate: -6deg; background: #a3c5b5db; }
.pond-post span:last-child { color: #196451; rotate: -5deg; }
.pond-post .pond-art { width: 37%; bottom: 12%; left: 23%; position: absolute; padding: 0; border: 0; rotate: -6deg; }
.town-col p { color: var(--town-muted); }
.town-steps { display: grid; padding-block: 8px; border-bottom: 1px dashed var(--town-line); }
.town-steps :is(button, a) {
  display: grid; grid-template-columns: 25px minmax(0, 1fr) auto; text-decoration: none; text-align: left; min-height: 43px; padding: 5px 0; align-items: center;
  gap: 8px; color: var(--town-ink); font-weight: 600;
}
.town-steps :is(button, a):hover, .town-today .ready small { color: var(--town-green); }
.town-today svg { justify-self: center; color: var(--town-muted); }
.town-today b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: inherit; }
.town-today .ready small { background: var(--town-tint); padding: 2px 8px; border-radius: 7px; }
.town-steps span { position: relative; display: grid; place-items: center; width: 23px; height: 23px; border-radius: 50%; color: var(--town-muted); font-size: 12px; border: 1px solid var(--town-line); }
.town-steps button:not(:last-child) span::after { content: ""; border-left: 1px dashed var(--town-line); height: 16px; position: absolute; top: 24px; }
.town-steps .done span { color: var(--town-green); border-color: currentColor; background: var(--town-tint); }
.town-steps .done small { color: var(--town-green); }
.town-steps small { font-size: 12px; text-align: right; }
.town-steps button:not(.done):first-of-type span { color: white; background: #1d6755; }
.town-steps + .town-cta { margin-top: auto; }
@media (max-width: 940px) {
  .town-postcard { padding: 3px; }
  .town-postcard img { height: 65px; }
  .town-postcard span:last-child { font-size: 13px; }
  .pond-post .pond-art { width: 48px; left: 14%; }
  .town-stories { max-width: 440px; width: 100%; align-self: center; }
  .town-steps { order: 1; }
  .town-steps :is(button, a) { min-height: 45px; }
  .town-steps + .town-cta { margin-top: 0; }
}
@media (max-width: 360px) {
  .town-stories { gap: 4px; }
  .four { gap: 2px; }
  .four .town-postcard { padding: 2px; margin-inline: 1px; width: calc(100% - 2px); }
  .four .town-postcard img { height: 61px; }
  .four .town-postcard span:last-child { font-size: 12px; padding: 3px 2px; right: -2px; }
  .town-postcard span:last-child { font-size: 12px; padding: 3px; }
  .town-steps :is(button, a) { font-size: 13px; gap: 5px; }
  .town-steps small { font-size: 11px; }
}
</style>
