<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import type { CultivationCatalog, CultivationGearItem, CultivationGearSlot, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import CultivationLook from './CultivationLook.vue'
import MaterialCost from './MaterialCost.vue'
import SparPanel from './SparPanel.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const sections = ['积分坊市','器室','衣橱','试剑台'] as const
const section = ref<typeof sections[number]>('积分坊市')
const gear = computed(() => props.player.gear), directory = computed(() => props.catalog.gear)
const slotNames: Record<CultivationGearSlot,string> = { weapon:'主手', robe:'法衣', relic:'本命法宝', outfit:'时装', dye:'配色' }
const entry = (id: string) => directory.value.items.find(i => i.id === id)
const held = (id: string) => gear.value.owned.find(i => i.id === id)
const tierName = (n: number) => props.catalog.realms.find(r => r.id === n)?.name
const combat = (i: CultivationGearItem) => ['weapon','robe','relic'].includes(i.slot)
const quote = shallowRef<CultivationGearItem | null>(null)
const preview = ref(''), tryItem = ref('')
const chosen = ref('bamboo-sword'), forgeRealm = ref(props.player.realm)
const selected = computed(() => entry(chosen.value))
const smithItems = computed(() => directory.value.items.filter(i => combat(i) && (i.source === 'craft' || held(i.id))))
const targetRealm = computed(() => held(chosen.value) ? held(chosen.value)!.realm + 1 : forgeRealm.value)
const wearable = computed(() => directory.value.items.filter(i => held(i.id)))
watch(selected, item => {
  if (item && forgeRealm.value < item.minRealm) forgeRealm.value = item.minRealm
})
watch(section, () => { quote.value = null; preview.value = '' })
watch(() => props.catalog, () => { quote.value = null })
function canBuy(i: CultivationGearItem) {
  return !held(i.id) && (!i.requires || !!held(i.requires)) && i.minRealm <= props.player.realm && gear.value.points >= i.price
}
function buy() {
  const q = quote.value
  if (props.locked || !q || !canBuy(q) || entry(q.id)?.revision !== q.revision || entry(q.id)?.price !== q.price) return
  quote.value = null
  emit('command',{ action:'gear-buy', item:q.id, revision:q.revision, price:q.price })
}
function tryOn(i: CultivationGearItem) {
  if (combat(i)) { tryItem.value = i.id; section.value = '试剑台'; return }
  preview.value = i.id
}
const look = computed(() => {
  const item = entry(preview.value)
  if (item?.slot === 'dye') return { outfit: item.requires || gear.value.equipped.outfit, dye:item.id }
  if (item?.slot === 'outfit') return { outfit:item.id, dye:'' }
  return { outfit:gear.value.equipped.outfit, dye:gear.value.equipped.dye }
})
function equip(i: CultivationGearItem) {
  emit('command',{ action:'gear-equip', slot:i.slot, item:gear.value.equipped[i.slot] === i.id ? '' : i.id })
}
</script>
<template>
  <nav class="cult-nav" aria-label="器室和坊市"><button v-for="s in sections" :key="s" :aria-current="section===s?'page':undefined" @click="section=s">{{ s }}</button></nav>
  <section v-if="section==='积分坊市'" class="cult-panel">
    <div class="cult-inline"><h2>积分坊市</h2><span>社区积分 <strong>{{ gear.points.toLocaleString('zh-CN') }}</strong></span></div>
    <p>永久兑换，战技须在衣橱的战斗装配中激活。器物后续用同阶材料和灵石重铸。</p>
    <ul class="cult-list"><li v-for="i in directory.items.filter(i => i.source==='points')" :key="i.id">
      <div><strong>{{ i.name }}</strong> · {{ slotNames[i.slot] }}<small>{{ i.description }}</small>
        <small>{{ tierName(i.minRealm) }}起 · {{ i.price.toLocaleString('zh-CN') }} 积分<span v-if="i.requires"> · 需拥有{{ entry(i.requires)?.name }}</span></small>
      </div>
      <div class="cult-actions">
        <button :disabled="i.minRealm > player.realm" @click="tryOn(i)">{{ combat(i) ? '试打' : '试穿' }}{{ i.name }}</button>
        <button :disabled="locked || !canBuy(i)" @click="quote=i">{{ held(i.id) ? '已拥有' : i.minRealm > player.realm ? '境界未解锁' : gear.points < i.price ? '积分不足' : '兑换' + i.name }}</button>
      </div>
      <form v-if="quote?.id===i.id" class="cult-confirm" aria-label="确认积分兑换" @submit.prevent="buy">
        <p>永久兑换「{{ i.name }}」，支付 {{ quote.price }} 社区积分，余额将为 {{ gear.points - quote.price }}。</p>
        <button type="submit" class="cult-primary" :disabled="locked || !canBuy(i)">确认支付 {{ quote.price }} 积分</button>
        <button type="button" @click="quote=null">取消</button>
      </form>
      <p v-if="preview===i.id" role="status" class="cult-preview">试穿 <CultivationLook :catalog="catalog" v-bind="look" /></p>
    </li></ul>
  </section>
  <section v-else-if="section==='器室'" class="cult-panel">
    <h2>打造与重铸</h2>
    <label>选择器物<select v-model="chosen"><option v-for="i in smithItems" :key="i.id" :value="i.id">{{ i.name }}</option></select></label>
    <template v-if="selected">
      <p>{{ selected.description }}</p>
      <p v-if="held(chosen)">已持有{{ tierName(held(chosen)!.realm) }}阶{{ selected.name }}。</p>
      <label v-else-if="selected.minRealm<=player.realm">打造境阶<select v-model="forgeRealm">
        <option v-for="r in catalog.realms.filter(r=>r.id>=selected!.minRealm && r.id<=player.realm)" :key="r.id" :value="r.id">{{ r.name }}</option>
      </select></label>
      <p v-if="held(chosen) && !tierName(targetRealm)">已重铸至最高境阶。</p>
      <p v-else-if="targetRealm>player.realm || selected.minRealm > player.realm">达到{{ tierName(Math.max(targetRealm,selected.minRealm)) }}后可继续。</p>
      <MaterialCost v-else :catalog="catalog" :player="player" :realm="targetRealm" :herb="directory.herb" :beast="directory.beast" :fee-units="directory.feeUnits" v-slot="{ affordable }">
        <button :disabled="locked || !affordable" @click="emit('command',{action:held(chosen)?'gear-reforge':'gear-forge',item:chosen,realm:targetRealm})">{{ held(chosen) ? '重铸' : '打造' }}{{ tierName(targetRealm) }}阶{{ selected!.name }}</button>
      </MaterialCost>
    </template>
  </section>
  <section v-else-if="section==='衣橱'" class="cult-panel">
    <h2>我的衣橱与装配</h2><p>当前装扮 <CultivationLook :catalog="catalog" :outfit="gear.equipped.outfit" :dye="gear.equipped.dye" /></p>
    <p>出战战技：{{ entry(gear.active)?.name || '未激活' }}。首次出手后，本场装配与战技锁定。</p>
    <p v-if="!wearable.length">还没有收藏。可以在器室打造第一把青竹飞剑。</p>
    <ul class="cult-list"><li v-for="i in wearable" :key="i.id">
      <div><strong>{{ i.name }}</strong> · {{ slotNames[i.slot] }} <span v-if="combat(i)">· {{ tierName(held(i.id)!.realm) }}阶</span><small>{{ i.description }}</small></div>
      <div class="cult-actions">
        <button :disabled="locked || !!(i.slot==='dye' && i.requires && gear.equipped.outfit!==i.requires)" @click="equip(i)">{{ gear.equipped[i.slot]===i.id ? '卸下' : '装备' }}{{ i.name }}</button>
        <button v-if="i.technique && gear.equipped[i.slot]===i.id" :disabled="locked" @click="emit('command',{action:'gear-attune',item:gear.active===i.id?'':i.id})">{{ gear.active===i.id?'关闭':'激活' }}{{ i.name }}战技</button>
      </div>
    </li></ul>
  </section>
  <SparPanel v-else :catalog="catalog" :player="player" :initial="tryItem" />
</template>
