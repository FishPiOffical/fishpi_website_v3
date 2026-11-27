<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import MaterialCost from './MaterialCost.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; mode: '丹房' | '行囊' }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const selected = ref('qi'), grade = ref(0)
const recipe = computed(() => props.catalog.pills.find(row => row.id === selected.value))
const supplies = computed(() => props.player.materials.find(row => row.realm === props.player.realm))
const chances = computed(() => props.catalog.odds[grade.value] ?? [])
const realmAt = (index: number) => props.catalog.realms.find(row => row.id === index)
function pillName(pill: string, realm: number) {
  return (pill === 'entry' && realmAt(realm)?.entryName) || props.catalog.pills.find(row => row.id === pill)?.name || pill
}
function stock(n: number) { return supplies.value?.catalysts[n] ?? 0 }
const availableGrade = computed(() => props.catalog.catalysts.reduce((best, _, i) => stock(i) > 0 ? i : best, -1))
function effect(pill: string, grade: number) {
  return props.player.previews.find(row => row.pill === pill && row.grade === grade)
}
function protectionDetail(pill: string, grade: number) {
  const { trial } = props.player
  const option = trial.options.find(o => o.guard === pill && o.grade === grade)
  if (props.player.ascended) return '已飞升。'
  if (!option) return '本关护劫效果暂不可用。'
  if (!option.consumes) return '本关必成，保留这枚丹药。'
  return `本关成功率 ${trial.chance}% → ${option.chance}%，实际增加 ${option.chance - trial.chance} 个百分点。`
}
function use(pill: string, realm: number, grade: number) { emit('command', { action: 'use', pill, realm, grade }) }
</script>

<template>
  <div v-if="mode === '丹房'" class="cult-split">
    <section class="cult-panel">
      <h2>个人丹炉</h2>
      <label>丹方
        <select v-model="selected"><option v-for="item in catalog.pills" :key="item.id" :value="item.id">{{ pillName(item.id, player.realm) }}</option></select>
      </label>
      <template v-if="recipe">
        <p>{{ recipe.description }}</p>
        <div class="cult-scroll"><table>
          <caption>{{ realmAt(player.realm)?.name }}阶 · {{ pillName(recipe.id, player.realm) }}药效</caption>
          <thead><tr><th scope="col">品质</th><th scope="col">药效</th></tr></thead>
          <tbody><tr v-for="(name, i) in catalog.grades" :key="name"><th scope="row">{{ name }}</th>
            <td>{{ recipe.effectLabels[i] }}</td>
          </tr></tbody>
        </table></div>
        <label>投入药引
          <select v-model="grade"><option v-for="(name, i) in catalog.catalysts" :key="name" :value="i">{{ name }}（持有 {{ stock(i) }}）</option></select>
        </label>
        <ul class="cult-odds" aria-label="本炉成丹概率">
          <li v-for="(chance, i) in chances" :key="i">{{ catalog.grades[i] }} <strong>{{ chance }}%</strong></li>
        </ul>
        <p v-if="chances.some(n => n > 0)">保底{{ catalog.grades[chances.findIndex(n => n > 0)] }}，每炉一枚。</p>
        <MaterialCost :catalog="catalog" :player="player" :realm="player.realm" :herb="recipe.herb" :beast="recipe.beast" :fee-units="recipe.feeUnits" :grade="grade" :catalysts="1" v-slot="{ affordable, herbsAndFeeReady }">
          <p v-if="availableGrade >= 0 && herbsAndFeeReady">用现有药材直接开炉，最高可保底{{ catalog.grades[catalog.odds[availableGrade]?.findIndex(n => n > 0) ?? -1] }}。</p>
          <button class="cult-primary" :disabled="locked || !affordable" @click="emit('command', { action: 'refine', realm: player.realm, pill: selected, grade })">开炉炼丹</button>
        </MaterialCost>
      </template>
    </section>
    <section class="cult-panel">
      <h2>同阶药材</h2>
      <p>{{ catalog.world.regions.find(r => r.id === player.realm)?.name }} · {{ catalog.world.regions.find(r => r.id === player.realm)?.source }}</p>
      <p v-if="supplies">{{ realmAt(player.realm)?.herbName }} {{ supplies.herb }} 份 · {{ realmAt(player.realm)?.beastName }} {{ supplies.beast }} 份</p>
      <ul class="cult-list"><li v-for="(name, i) in catalog.catalysts" :key="name">
        <span>{{ name }} · {{ stock(i) }} 份</span>
        <button v-if="i < 3" :disabled="locked || stock(i) < 4" @click="emit('command', { action: 'synthesize', realm: player.realm, grade: i })">4 合 1 · {{ catalog.catalysts[i + 1] }}</button>
      </li></ul>
    </section>
  </div>
  <section v-else class="cult-panel">
    <h2>丹药行囊</h2>
    <p>灵宠兽粮 <strong>{{ player.food }}</strong> 份。带宠物出战时可选喂食。</p>
    <p v-if="!player.inventory.length">行囊里还没有丹药。可以去丹房选一张丹方开炉。</p>
    <ul v-else class="cult-list">
      <li v-for="stack in player.inventory" :key="[stack.realm, stack.pill, stack.grade].join('-')">
        <div><strong>{{ realmAt(stack.realm)?.name }}阶 · {{ catalog.grades[stack.grade] }}{{ pillName(stack.pill, stack.realm) }}</strong> × {{ stack.quantity }}
          <template v-if="stack.realm !== player.realm">
            <small>{{ catalog.pills.find(p => p.id === stack.pill)?.effectLabels[stack.grade] }}</small>
            <small>适用于{{ realmAt(stack.realm)?.name }}境</small>
          </template>
          <template v-else-if="['guard', 'violet'].includes(stack.pill)">
            <small>{{ catalog.pills.find(p => p.id === stack.pill)?.effectLabels[stack.grade] }}</small>
            <small>{{ protectionDetail(stack.pill, stack.grade) }}在洞府渡劫时选择。</small>
          </template>
          <template v-else><small>{{ effect(stack.pill, stack.grade)?.detail }}</small>
            <small v-if="!effect(stack.pill, stack.grade)?.usable">{{ effect(stack.pill, stack.grade)?.reason }}</small></template>
        </div>
        <button v-if="!['guard', 'violet'].includes(stack.pill)" :disabled="locked || stack.realm !== player.realm || !effect(stack.pill, stack.grade)?.usable" @click="use(stack.pill, stack.realm, stack.grade)">{{ stack.pill === 'entry' ? '开启突破' : '服用' }}</button>
      </li>
    </ul>
  </section>
</template>
