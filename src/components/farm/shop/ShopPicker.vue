<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { OldShop, ShopMenu } from '@/api/v3-farm-shop'
import type { PuzzleSeed } from '@/api/v3-farm-puzzles'
import { useFarmStore } from '@/stores/farm'
import FarmArt from '../FarmArt.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import ShopCrops from './ShopCrops.vue'

const props = defineProps<{ shop: OldShop; names: Record<string, string> }>()
const store = useFarmStore()
const last = props.shop.pages.at(-1)
const openGroup = (m: ShopMenu) => m.totals.length > m.done.length
const initial = props.shop.menu.find(m => openGroup(m) && m.kinds === last?.kinds && m.pair.every(id => last.pair.includes(id)))
  ?? props.shop.menu.find(openGroup) ?? props.shop.menu[0]!
const kinds = ref(initial.kinds)
const picked = ref<PuzzleSeed[]>([...initial.pair])
const group = computed(() => props.shop.menu.find(m => m.kinds === kinds.value && m.pair.every(id => picked.value.includes(id))))
const index = ref(0)
const total = computed(() => group.value?.totals[index.value])
const done = computed(() => !!total.value && group.value?.done.includes(total.value))

watch(() => [kinds.value, ...picked.value].join(':'), () => {
  index.value = Math.max(0, group.value?.totals.findIndex(n => !group.value?.done.includes(n)) ?? 0)
}, { immediate: true })

function choose(id: PuzzleSeed) {
  picked.value = picked.value.includes(id) ? picked.value.filter(v => v !== id) : [...picked.value.slice(-1), id]
}
function move(delta: number) {
  const length = group.value?.totals.length
  if (length) index.value = (index.value + delta + length) % length
}
function start() {
  if (!group.value || !total.value) return
  void store.submit('shop-start', { kinds: kinds.value, pair: group.value.pair, total: total.value })
}
</script>

<template>
  <div class="shop-main shop-pick">
    <div class="shop-counter">
      <div class="shop-ticket" aria-live="polite">
        <div class="shop-sign" aria-hidden="true">春<br>鲜</div>
        <div>
          <h2>{{ picked.length ? picked.map(id => names[id]).join('、') : '挑两样招牌' }}</h2>
          <p>{{ total ? '六格配两次，一样重。' : '还差 ' + (2 - picked.length) + ' 样招牌。' }}</p>
        </div>
        <div class="shop-goods" aria-hidden="true">
          <FarmArt v-for="crop in picked" :key="crop" :name="crop" />
        </div>
        <div class="shop-ticket-sum">{{ kinds }} 种<strong>{{ total ?? '—' }} 两</strong></div>
      </div>
    </div>
    <section class="town-book shop-side">
      <div class="shop-lead">
        <span class="town-kicker">第三年 · 春</span>
        <span>已完成 {{ shop.completed }} / {{ shop.total }} 单</span>
      </div>
      <h2>给掌柜出道题</h2>
      <div class="shop-kinds" role="group" aria-label="总共配几种作物">
        <button v-for="n in [3, 4, 5]" :key="n" type="button" :aria-pressed="kinds === n" :disabled="store.blocked"
          @click="kinds = n">配 {{ n }} 种</button>
      </div>
      <p class="shop-instruction">选两样必放的招牌<span>每样至少一格</span></p>
      <ShopCrops :picked="picked" :names="names" :weights="shop.weights" :disabled="store.blocked" @choose="choose" />
      <div class="shop-total">
        <span>合计分量<small v-if="group" aria-live="polite">{{ group.solutionCounts[index] }} 种配法</small></span>
        <button type="button" aria-label="上一个分量" :disabled="store.blocked || !group" @click="move(-1)"><PetIcon name="chevron" /></button>
        <select v-model="index" aria-label="订单目标分量" :disabled="!group || store.blocked">
          <option v-if="!group" :value="0">待选</option>
          <option v-for="(n, i) in group?.totals" :key="n" :value="i">{{ n }} 两{{ group?.done.includes(n) ? ' · 已交' : '' }}</option>
        </select>
        <button type="button" aria-label="下一个分量" :disabled="store.blocked || !group" @click="move(1)"><PetIcon name="chevron" /></button>
      </div>
      <button class="town-cta" type="button" :disabled="store.blocked || !total" @click="start">
        {{ !total ? '先选齐两样招牌' : done ? '再试这道题' : '挂单试排' }}<PetIcon name="chevron" />
      </button>
      <p class="shop-note">两次都只试排，不占田、不扣种子、不发币。</p>
    </section>
  </div>
</template>
