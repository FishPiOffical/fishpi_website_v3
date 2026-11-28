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
const marketSelection = ref('')
const marketItems = computed(() => directory.value.items.filter(item => item.source === 'points'))
const marketItem = computed(() => marketItems.value.find(item => item.id === marketSelection.value) ?? marketItems.value[0])
const outfitView = ref<'outfit' | 'face' | 'loadout'>('outfit')
const sparView = ref<'gear' | 'pet'>('gear')
const slotNames: Record<CultivationGearSlot,string> = { weapon:'主手', robe:'法衣', relic:'本命法宝', outfit:'时装', dye:'配色' }
const entry = (id: string) => directory.value.items.find(i => i.id === id)
const marketRequirement = computed(() => entry(marketItem.value?.requires ?? ''))
const equippedSlots = computed(() => battleSlots.map(slot => {
  const id = gear.value.equipped[slot]
  return { slot, id, item: entry(id) }
}))
const held = (id: string) => gear.value.owned.find(i => i.id === id)
const tierName = (n: number) => props.catalog.realms.find(r => r.id === n)?.name
const combat = (i: CultivationGearItem) => ['weapon','robe','relic'].includes(i.slot)
function gearDetail(item: CultivationGearItem) {
  return [item.description,
    item.technique && '在衣橱的战斗装配中激活战技，首次出手后本场锁定。',
    combat(item) && '可用目标境阶的材料和灵石重铸。',
  ].filter(Boolean).join('\n')
}
const quote = shallowRef<CultivationGearItem | null>(null)
const preview = ref(''), tryItem = ref('')
const chosen = ref('bamboo-sword'), forgeRealm = ref(props.player.realm)
const selected = computed(() => entry(chosen.value))
const smithItems = computed(() => directory.value.items.filter(i => combat(i) && (i.source === 'craft' || held(i.id))))
const targetRealm = computed(() => held(chosen.value) ? held(chosen.value)!.realm + 1 : forgeRealm.value)
const loadoutSelection = ref('')
const wearable = computed(() => directory.value.items.filter(i => held(i.id)))
const loadoutItem = computed(() => wearable.value.find(item => item.id === loadoutSelection.value) ?? wearable.value[0])
watch(selected, item => {
  if (item && forgeRealm.value < item.minRealm) forgeRealm.value = item.minRealm
})
watch([section, () => marketItem.value?.id], () => { quote.value = null; preview.value = '' })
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
  if (combat(i)) { tryItem.value = i.id; sparView.value = 'gear'; section.value = '试剑台'; return }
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
  <nav class="cult-tools" aria-label="炼器坊操作"><button v-for="s in sections" :key="s" type="button" :aria-pressed="section === s" @click="section=s">{{ s }}</button></nav>
  <section v-if="section==='积分坊市'" class="cult-panel market">
    <div class="cult-inline market-heading"><h2>积分坊市</h2><span>社区积分 <strong>{{ gear.points.toLocaleString('zh-CN') }}</strong></span></div>
    <template v-if="marketItem">
      <label>选择商品<select name="market-item" :value="marketItem.id" @change="marketSelection = ($event.target as HTMLSelectElement).value">
        <option v-for="i in marketItems" :key="i.id" :value="i.id">{{ i.name }} · {{ i.price.toLocaleString('zh-CN') }} 积分</option>
      </select></label>
      <article class="market-item">
        <div class="stall-art" tabindex="0" role="group" :aria-label="marketItem.name" :data-item-name="marketItem.name" :aria-description="gearDetail(marketItem)">
          <div v-if="preview === marketItem.id" role="status" class="preview-look"><small>试穿中</small><CultivationLook :catalog="catalog" v-bind="look" large /></div>
          <GearIcon v-else :item="marketItem" :catalog="catalog" />
        </div>
        <div class="stall-detail">
          <small>{{ slotNames[marketItem.slot] }} · {{ tierName(marketItem.minRealm) }}起</small>
          <h3>{{ marketItem.name }}</h3>
          <p class="market-price"><strong>{{ marketItem.price.toLocaleString('zh-CN') }} 社区积分</strong> · 永久</p>
          <small v-if="marketItem.requires" class="required-item" :tabindex="marketRequirement ? 0 : undefined"
            :data-item-name="marketRequirement?.name" :aria-description="marketRequirement && gearDetail(marketRequirement)">需拥有 <GearIcon v-if="marketRequirement" :item="marketRequirement" :catalog="catalog" /> {{ marketRequirement?.name ?? marketItem.requires }}</small>
          <div class="cult-actions">
            <button type="button" :disabled="marketItem.minRealm > player.realm" @click="tryOn(marketItem)">{{ combat(marketItem) ? '试打' : '试穿' }}{{ marketItem.name }}</button>
            <button type="button" class="cult-primary" :disabled="locked || !canBuy(marketItem)" @click="quote = marketItem">{{ held(marketItem.id) ? '已拥有' : marketItem.minRealm > player.realm ? '境界未解锁' : marketItem.requires && !held(marketItem.requires) ? '缺少对应时装' : gear.points < marketItem.price ? '积分不足' : '兑换' + marketItem.name }}</button>
          </div>
        </div>
      </article>
      <form v-if="quote?.id === marketItem.id" class="cult-confirm" aria-label="确认积分兑换" @submit.prevent="buy">
        <p>永久兑换「{{ marketItem.name }}」，支付 {{ quote.price }} 社区积分，余额将为 {{ gear.points - quote.price }}。</p>
        <button type="submit" class="cult-primary" :disabled="locked || !canBuy(marketItem)">确认支付 {{ quote.price }} 积分</button>
        <button type="button" @click="quote=null">取消</button>
      </form>
    </template>
    <p v-else>坊市暂无可兑换的器物。</p>
  </section>
  <section v-else-if="section==='器室'" class="cult-panel forge">
    <h2>打造与重铸</h2>
    <label>选择器物<select v-model="chosen"><option v-for="i in smithItems" :key="i.id" :value="i.id">{{ i.name }}</option></select></label>
    <template v-if="selected">
      <div class="forge-view" tabindex="0" :data-item-name="selected.name" :aria-description="gearDetail(selected)">
        <GearIcon :catalog="catalog" :item="selected" /><div><small>{{ slotNames[selected.slot] }}</small><strong>{{ selected.name }}</strong></div>
      </div>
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
    <div class="cult-tools" role="group" aria-label="衣橱操作">
      <button type="button" :aria-pressed="outfitView === 'outfit'" @click="outfitView = 'outfit'">换装</button>
      <button type="button" :aria-pressed="outfitView === 'face'" @click="outfitView = 'face'">捏脸</button>
      <button type="button" :aria-pressed="outfitView === 'loadout'" @click="outfitView = 'loadout'">战斗装配</button>
    </div>
    <PaperDollWardrobe v-show="outfitView !== 'loadout'" :view="outfitView" :catalog="catalog" :gear="gear" :locked="locked" @command="emit('command', $event)" />
    <template v-if="outfitView === 'loadout'">
      <div class="wardrobe-display">
        <div class="dressed"><CultivationLook :catalog="catalog" :outfit="gear.equipped.outfit" :dye="gear.equipped.dye" :paper-doll="gear.paperDoll" large /></div>
        <div><h3>当前装扮与战斗装配</h3><dl class="loadout">
          <template v-for="{ slot, id, item } in equippedSlots" :key="slot">
            <dt>{{ slotNames[slot] }}</dt><dd :tabindex="item ? 0 : undefined" :data-item-name="item?.name" :aria-description="item && gearDetail(item)"><GearIcon v-if="item" :item="item" :catalog="catalog" /> {{ item?.name || id || '未装备' }}</dd>
          </template>
        </dl>
        <p>出战战技：{{ entry(gear.active)?.name || '未激活' }}。首次出手后，本场装配与战技锁定。</p></div>
      </div>
      <p v-if="!wearable.length">还没有收藏。可以在器室打造第一把青竹飞剑。</p>
      <div v-if="loadoutItem" class="loadout-picker">
        <label>选择持有物<select name="loadout-item" :value="loadoutItem.id" @change="loadoutSelection = ($event.target as HTMLSelectElement).value">
          <option v-for="i in wearable" :key="i.id" :value="i.id">{{ i.name }} · {{ slotNames[i.slot] }}</option>
        </select></label>
        <div class="wearable" tabindex="0" :data-item-name="loadoutItem.name" :aria-description="gearDetail(loadoutItem)">
          <GearIcon :item="loadoutItem" :catalog="catalog" /><div><strong>{{ loadoutItem.name }}</strong><span v-if="combat(loadoutItem)"> · {{ tierName(held(loadoutItem.id)!.realm) }}阶</span></div>
        </div>
        <small v-if="loadoutItem.slot === 'dye' && loadoutItem.requires && gear.equipped.outfit !== loadoutItem.requires">需先装备{{ entry(loadoutItem.requires)?.name ?? loadoutItem.requires }}。</small>
        <div class="cult-actions">
          <button :disabled="locked || !!(loadoutItem.slot === 'dye' && loadoutItem.requires && gear.equipped.outfit !== loadoutItem.requires)" @click="equip(loadoutItem)">{{ gear.equipped[loadoutItem.slot] === loadoutItem.id ? '卸下' : '装备' }}{{ loadoutItem.name }}</button>
          <button v-if="loadoutItem.technique && gear.equipped[loadoutItem.slot] === loadoutItem.id" :disabled="locked" @click="emit('command', {action:'gear-attune', item:gear.active === loadoutItem.id ? '' : loadoutItem.id})">{{ gear.active === loadoutItem.id ? '关闭' : '激活' }}{{ loadoutItem.name }}战技</button>
        </div>
      </div>
    </template>
  </section>
  <template v-else>
    <div v-if="catalog.petSpecialties?.length" class="cult-tools" role="group" aria-label="试剑项目">
      <button type="button" :aria-pressed="sparView === 'gear'" @click="sparView = 'gear'">装备试打</button>
      <button type="button" :aria-pressed="sparView === 'pet'" @click="sparView = 'pet'">灵宠试打</button>
    </div>
    <SparPanel v-show="sparView === 'gear' || !catalog.petSpecialties?.length" :catalog="catalog" :player="player" :initial="tryItem" />
    <PetSparPanel v-if="catalog.petSpecialties?.length" v-show="sparView === 'pet'" :catalog="catalog" :player="player" />
  </template>
</template>
<style scoped>
.market-heading { border-block-end: 1px solid var(--fp-border); padding-block-end: .65rem; }
.market-heading h2, .stall-detail h3, .wardrobe-display h3 { margin: 0; }
.market-item { display: grid; grid-template-columns: minmax(4.5rem, 1fr) minmax(0, 2fr); align-items: center; gap: clamp(.8rem, 3vw, 1.7rem); padding-block: .45rem; }
.stall-art { display: grid; place-items: center; align-self: stretch; background: var(--fp-surface-subtle); border-radius: .4rem; }
.stall-art :deep(.gear-icon) { width: min(90%, 10rem); }
.market-price { margin: .35rem 0; }
.stall-detail .cult-actions { display: flex; margin-top: .65rem; }
.wearable, .forge-view { display: flex; align-items: center; gap: .9rem; }
.preview-look { display: grid; width: 100%; justify-items: center; text-align: center; }
.preview-look :deep(.avatar-large) { width: min(100%, 9rem); height: auto; aspect-ratio: 1; }
.preview-look :deep(.dress) { width: 100%; justify-content: center; }
.preview-look :deep(.dress-art) { max-width: 100%; }
.forge-view { --gear-width: 7rem; margin-block: 1rem; }
.wardrobe-display { display: grid; grid-template-columns: minmax(6rem, 1fr) minmax(0, 1.5fr); align-items: center; gap: clamp(1rem, 3vw, 2.25rem); padding-block: 1rem; }
.dressed { text-align: center; background: radial-gradient(ellipse at center, #82a89326, transparent 72%); }
.loadout-picker { padding-top: .65rem; border-top: 1px solid var(--fp-border); }
.loadout { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .35rem .75rem; margin: .75rem 0; }
.loadout dt { color: var(--fp-muted); }
.loadout dd { margin: 0; }
.loadout dd, .required-item { --gear-width: 1.7rem; }
@media (pointer: coarse) {
  .market button, .forge :deep(button), .forge select, .wardrobe button { min-block-size: 44px; }
}
</style>
