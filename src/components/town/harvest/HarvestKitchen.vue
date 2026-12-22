<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { GameInput } from '@/api/town-game'
import type { Town } from '@/api/v3-town'
import { dishIds, flavors, type GuestOrder, type Harvest } from '@/api/v3-town-harvest'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import ParkingCarImage from '@/components/ParkingCarImage.vue'
import { courses, farmPath, guests, plate, source, specialty, waitTime, type Plate, type Tab } from './menu'
import HarvestPlate from './HarvestPlate.vue'
import HarvestBanner from './HarvestBanner.vue'

const props = defineProps<{
  state: Town; market: Harvest; now: number; preparing: boolean; order?: GuestOrder
}>()
const emit = defineEmits<{ show: [tab: Tab]; prepare: [value: boolean] }>()
const picked = defineModel<Plate>('picked')
const serveButton = ref<HTMLButtonElement>()
const heading = ref<HTMLElement>()
const game = useTownStore()
const car = computed(() => props.state.parking)
const busyCar = computed(() => car.value && (car.value.parkedUntil || props.state.delivery?.car === car.value.id))
const byCar = ref(false)
watch([() => car.value?.id, busyCar], () => { byCar.value = false })
const shift = computed(() => props.market.shift)
const index = computed(() => shift.value?.orders.findIndex(o => o.crop === null) ?? -1)
const previous = computed(() => shift.value?.orders[index.value - 1])
const remaining = computed(() => (props.order?.readyAt ?? 0) - props.now)
const first = computed(() => props.market.rounds === 0)
const match = computed(() => picked.value?.dish === props.order?.dish)
const dishes = computed(() => {
  const dish = props.order?.dish
  return dish ? flavors[dish].map(c => plate(dish, c)) : []
})

async function pick(meal: Plate) {
  if (blocked(meal)) return
  picked.value = meal
  await nextTick()
  // 矮屏展开口味后露出上菜按钮，不改变键盘焦点。
  if (match.value && serveButton.value && serveButton.value.getBoundingClientRect().bottom > window.innerHeight - 8)
    serveButton.value.scrollIntoView({ block: 'nearest' })
}
function blocked(meal: Plate) {
  const where = source(props.state, meal)
  return game.blocked || where === 'locked' || (where === 'stock' && game.crossPending)
}
// 键盘上菜后原按钮会卸载。只在焦点确实丢失时交给新标题，等客倒计时不抢焦点。
async function submit(event: MouseEvent, action: 'harvest-open' | 'harvest-serve', input: GameInput) {
  const keyboard = event.detail === 0
  if (!await game.submit(action, input) || !keyboard || game.stale) return
  await nextTick()
  if (document.activeElement === document.body) heading.value?.focus()
}
function open(event: MouseEvent) {
  if (!props.preparing || game.blocked || (byCar.value && (!car.value || busyCar.value))) return
  void submit(event, 'harvest-open', { car: byCar.value && car.value ? car.value.id : '' })
}
function serve(event: MouseEvent) {
  const meal = picked.value
  if (!props.order || remaining.value > 0 || !meal || !match.value || blocked(meal)) return
  void submit(event, 'harvest-serve', { guest: props.order.guest, dish: meal.dish, crop: meal.crop })
}
</script>

<template>
  <div v-if="preparing" class="counter opening">
    <div>
      <span class="town-kicker">第三章 · 第 {{ market.rounds + 1 }} 晚</span>
      <h2 ref="heading" tabindex="-1">{{ first ? '在河畔摆个小摊' : '再备一车好味道' }}</h2>
      <p>{{ first ? '三位老街坊会来吃晚饭。听听他们想吃什么，做对了，就能收到亲手绣的摊旗。' : '今夜换了菜单，老街坊也有新口味。之前记下的食谱都能再做。' }}</p>
    </div>
    <div class="vehicles" role="group" aria-label="选择运料方式">
      <button type="button" :aria-pressed="!byCar" :disabled="game.blocked" @click="byCar = false">
        <FarmArt name="shop" />
        <span><b>免费手推车</b><small>每隔 {{ waitTime(market.cartMs) }} 来一位</small></span>
        <PetIcon v-if="!byCar" name="check" />
      </button>
      <button v-if="car" type="button" :aria-pressed="byCar" :disabled="!!busyCar || game.blocked" @click="byCar = true">
        <ParkingCarImage :car="car.id" :paint="car.paint" alt="" width="68" height="45" small />
        <span><b>{{ car.name }}</b><small>{{ busyCar ? (car.parkedUntil ? '停车中，收车后可用' : '送货中，取回或结算后可用') : '每隔 ' + waitTime(market.carMs) + ' 来一位，运完即还' }}</small></span>
        <PetIcon v-if="byCar" name="check" />
      </button>
      <RouterLink v-if="!car || car.parkedUntil" class="town-inline garage" to="/parking?from=town&back=harvest">
        {{ car ? '去车库收车' : '用自己的车运料，客人来得更快' }}<PetIcon name="chevron" />
      </RouterLink>
    </div>
    <div>
      <button class="town-cta" type="button" :disabled="game.blocked" @click="open">生火开摊<PetIcon name="chevron" /></button>
      <button v-if="!first" class="back" type="button" @click="emit('prepare', false)">回看上一晚</button>
      <small v-else>摊主免费备料。第一位客人马上到，离开也会等你。</small>
    </div>
  </div>
  <div v-else-if="order && remaining > 0" class="counter interval">
    <div>
      <span class="town-kicker">已招待 {{ index }} / 3 位</span>
      <h2 ref="heading" tabindex="-1">{{ guests[order.guest].name }}正在路上</h2>
      <p><PetIcon name="clock" />还有 <b class="timer">{{ waitTime(remaining) }}</b> 到摊前</p>
    </div>
    <div v-if="previous && first" class="thank-you">
      <HarvestBanner :name="previous.guest" />
      <div>
        <b>{{ guests[previous.guest].name }}送来一面摊旗</b>
        <button class="town-inline town-link" type="button" @click="emit('show', 'flags')">去挂摊旗<PetIcon name="chevron" /></button>
      </div>
    </div>
    <div v-else-if="previous && previous.crop !== null" class="thank-you meal">
      <HarvestPlate :meal="plate(previous.dish, previous.crop)" />
      <div>刚端出了{{ plate(previous.dish, previous.crop).name }}
        <button class="town-inline town-link" type="button" @click="emit('show', 'book')">翻翻食谱<PetIcon name="chevron" /></button>
      </div>
    </div>
    <div>
      <small>客人到了会等你，去农场收点菜也来得及。</small>
      <RouterLink :to="farmPath" class="town-secondary">去溪畔农场<PetIcon name="chevron" /></RouterLink>
    </div>
  </div>
  <div v-else-if="order" class="counter service">
    <div>
      <div class="town-row"><h2 ref="heading" tabindex="-1">{{ guests[order.guest].name }}</h2><span class="town-kicker">第 {{ index + 1 }} / 3 位</span></div>
      <p class="wish">“{{ guests[order.guest].hint[order.dish] }}”</p>
    </div>
    <div class="courses" role="group" aria-label="给客人选菜">
      <button v-for="dish in dishIds" :key="dish" type="button" :disabled="game.blocked" :aria-pressed="picked?.dish === dish"
        @click="pick(picked?.dish === dish ? picked : plate(dish))">
        <HarvestPlate :meal="picked?.dish === dish ? picked : plate(dish)" />
        {{ courses[dish] }}
      </button>
    </div>
    <template v-if="picked && match">
      <div class="flavors" role="group" aria-label="选择口味">
        <button v-for="meal in dishes" :key="meal.crop" type="button" :disabled="blocked(meal)" :aria-pressed="picked.crop === meal.crop"
          :aria-label="meal.name + (meal.crop ? '，' + specialty[meal.crop][0] : '，摊主备料')" @click="pick(meal)">
          <FarmArt v-if="meal.crop" :name="meal.crop" /><PetIcon v-else name="shop" />
          {{ meal.crop ? specialty[meal.crop][0] : '原味' }}
          <PetIcon v-if="source(state, meal) === 'locked'" class="lock" name="lock" />
        </button>
      </div>
      <small v-if="source(state, picked) === 'locked'">仓库里没有这份收成了，换个口味试试。</small>
      <small v-else-if="source(state, picked) === 'book'">已记入食谱，摊主照谱备料。</small>
      <small v-else-if="picked.crop">仓库有{{ specialty[picked.crop][0] }}就能解锁，不扣库存。</small>
      <small v-else>免费备料。<RouterLink class="town-link" :to="farmPath">农场收成</RouterLink>解锁口味，不扣库存。</small>
    </template>
    <p v-else class="tip" role="status">{{ picked ? '客人想吃的是' + courses[order.dish] + '，再选一次吧。' : '按客人的心愿选一道菜，再挑口味。' }}</p>
    <button ref="serveButton" class="town-cta" type="button" :disabled="!picked || !match || blocked(picked)" @click="serve">
      {{ picked && match ? '端上' + picked.name : '选好后上菜' }}
    </button>
  </div>
  <div v-else-if="shift" class="counter summary">
    <div>
      <span class="town-kicker">第 {{ market.rounds }} 晚 · 已招待 3 位</span>
      <h2 ref="heading" tabindex="-1">今夜收摊</h2>
      <p>最后一班渡船靠了岸。收好食谱，把喜欢的摊旗带回小院吧。</p>
    </div>
    <ol aria-label="今晚端出的菜">
      <li v-for="o in shift.orders" :key="o.guest">
        <HarvestPlate :meal="plate(o.dish, o.crop ?? '')" />
        <b>{{ plate(o.dish, o.crop ?? '').name }}</b>
        <small>{{ guests[o.guest].short }}</small>
      </li>
    </ol>
    <div>
      <button class="town-cta" type="button" @click="emit('show', 'flags')">挑一面摊旗<PetIcon name="chevron" /></button>
      <button type="button" class="back" :disabled="game.blocked" @click="emit('prepare', true)">再摆一晚</button>
    </div>
  </div>
</template>

<style scoped>
.counter { display: flex; flex: 1; flex-direction: column; justify-content: space-evenly; gap: clamp(14px, 1.45vw, 22px); }
.counter p { color: var(--town-muted); margin-top: 9px; line-height: 1.8; font-size: 15px; }
.counter h2 { margin-top: 4px; }
.counter .back { display: block; color: var(--town-green); font-weight: 700; margin: 6px auto 0; padding: 0 20px; min-height: 42px; }
.counter .town-cta + small { display: block; margin-top: 14px; }
.vehicles { display: grid; gap: 10px; }
.vehicles > button, .courses button, .flavors button {
  position: relative; display: flex; align-items: center; justify-content: center; font-weight: 700; min-width: 0;
  border: 1px solid var(--town-line); border-radius: 12px; background: var(--town-plain); transition: background .15s;
}
.vehicles > button { padding: 11px 12px; gap: 11px; text-align: left; }
.vehicles .parking-car-image, .vehicles .farm-art { width: 53px; height: 53px; flex: none; }
.vehicles .farm-art + span, .vehicles .parking-car-image + span { flex: 1; line-height: 1.5; }
.vehicles b { font-size: 15px; }
.vehicles small { display: block; font-weight: 400; margin-top: 3px; }
.counter button[aria-pressed="true"] {
  color: var(--town-green); box-shadow: inset 0 0 0 1px var(--town-green); background: var(--town-tint); border-color: var(--town-green);
}
.garage { min-height: 40px; line-height: 1.45; font-size: 13px; color: var(--town-green); font-weight: 700; }
.vehicles button:disabled:not([aria-pressed=true]) { opacity: .7; }
.thank-you { display: flex; align-items: center; gap: 22px; border-block: 1px dashed var(--town-line); padding: 16px 5px; }
.thank-you .harvest-banner { width: 48px; }
.thank-you .harvest-plate { width: 77px; }
.thank-you button { min-height: 42px; margin-top: 4px; }
.interval p { display: flex; align-items: center; gap: 6px; }
.timer { color: var(--town-green); font-size: 19px; font-variant-numeric: tabular-nums; }
.interval .town-secondary { width: 100%; margin-top: 12px; }
.courses, .summary ol { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 9px; padding: 0; margin: 0; }
.courses button, .summary li { flex-direction: column; padding: 6px 4px 8px; }
.courses .harvest-plate, .summary .harvest-plate { width: min(100%, 95px); }
.flavors { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; }
.flavors button { padding: 6px 0; gap: 4px; flex-direction: column; font-size: 13px; border-radius: 9px; }
.flavors .farm-art, .flavors svg:not(.lock) { width: 31px; height: 31px; }
.flavors .lock { position: absolute; right: 4px; top: 4px; width: 13px; height: 13px; }
.flavors button:disabled { color: var(--town-muted); }
.flavors button:disabled .farm-art { filter: grayscale(.9); opacity: .55; }
.service .town-cta { scroll-margin-block-end: 14px; }
.service .wish { color: var(--town-ink); min-height: 3.6em; }
.service .tip { min-height: 74px; background: var(--town-tint); color: var(--town-green); margin-top: 0; border-radius: 10px; padding: 12px; display: grid; align-items: center; }
.summary li { display: flex; align-items: center; gap: 4px; text-align: center; font-size: 13px; }
@media (hover:hover) {
  .counter button[aria-pressed]:hover:not(:disabled) { border-color: var(--town-green); }
}
@media (max-width: 1170px) {
  .counter { gap: 12px; }
  .counter p { margin-top: 5px; font-size: 14px; line-height: 1.6; }
  .service .wish { min-height: 3.2em; }
  .courses .harvest-plate, .summary .harvest-plate { width: min(90%,72px); }
}
@media (max-width: 660px), (max-height: 520px) {
  .counter { gap: 11px; justify-content: flex-start; }
  .counter h2 { font-size: 21px; margin-top: 0; }
  .courses button { padding: 3px 2px; }
  .courses .harvest-plate { width: min(88%,58px); }
  .service .wish { min-height: auto; }
  .service .tip { min-height: 45px; padding: 9px; font-size: 13px; }
  .vehicles > button { padding-block: 7px; }
  .vehicles .parking-car-image, .vehicles .farm-art { width: 42px; height: 42px; }
  .counter .town-cta + small { margin-top: 11px; }
  .summary li { font-size: 12px; padding-inline: 0; }
  .flavors button { padding: 5px 0; gap: 1px; }
  .flavors .farm-art, .flavors svg:not(.lock) { width: 26px; height: 26px; }
}
/* 画面和菜单上下排列的平板，把品类与口味放在同一排。 */
@media (min-width: 600px) and (max-width: 869px) and (min-height: 501px) {
  .service { display: grid; grid-template-columns: 45% 1fr; align-items: center; }
  .service > :is(div:first-child,small,.town-cta) { grid-column: span 2; }
  .service .wish { min-height: 0; }
  .service .tip { min-height: 0; font-size: 13px; }
  .courses .harvest-plate { width: min(85%,54px); }
}
@media (max-width: 549px) and (max-height: 800px), (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .counter { gap: 7px; }
  .counter .town-cta { min-height: 40px; padding-block: 5px; font-size: 14px; }
  .counter h2 { font-size: 18px; }
  .counter p { margin-top: 3px; line-height: 1.48; font-size: 13px; }
  .courses button { flex-direction: row; gap: 4px; min-height: 40px; padding: 2px; font-size: 13px; }
  .courses .harvest-plate { width: 33px; }
  .flavors button { min-height: 40px; }
  .counter small { font-size: 12px; line-height: 1.4; }
}
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .counter { gap: 5px; justify-content: center; }
  .opening .town-kicker { float: right; }
  .flavors button { flex-direction: row; gap: 3px; font-size: 12px; }
  .flavors .farm-art, .flavors svg:not(.lock) { width: 20px; height: 20px; }
  .flavors .lock { width: 10px; height: 10px; top: 0; right: 0; }
  .summary .harvest-plate { width: min(80%,50px); }
  .counter .back { min-height: 32px; }
  .thank-you { padding: 5px; }
  .thank-you .harvest-banner { width: 35px; }
  .vehicles { gap: 4px; }
  .vehicles > button { padding-block: 4px; }
  .vehicles .farm-art, .vehicles .parking-car-image { width: 35px; height: 35px; }
  .vehicles b { font-size: 13px; }
  .vehicles small { margin-top: 0; }
  .counter .town-cta + small { margin-top: 6px; }
}
@media (min-width: 550px) and (max-height: 350px) {
  .service { gap: 2px; justify-content: start; }
  .service h2 { font-size: 15px; }
  .service .wish { font-size: 12px; margin-top: 0; white-space: normal; }
}
@media (min-width: 870px) and (max-width: 950px) and (min-height: 501px) {
  .courses .harvest-plate { width: 57px; }
  .service { gap: 9px; }
  .service .wish { min-height: auto; }
}
</style>
