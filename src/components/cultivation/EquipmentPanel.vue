<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import type { CultivationCatalog, CultivationGearItem, CultivationGearSlot, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import CultivationLook from './CultivationLook.vue'
import GearIcon from './GearIcon.vue'
import MaterialCost from './MaterialCost.vue'
import PaperDollWardrobe from './PaperDollWardrobe.vue'
import SparPanel from './SparPanel.vue'
import PetSparPanel from './PetSparPanel.vue'
import { playerLookFromGear, wearOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const sections = ['积分坊市','器室','衣橱','试剑台'] as const
const battleSlots = ['weapon', 'robe', 'relic'] as const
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
  const outfit = item?.slot === 'outfit' ? item.id : item?.requires || gear.value.equipped.outfit
  const dye = item?.slot === 'dye' ? item.id : ''
  const current = playerLookFromGear(gear.value)
  const paperDoll = outfit === 'fisher' ? wearOutfit(current, 'fisher') : outfit === '' ? wearOutfit(current, 'robe') : undefined
  return { outfit, dye, paperDoll }
})
function equip(i: CultivationGearItem) {
  emit('command',{ action:'gear-equip', slot:i.slot, item:gear.value.equipped[i.slot] === i.id ? '' : i.id })
}
</script>
<template>
  <nav class="cult-nav" aria-label="器室和坊市"><button v-for="s in sections" :key="s" :aria-current="section===s?'page':undefined" @click="section=s">{{ s }}</button></nav>
  <section v-if="section==='积分坊市'" class="cult-panel market">
    <div class="cult-inline market-heading"><h2>积分坊市</h2><span>社区积分 <strong>{{ gear.points.toLocaleString('zh-CN') }}</strong></span></div>
    <p>永久兑换，战技须在衣橱的战斗装配中激活。器物后续用同阶材料和灵石重铸。</p>
    <ul class="market-list"><li v-for="i in directory.items.filter(i => i.source==='points')" :key="i.id">
      <div class="stall-heading"><GearIcon :item="i" :catalog="catalog" /><div><small>{{ slotNames[i.slot] }} · {{ tierName(i.minRealm) }}起</small><h3>{{ i.name }}</h3></div></div>
      <div class="stall-detail"><p>{{ i.description }}</p>
        <strong>{{ i.price.toLocaleString('zh-CN') }} 积分</strong><small v-if="i.requires">需拥有{{ entry(i.requires)?.name }}</small>
      </div>
      <div class="cult-actions">
        <button :disabled="i.minRealm > player.realm" @click="tryOn(i)">{{ combat(i) ? '试打' : '试穿' }}{{ i.name }}</button>
        <button :disabled="locked || !canBuy(i)" @click="quote=i">{{ held(i.id) ? '已拥有' : i.minRealm > player.realm ? '境界未解锁' : i.requires && !held(i.requires) ? '缺少对应时装' : gear.points < i.price ? '积分不足' : '兑换' + i.name }}</button>
      </div>
      <form v-if="quote?.id===i.id" class="cult-confirm" aria-label="确认积分兑换" @submit.prevent="buy">
        <p>永久兑换「{{ i.name }}」，支付 {{ quote.price }} 社区积分，余额将为 {{ gear.points - quote.price }}。</p>
        <button type="submit" class="cult-primary" :disabled="locked || !canBuy(i)">确认支付 {{ quote.price }} 积分</button>
        <button type="button" @click="quote=null">取消</button>
      </form>
      <p v-if="preview===i.id" role="status" class="cult-preview preview-look">试穿 <CultivationLook :catalog="catalog" v-bind="look" large /></p>
    </li></ul>
  </section>
  <section v-else-if="section==='器室'" class="cult-panel forge">
    <h2>打造与重铸</h2>
    <label>选择器物<select v-model="chosen"><option v-for="i in smithItems" :key="i.id" :value="i.id">{{ i.name }}</option></select></label>
    <template v-if="selected">
      <div class="forge-view"><GearIcon :catalog="catalog" :item="selected" /><p>{{ selected.description }}</p></div>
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
  <section v-else-if="section==='衣橱'" class="cult-panel wardrobe">
    <h2>我的衣橱与装配</h2>
    <PaperDollWardrobe :catalog="catalog" :gear="gear" :locked="locked" @command="emit('command', $event)" />
    <div class="wardrobe-display">
      <div class="dressed"><CultivationLook :catalog="catalog" :outfit="gear.equipped.outfit" :dye="gear.equipped.dye" :paper-doll="gear.paperDoll" large /></div>
      <div><h3>当前装扮与战斗装配</h3><dl class="loadout">
        <template v-for="slot in battleSlots" :key="slot"><dt>{{ slotNames[slot] }}</dt><dd>{{ entry(gear.equipped[slot])?.name || gear.equipped[slot] || '未装备' }}</dd></template>
      </dl>
      <p>出战战技：{{ entry(gear.active)?.name || '未激活' }}。首次出手后，本场装配与战技锁定。</p></div>
    </div>
    <p v-if="!wearable.length">还没有收藏。可以在器室打造第一把青竹飞剑。</p>
    <ul class="cult-list"><li v-for="i in wearable" :key="i.id">
      <div class="wearable"><GearIcon :item="i" :catalog="catalog" /><div><strong>{{ i.name }}</strong> · {{ slotNames[i.slot] }} <span v-if="combat(i)">· {{ tierName(held(i.id)!.realm) }}阶</span><small>{{ i.description }}</small></div></div>
      <div class="cult-actions">
        <button :disabled="locked || !!(i.slot==='dye' && i.requires && gear.equipped.outfit!==i.requires)" @click="equip(i)">{{ gear.equipped[i.slot]===i.id ? '卸下' : '装备' }}{{ i.name }}</button>
        <button v-if="i.technique && gear.equipped[i.slot]===i.id" :disabled="locked" @click="emit('command',{action:'gear-attune',item:gear.active===i.id?'':i.id})">{{ gear.active===i.id?'关闭':'激活' }}{{ i.name }}战技</button>
      </div>
    </li></ul>
  </section>
  <template v-else>
    <SparPanel :catalog="catalog" :player="player" :initial="tryItem" />
    <PetSparPanel v-if="catalog.petSpecialties?.length" :catalog="catalog" :player="player" />
  </template>
</template>
<style scoped>
.market { container: market / inline-size; }
.market-heading { border-block-end: 1px solid var(--fp-border); padding-block-end: .8rem; }
.market-heading h2 { margin: 0; }
.market-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); padding: 0; list-style: none; gap: 1rem; }
.market-list > li { display: flex; flex-direction: column; align-items: stretch; gap: .65rem; padding: 1rem; border: 1px solid var(--fp-border); border-radius: .35rem; }
.stall-heading, .wearable, .forge-view { display: flex; align-items: center; gap: .9rem; }
.stall-heading { --gear-width: 5rem; }
.stall-heading h3, .wardrobe-display h3 { margin: .2rem 0; }
.stall-detail { flex: 1; }
.stall-detail p { margin: 0 0 .6rem; }
.preview-look { display: grid; justify-items: center; gap: .3rem; }
.forge-view { --gear-width: 7rem; margin-block: 1rem; }
.forge-view p { margin: 0; }
.wardrobe-display { display: grid; grid-template-columns: minmax(6rem, 1fr) minmax(0, 1.5fr); align-items: center; gap: clamp(1rem, 3vw, 2.25rem); padding-block: 1rem; }
.dressed { text-align: center; background: radial-gradient(ellipse at center, #82a89326, transparent 72%); }
.loadout { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .35rem .75rem; margin: .75rem 0; }
.loadout dt { color: var(--fp-muted); }
.loadout dd { margin: 0; }
@container market (max-width: 32rem) {
  .market-list { grid-template-columns: minmax(0, 1fr); }
  .market-list > li { border-inline: 0; border-block-end: 0; border-radius: 0; padding-inline: 0; }
}
@media (pointer: coarse) {
  .market button, .forge :deep(button), .forge select, .wardrobe button { min-block-size: 44px; }
}
</style>
