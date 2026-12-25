<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFarmStore } from '@/stores/farm'
import type { Farm } from '@/api/v3-farm'
import type { SeedCounts } from '@/api/v3-farm-mix'
import { seedCost, seedCounts, type SeedFair } from '@/api/v3-farm-seed-fair'
import SeedBoard from './SeedBoard.vue'
import SeedSeals from './SeedSeals.vue'

const props = defineProps<{ farm: Farm; fair: SeedFair; finished: boolean }>()
defineEmits<{ mix: [counts: SeedCounts]; close: [] }>()
const store = useFarmStore()
const offset = ref(0)
const page = computed(() => props.fair.pages.at(-1 - offset.value))
</script>

<template>
  <div class="seed-main">
    <SeedBoard :crops="farm.crops" :plots="page?.plots" :top="page?.top" :bottom="page?.bottom">
      试完第一袋，就有自己的种法了。
    </SeedBoard>
    <section class="town-book seed-brief">
      <div class="seed-intro" aria-live="polite">
        <div class="town-row">
          <span class="town-kicker">{{ finished && !offset ? '试种完成' : '种子手记' }} · 仅自己可见</span>
          <small v-if="page">{{ page.day }}</small>
        </div>
        <template v-if="page">
          <h2>{{ page.gold ? '这袋省到了底！' : '这茬留种正合适' }}</h2>
          <p>第 {{ page.top }}、{{ page.bottom }} 格留种，省下 {{ seedCost(farm.crops, page.plots) - page.cost }}，本钱只要 <b>{{ page.cost }}</b>。</p>
        </template>
        <template v-else>
          <h2>等你写下第一笔</h2>
          <p>每次过关，换上的作物就会盖印。把整袋的本钱压到最低，印子还会变成金色。</p>
        </template>
      </div>
      <div v-if="fair.pages.length > 1" class="town-row">
        <button type="button" class="town-secondary" :disabled="offset + 1 >= fair.pages.length" @click="offset++">较早一页</button>
        <span>{{ fair.pages.length - offset }} / {{ fair.pages.length }}</span>
        <button type="button" class="town-secondary" :disabled="!offset" @click="offset--">较新一页</button>
      </div>
      <SeedSeals :crops="farm.crops" :seals="fair.seals" />
      <p class="seed-advice">只保留最近六页。种子印会一直留着，金印不会降级。</p>
      <button type="button" class="town-cta" @click="$emit('close')">{{ fair.active ? '继续这轮试种' : '去选种袋' }}</button>
      <template v-if="page && farm.mix">
        <button type="button" class="town-secondary" :disabled="store.blocked" @click="$emit('mix', seedCounts(page.plots))">带去混种预览</button>
        <small>只带作物和数量，实际播种要在农场另行确认。</small>
      </template>
    </section>
  </div>
</template>
