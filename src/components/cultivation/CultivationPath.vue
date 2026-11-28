<script setup lang="ts">
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import { formatDateTime } from '@/utils/time'
import { planAlchemyPreparation } from './alchemyPreparation'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; expanded?: boolean }>()
const emit = defineEmits<{
  recipe: []
  inventory: [pill: string, grade: number]
  trial: []
  map: [region: number]
  history: []
  details: []
  formation: []
}>()
const realm = computed(() => props.catalog.realms.find(r => r.id === props.player.realm))
const entryName = computed(() => realm.value?.entryName ?? '引境丹')
const remaining = computed(() => Math.max(0, props.player.threshold - props.player.xp))
const entry = computed(() => props.player.inventory.filter(row => row.realm === props.player.realm
  && row.pill === 'entry' && row.quantity > 0).sort((a, b) => a.grade - b.grade)[0])
const recovery = computed(() => props.player.previews.find(row => row.pill === 'recovery' && row.usable
  && props.player.inventory.some(stock => stock.realm === props.player.realm && stock.pill === row.pill && stock.grade === row.grade && stock.quantity > 0)))
const nextRealm = computed(() => props.catalog.realms.find(r => r.id === props.player.realm + 1)?.name ?? (props.player.realm === 8 ? '飞升' : '下个境界'))
const recipe = computed(() => props.catalog.pills.find(item => item.id === 'entry'))
const preparation = computed(() => recipe.value && planAlchemyPreparation(props.catalog, props.player, recipe.value, 0))
const step = computed(() => {
  const p = props.player
  if (p.ascended) return { title: '天门已开', detail: '九境已历尽。回看每一次突破，或回到旧地图，把未走过的路补进手记。', label: '回顾九境', run: () => emit('history') }
  if (p.trial.opened) {
    if (p.trial.readyAt > p.serverNow) {
      const pill = recovery.value
      return { title: '渡劫后调息', detail: '修为已经保留，调息至 ' + formatDateTime(p.trial.readyAt) + '。', label: pill ? '查看归元丹' : '查看下次渡劫', run: () => pill ? emit('inventory', pill.pill, pill.grade) : emit('trial') }
    }
    return { title: '准备' + nextRealm.value + '突破', detail: '引境丹的药力已经锁定。查看可用的护劫丹和本次成功率，再决定何时突破。', summary: p.trial.guaranteed ? '本关必成，护劫丹全部保留。' : '无护劫丹成功率 ' + p.trial.chance + '%。', label: '查看突破', run: () => emit('trial') }
  }
  if (remaining.value > 0 && !p.hunting && p.formation?.mode !== 'meditate') return { title: '出门历练', detail: '选一张地图，独行或带灵宠出发。修为和物资在历练时累积，离线最多累计 ' + props.catalog.offlineHours + ' 小时。', summary: '独行或带灵宠，离线最多累计 ' + props.catalog.offlineHours + ' 小时。', label: '选择历练地点', run: () => emit('map', p.expedition?.region ?? p.realm) }
  if (entry.value && !remaining.value) {
    const grade = entry.value.grade
    return { title: '服丹开启' + nextRealm.value + '突破', detail: '本境已修满，行囊里有' + entryName.value + '。可在服用前比较不同品质的实际加成。', label: '前往行囊', run: () => emit('inventory','entry',grade) }
  }
  const progress = remaining.value ? '距离大圆满还差 ' + remaining.value.toLocaleString('zh-CN') + ' 修为。' : '本境修为已满。'
  if (!entry.value) {
    if (!recipe.value) return { title: '查看本境历练', detail: progress + '当前目录没有提供本关引境丹方。', label: '查看历练地图', run: () => emit('map',p.realm) }
    const hours = preparation.value?.hours
    const supply = hours === 0 ? '现有材料已够开炉。' : typeof hours === 'number' ? '按固定巡猎产出，最多还需 ' + hours + ' 个有效小时备齐普通药引这一炉。' : '在丹房查看材料和产地。'
    return { title: '为' + nextRealm.value + '备一枚' + entryName.value, detail: progress + supply, label: '查看这张丹方', run: () => emit('recipe') }
  }
  if (p.formation?.mode === 'meditate') return { title: '打坐修至大圆满', detail: progress + entryName.value + '已备好，修满后即可服用。', label: '查看聚灵阵', run: () => emit('formation') }
  return { title: '修至本境大圆满', detail: progress + entryName.value + '已备好，修满后即可服用。', label: '查看历练地图', run: () => emit('map', p.expedition?.region ?? p.realm) }
})
</script>
<template>
  <section class="cult-path" :aria-label="expanded ? '修行指引' : '下一步修行'">
    <div>
      <button v-if="!expanded" type="button" class="path-detail-link" aria-haspopup="dialog" aria-label="查看完整修行指引" @click="emit('details')">下一步修行 <span aria-hidden="true">ⓘ</span></button>
      <h2>{{ step.title }}</h2><p>{{ expanded ? step.detail : step.summary ?? step.detail }}</p>
    </div>
    <button class="cult-primary" :disabled="locked" @click="step.run()">{{ step.label }} <span aria-hidden="true">→</span></button>
  </section>
</template>
