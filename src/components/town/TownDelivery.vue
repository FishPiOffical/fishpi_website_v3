<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import type { CropId } from '@/api/v3-farm'
import { useTownStore } from '@/stores/town'
import ParkingCarImage from '@/components/ParkingCarImage.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import { remaining } from '@/components/farm/farm'
import PetIcon from '@/components/pets/PetIcon.vue'

defineEmits<{ post: [] }>()
const props = defineProps<{ state: Town; now: number }>()
const game = useTownStore()
const farm = computed(() => props.state.farm)
const car = computed(() => props.state.parking)
const delivery = computed(() => props.state.delivery)
const stock = computed(() => farm.value?.goods.filter(g => g.stock >= props.state.boxSize) ?? [])
const crop = ref<CropId>()
const chosen = computed(() => stock.value.find(g => g.id === crop.value) ?? stock.value[0])
const chosenIndex = computed(() => Math.max(0, stock.value.findIndex(g => g.id === chosen.value?.id)))
const start = computed(() => Math.floor(chosenIndex.value / 6) * 6)
function flip(step: number) {
  if (game.blocked) return
  crop.value = stock.value[(start.value + step * 6 + 6 * Math.ceil(stock.value.length / 6))
    % (6 * Math.ceil(stock.value.length / 6))]?.id
}
const byCar = ref(false)
watch(() => car.value?.parkedUntil, () => { byCar.value = !!car.value && !car.value.parkedUntil }, { immediate: true })
const base = computed(() => ({ day: props.state.day, farmRevision: farm.value?.revision ?? 0 }))
const blocked = computed(() => game.blocked || game.crossPending)

function send() {
  const s = props.state
  const g = chosen.value
  if (!g || !s.farm || blocked.value) return
  const ride = byCar.value ? car.value : null
  void game.submit('dispatch', { ...base.value, crop: g.id, count: s.boxSize, total: g.total, car: ride?.id ?? '' },
    { title: '装箱发货', message: '从仓库取出 ' + s.boxSize + ' 份' + g.name + '，'
      + (ride ? ride.name + '配送' : '步行配送') + '，约 ' + (ride ? s.carMinutes : s.walkMinutes)
      + ' 分钟送达。收款时可得 ' + g.total + ' 游园币，占用收款当天的农场收购额度。每天可以发一箱。' })
}
function recall() {
  const d = delivery.value
  if (!d || blocked.value) return
  void game.submit('recall', base.value, { title: '取回这箱货',
    message: '将 ' + d.count + ' 份' + d.name + ' 放回仓库。本单不收款，已用的发货次数不会退回。' })
}
</script>

<template>
  <div class="town-row"><h2>溪畔驿站</h2><small>每天一箱</small></div>
  <button v-if="state.post" type="button" class="town-secondary" @click="$emit('post')">
    <PetIcon name="journey" />两岸通邮 · {{ state.post.active ? '接着送信' : '替街坊捎话' }}
  </button>
  <div v-if="car" class="town-inline town-relic">
    <ParkingCarImage :car="car.id" :paint="car.paint" alt="" width="100" height="90" small />
    <div class="town-col"><b>{{ car.name }}</b>
      <small v-if="car.parkedUntil">{{ car.parkedUntil > now ? '停车计费中，收车后可以配送' : '停车收益已满，记得收车' }}</small>
      <small v-else-if="!delivery && !state.sentToday">车库空闲，可以快速送货</small>
    </div>
  </div>
  <p v-else>没有车也能步行送货。每箱装 {{ state.boxSize }} 份同种作物，送达后回来收款。</p>
  <template v-if="farm">
    <div class="town-row town-line"><strong>今日剩余收购额度</strong><b>{{ farm.remaining }} 游园币</b></div>
    <template v-if="delivery">
      <div class="town-row town-package">
        <div class="town-inline"><FarmArt :name="delivery.crop" /><b>{{ delivery.name }} × {{ delivery.count }}</b></div>
        <strong>{{ delivery.total }} 游园币</strong>
      </div>
      <p v-if="delivery.readyAt > now" class="town-label"><PetIcon name="clock" />{{ delivery.car ? '车辆' : '步行' }}配送中，{{ remaining(delivery.readyAt - now) }}后送达</p>
      <button v-else type="button" class="town-cta" :disabled="blocked || farm.remaining < delivery.total"
        @click="game.submit('collect', base)">收取 {{ delivery.total }} 游园币</button>
      <small v-if="farm.remaining < delivery.total">今天的额度不够，可以在明天收款。货物会一直保留。</small>
      <button type="button" class="town-secondary" :disabled="blocked || farm.space < delivery.count" @click="recall">
        {{ farm.space < delivery.count ? '仓库空间不足' : '取回这箱货' }}
      </button>
    </template>
    <p v-else-if="state.sentToday" class="town-label"><PetIcon name="check" />今天已经发过货了，明天再来。</p>
    <template v-else-if="chosen">
      <div class="town-row"><b>选 {{ state.boxSize }} 份同种作物</b><small>每箱报价</small></div>
      <div class="town-picks" role="group" aria-label="选择发货作物">
        <button v-for="g in stock.slice(start, start + 6)" :key="g.id" type="button" :aria-pressed="g.id === chosen.id" @click="crop = g.id">
          <FarmArt :name="g.id" />{{ g.name }} × {{ g.stock }}<small>{{ g.total }} 币</small>
        </button>
      </div>
      <div v-if="stock.length > 6" class="town-row">
        <button type="button" class="town-link" @click="flip(-1)">上一页</button>
        <small>{{ start / 6 + 1 }} / {{ Math.ceil(stock.length / 6) }} 页</small>
        <button type="button" class="town-link" @click="flip(1)">下一页</button>
      </div>
      <div class="town-row town-method" aria-label="配送方式">
        <button type="button" class="town-secondary" :aria-pressed="!byCar" @click="byCar = false">步行 {{ state.walkMinutes }} 分钟</button>
        <button type="button" class="town-secondary" :aria-pressed="byCar" :disabled="!car || !!car.parkedUntil" @click="byCar = true">开车 {{ state.carMinutes }} 分钟</button>
      </div>
      <button type="button" class="town-cta" :disabled="blocked" @click="send">发货 · 送达可收 {{ chosen.total }} 游园币</button>
      <small v-if="farm.remaining < chosen.total">今天的收购额度不足，发货后可以等明天再收款。</small>
    </template>
    <p v-else>仓库里还凑不齐一箱，收获 {{ state.boxSize }} 份相同的作物再来吧。</p>
    <small>配送与卖菜共用收购额度。青竹霜、联名菜谱各加 1 币，当前每箱已加 {{ farm.bonus }} 币。停车收益照旧在车库结算。</small>
  </template>
  <div class="town-col town-line">
    <RouterLink to="/farm?from=town&back=delivery" :class="farm ? 'town-secondary' : 'town-cta'">{{ farm ? '去农场收菜' : '先开垦免费农田' }}</RouterLink>
    <RouterLink to="/parking?from=town" class="town-secondary">{{ car?.parkedUntil ? '去车库收车' : '去抢车位' }}</RouterLink>
  </div>
</template>

<style scoped>
.town-relic .parking-car-image { width: 30%; }
.town-method button { flex: 1; padding-inline: 5px; }
.town-method [aria-pressed=true] { background: var(--town-tint); border-color: var(--town-green); }
.town-package { background: var(--town-plain); border: 1px solid var(--town-line); border-radius: 12px; padding: 10px; }
</style>
