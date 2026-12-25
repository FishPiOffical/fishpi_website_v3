<script setup lang="ts">
import { computed, ref } from 'vue'
import { type OldShop, type ShopPage } from '@/api/v3-farm-shop'
import { useFarmStore } from '@/stores/farm'
import FarmArt from '../FarmArt.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import { difference, extras } from './shopTray'

const props = defineProps<{ shop: OldShop; names: Record<string, string>; finished: boolean }>()
defineEmits<{ close: []; replay: [page: ShopPage] }>()
const store = useFarmStore()
const index = ref(props.shop.pages.length - 1)
const page = computed(() => props.shop.pages[index.value])
const fresh = computed(() => props.finished && index.value === props.shop.pages.length - 1)
const progress = computed(() => [3, 4, 5].map(kinds => {
  const rows = props.shop.menu.filter(m => m.kinds === kinds)
  return {
    kinds,
    done: rows.reduce((n, m) => n + m.done.length, 0),
    total: rows.reduce((n, m) => n + m.totals.length, 0),
  }
}))
const trays = computed(() => {
  const p = page.value
  return p ? [p.first, p.second].map(row => [...p.pair, ...extras(p.pair, row)]) : []
})
</script>

<template>
  <div class="shop-main shop-pages">
    <div class="shop-counter">
      <div v-if="page" class="shop-proof" aria-live="polite">
        <div v-for="(line, i) in trays" :key="i" class="shop-tray">
          <b>{{ i ? '第二解' : '第一解' }}</b>
          <span v-for="(id, j) in line" :key="j" class="shop-slot" :class="{ fixed: j < 2 }" role="img" :aria-label="names[id]">
            <FarmArt :name="id" />
          </span>
        </div>
      </div>
      <div v-else class="shop-ticket">
        <div class="shop-sign" aria-hidden="true">手<br>记</div>
        <h2>等你配齐第一单</h2>
      </div>
    </div>
    <section class="town-book shop-side">
      <div class="shop-lead">
        <span class="town-kicker">老铺手记 · 仅自己可见</span>
        <span>已完成 {{ shop.completed }} / {{ shop.total }} 单</span>
      </div>
      <template v-if="page">
        <div class="shop-receipt" aria-live="polite">
          <div class="shop-stamp" aria-hidden="true">收讫</div>
          <h2>{{ fresh ? '一单两解，收齐啦' : page.pair.map(id => names[id]).join('、') }}</h2>
          <p>{{ page.day }}　·　{{ page.kinds }} 种　·　{{ page.total }} 两</p>
          <p v-if="fresh">两样招牌 · {{ page.pair.map(id => names[id]).join('、') }}</p>
          <p>把{{ difference(page.first, page.second, names) }}换成{{ difference(page.second, page.first, names) }}，一两不差。</p>
        </div>
        <nav v-if="shop.pages.length > 1" class="shop-paging" aria-label="翻阅老铺手记">
          <button type="button" aria-label="上一单" :disabled="index <= 0" @click="index--"><PetIcon name="chevron" /></button>
          <span>{{ index + 1 }} / {{ shop.pages.length }}</span>
          <button type="button" aria-label="下一单" :disabled="index === shop.pages.length - 1" @click="index++"><PetIcon name="chevron" /></button>
        </nav>
      </template>
      <template v-else>
        <h2>第一张订单还没交</h2>
        <p>挑两样招牌，给同一张订单配出两篮分量相等、配比不同的作物，就能收下第一页手记。</p>
      </template>
      <dl class="shop-progress" aria-label="按作物种类数查看成单进度">
        <div v-for="group in progress" :key="group.kinds">
          <dt>配 {{ group.kinds }} 种</dt>
          <dd><b>{{ group.done }}</b> / {{ group.total }}</dd>
        </div>
      </dl>
      <p class="shop-note">保留最近六单的配法。重玩会更新手记，完成数只记一次。</p>
      <div class="shop-next">
        <button type="button" class="town-cta" @click="$emit('close')">{{ shop.active ? '继续试排' : page ? '再出一题' : '去出题' }}</button>
        <button v-if="page && !shop.active" type="button" class="town-secondary" :disabled="store.blocked"
          @click="$emit('replay', page)">重玩这单</button>
      </div>
    </section>
  </div>
</template>
