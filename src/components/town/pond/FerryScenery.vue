<script setup lang="ts">
import { computed } from 'vue'
import type { Pond } from '@/api/v3-town-pond'
import { useTownPond } from '@/stores/townPond'
import FarmArt from '@/components/farm/FarmArt.vue'
import TownFixture from '../TownFixture.vue'

const props = defineProps<{ scene: NonNullable<Pond['ferry']['scenery']>; contributed: boolean }>()
const game = useTownPond()
const labels = { flowers: '花廊', lanterns: '河灯' }
const latest = computed(() => props.scene.months[0])
function vote(choice: keyof typeof labels) {
  if (!props.contributed || props.scene.choice || game.blocked) return
  const { month, week } = props.scene
  void game.submit('scenery', { month, week, choice }, {
    title: '本周选' + labels[choice] + '？', message: '这一票记在 ' + month + '。本周只能选一次，原来的共建次数不变。',
  })
}
</script>

<template>
  <section class="town-line town-col river-vote" aria-label="渡口月景">
    <div class="town-row"><h3>渡口月景</h3><small>{{ scene.month }}</small></div>
    <p v-if="!latest" class="town-small">来选第一处布置吧。两岸景色会跟着全镇的票数变化。</p>
    <template v-else>
      <small v-if="latest.month !== scene.month">本月还没有人选，沿用 {{ latest.month }} 的布置。</small>
      <div class="town-row"><b>花廊 {{ latest.flowers }} 票</b><b>河灯 {{ latest.lanterns }} 票</b></div>
      <div aria-hidden="true" class="ratio"><i :style="{ width: latest.flowers * 100 / (latest.flowers + latest.lanterns) + '%' }"></i></div>
    </template>
    <strong v-if="scene.choice">本周已选{{ labels[scene.choice] }}，下周一再来。</strong>
    <div v-else-if="contributed" class="town-row vote-options">
      <button v-for="(name, key) in labels" :key="key" type="button" class="town-secondary" :disabled="game.blocked" @click="vote(key)">
        <FarmArt v-if="key === 'flowers'" name="rose" /><TownFixture v-else name="sun" />选{{ name }}
      </button>
    </div>
    <small v-else>本周放灯船或完成点灯后，可以选一次花廊或河灯。</small>
    <small>每人每周一票，不增加共建次数。全镇只看汇总。</small>
    <details v-if="scene.months.length">
      <summary>看往期布置</summary>
      <div v-for="item in scene.months" :key="item.month" class="town-row">
        <b>{{ item.month }}</b><span>花廊 {{ item.flowers }} · 河灯 {{ item.lanterns }}</span>
      </div>
    </details>
  </section>
</template>

<style scoped>
.river-vote { font-size: 13px; gap: 7px; }
.river-vote summary { cursor: pointer; color: var(--town-green); font-weight: 700; padding-block: 5px; }
.vote-options button { flex: 1; padding-inline: 5px; }
.vote-options .farm-art, .vote-options .town-fixture { width: 29px; }
.ratio { border-radius: 8px; overflow: hidden; background: #e7a942; height: 8px; }
.ratio i { display: block; background: #458a6a; height: 100%; }
</style>
