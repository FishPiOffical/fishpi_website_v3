<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import type { ParkingCar, ParkingInput, ParkingState } from '@/api/v3-parking'
import { townCarArt, parkingPaintSwatch } from '@/utils/parkingPaint'
import ParkingCarImage from './ParkingCarImage.vue'

const props = defineProps<{
  car: ParkingCar; state: ParkingState; locked: boolean; busy: boolean; pendingPurchase: boolean; message: string
}>()
const emit = defineEmits<{ close: []; submit: [input: ParkingInput]; recover: [] }>()
type Quote = Extract<ParkingInput, { action: 'paint-buy' }>
const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()
const shop = computed(() => props.state.paintShop)
const equipped = computed(() => shop.value?.equipped.find(p => p.car === props.car.id)?.paint ?? '')
const paints = computed(() => shop.value?.catalog.filter(p => p.car === props.car.id && parkingPaintSwatch(p.car, p.paint)) ?? [])
const ownsCar = computed(() => props.state.owned.includes(props.car.id))
const selected = ref(paints.value.some(p => p.paint === equipped.value) ? equipped.value : '')
const quote = ref<Quote | null>(null)
const submitted = ref(false)
const current = computed(() => paints.value.find(p => p.paint === selected.value))
function owns(paint: string) {
  return !paint || !!shop.value?.owned.some(p => p.paint === paint && p.car === props.car.id)
}
watch([selected, () => current.value?.price, () => owns(selected.value), ownsCar, equipped, () => props.state.coins], () => {
  quote.value = null
}, { flush: 'sync' })
watch(paints, list => {
  if (selected.value && !list.some(p => p.paint === selected.value)) selected.value = ''
})
onMounted(() => dialog.value?.showModal())
function apply() {
  if (props.locked || !ownsCar.value || selected.value === equipped.value) return
  if (owns(selected.value)) {
    submitted.value = true
    emit('submit', { action: 'paint-equip', car: props.car.id, paint: selected.value })
  } else if (current.value && props.state.coins >= current.value.price) {
    quote.value = { action: 'paint-buy', car: props.car.id, paint: current.value.paint, expectedPrice: current.value.price }
  }
}
function pay() {
  const order = quote.value
  quote.value = null
  if (!order || props.locked || !ownsCar.value || owns(order.paint) || order.paint !== selected.value
      || order.car !== props.car.id || order.expectedPrice !== current.value?.price || order.expectedPrice > props.state.coins) return
  submitted.value = true
  emit('submit', order)
}
</script>

<template>
  <dialog ref="dialog" class="paint-studio fp-ui" :aria-labelledby="titleId" @close="emit('close')">
    <header class="studio-head">
      <div><span>车库喷漆</span><h2 :id="titleId">{{ car.name }}</h2></div>
      <button class="fp-control" type="button" @click="dialog?.close()">返回车库</button>
    </header>
    <div class="workbench">
      <div class="preview">
        <ParkingCarImage class="car-portrait" :car="car.id" :paint="selected" :alt="car.name + ' · ' + (current?.name || '原厂车漆')" width="420" height="292" />
        <div class="bay-preview"><span class="bay-sample"><ParkingCarImage :car="car.id" :paint="selected" width="96" height="68" alt="" small /></span><span>车位效果</span></div>
      </div>
      <fieldset class="paints">
        <legend>试选车漆</legend>
        <label :class="{ chosen: selected === '' }">
          <input v-model="selected" name="parking-paint" type="radio" value="" :autofocus="selected === ''">
          <img class="swatch factory" :src="townCarArt(car.id)" alt="" width="32" height="21"><b>原厂车漆</b><small>{{ equipped === '' && ownsCar ? '使用中' : '免费' }}</small>
        </label>
        <label v-for="p in paints" :key="p.paint" :class="{ chosen: selected === p.paint }">
          <input v-model="selected" name="parking-paint" type="radio" :value="p.paint" :autofocus="selected === p.paint">
          <i class="swatch" aria-hidden="true" :style="{ background: parkingPaintSwatch(p.car, p.paint) }"></i>
          <b>{{ p.name }}</b><small>{{ equipped === p.paint ? '使用中' : owns(p.paint) ? '已解锁' : p.price.toLocaleString() + ' 币' }}</small>
        </label>
      </fieldset>
    </div>
    <div v-if="submitted && message" role="status" class="paint-result">{{ message }}</div>
    <footer class="checkout">
      <span v-if="!ownsCar">车辆入库后即可使用车漆。</span>
      <template v-else>
        <span v-if="quote" role="status">为这辆车永久解锁「{{ current?.name }}」并立即喷涂。</span>
        <span v-else>钱包 <strong>{{ state.coins.toLocaleString() }}</strong> 游园币</span>
        <div v-if="pendingPurchase" class="actions">
          <button type="button" class="fp-control" :disabled="busy" @click="emit('recover')">查询喷漆结果</button>
        </div>
        <div v-else-if="quote" class="actions">
          <button type="button" class="fp-control" @click="quote = null">取消</button>
          <button type="button" class="fp-control" data-tone="primary" :disabled="locked" @click="pay">确认支付 {{ quote.expectedPrice.toLocaleString() }} 游园币</button>
        </div>
        <button v-else type="button" class="fp-control" data-tone="primary"
          :disabled="locked || selected === equipped || (!owns(selected) && (!current || state.coins < current.price))" @click="apply">
          {{ selected === equipped ? '正在使用' : owns(selected) ? (selected ? '免费换上' : '换回原厂') : current && state.coins < current.price ? '游园币不足' : '解锁并喷涂' }}
        </button>
      </template>
    </footer>
  </dialog>
</template>

<style scoped>
.paint-studio { width: min(720px, calc(100% - 28px)); box-sizing: border-box; max-height: calc(100dvh - 28px); padding: 0; margin: auto;
  border: 1px solid var(--fp-border-strong); border-radius: var(--fp-radius-xl, 14px); background: var(--fp-card); color: var(--fp-text);
  box-shadow: var(--fp-dialog-shadow); overscroll-behavior: contain; }
.paint-studio::backdrop { background: var(--fp-mask-bg, #15211dcc); overflow: hidden; overscroll-behavior: contain; }
.studio-head, .checkout, .actions, .bay-preview { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.studio-head { padding: 16px 20px 12px; border-bottom: 1px solid var(--fp-border); }
.studio-head span, .paints legend, .checkout > span, .bay-preview, .paints small { font-size: 13px; color: var(--fp-muted); }
.studio-head h2 { margin: 2px 0 0; font-size: clamp(18px, 3vw, 23px); color: var(--fp-title); text-wrap: balance; }
.studio-head button { flex: none; white-space: nowrap; }
.workbench { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); padding: 16px 20px; gap: 20px; align-items: start; }
.preview { min-width: 0; overflow: hidden; border: 1px solid var(--fp-border); border-radius: 10px; }
.car-portrait { width: 100%; aspect-ratio: 1.42; background: #fcebd7; }
.bay-preview { justify-content: start; padding: 6px 10px; border-top: 1px solid var(--fp-border); background: var(--fp-elevated); }
.bay-sample { width: 88px; height: 64px; box-sizing: border-box; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center; overflow: hidden; background: #fcebd7; border-radius: 6px; }
.bay-sample .parking-car-image { width: 100%; height: 100%; }
.paints { min-width: 0; padding: 0; margin: 0; border: 0; display: grid; gap: 5px; }
.paints legend { padding: 0 0 6px; }
.paints label { display: grid; grid-template-columns: 32px minmax(0, 1fr) auto; position: relative; align-items: center; gap: 8px; padding: 6px 9px;
  min-height: 40px; border: 1px solid var(--fp-border); border-radius: 7px; cursor: pointer; }
.paints input { width: 1px; height: 1px; padding: 0; margin: 0; position: absolute; overflow: hidden; clip-path: inset(50%); }
.paints label b { font-size: 14px; font-weight: 600; }.paints small { white-space: nowrap; }
.paints label.chosen { background: var(--fp-primary-soft); border-color: var(--fp-primary); }
.paints label:has(:focus-visible) { outline: 2px solid var(--fp-primary); outline-offset: 1px; }
.swatch { display: block; height: 21px; border-radius: 5px; box-shadow: inset 0 0 0 1px #0002; }
.swatch.factory { width: 32px; object-fit: contain; background: #fcebd7; }
.paint-result { color: var(--fp-text); padding: 0 20px 10px; font-size: 14px; }
.checkout { border-top: 1px solid var(--fp-border); padding: 12px 20px; flex-wrap: wrap; }
.checkout strong { color: var(--fp-text); }.actions { flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 550px) {
  .workbench { grid-template-columns: 1fr; gap: 10px; padding: 12px; }
  .studio-head, .checkout { padding: 10px 12px; }
  .studio-head h2 { font-size: clamp(16px, 5vw, 18px); }
  .car-portrait { height: clamp(108px, 18vh, 180px); }
  .preview { display: grid; grid-template-columns: minmax(0, 1fr) auto; background: #fcebd7; }
  .bay-preview { display: grid; justify-content: center; align-content: end; border: 0; background: transparent; gap: 2px; padding: 6px; }
  .bay-sample { width: 65px; height: 48px; border: 1px solid #c7b8a0; }
  .bay-preview > span:last-child { color: #634d38; text-align: center; font-size: 11px; }
}
</style>
