<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import type { CultivationCatalog, CultivationDrawGear, CultivationGearItem, CultivationGearSlot, CultivationInput, CultivationMark, CultivationState } from '@/api/v3-cultivation'
import GearFittingMirror from './GearFittingMirror.vue'
import GearIcon from './GearIcon.vue'
import PaperDollWardrobe from './PaperDollWardrobe.vue'
import SparPanel from './SparPanel.vue'
import PetSparPanel from './PetSparPanel.vue'
import { gearForgeCost, gearItemDescription } from './gearDetails'
import { craftMaterialCost } from './materialDescription'
import MaterialIcon from './MaterialIcon.vue'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; initialItem?: CultivationDrawGear }>()
const emit = defineEmits<{ command: [input: CultivationInput]; draw: [id: CultivationDrawGear] }>()
const sections = ['器室', '积分坊市', '衣橱', '试剑台'] as const
const section = ref<typeof sections[number]>(props.initialItem === 'bamboo-traveler' ? '衣橱' : props.initialItem === 'mist-bell' ? '试剑台' : '器室')
const outfitView = ref<'outfit' | 'face' | 'loadout'>('outfit')
const sparView = ref<'gear' | 'pet'>('gear')
const sparItem = ref<string>(props.initialItem ?? '')
const sparMark = ref<CultivationMark>()
const selectedId = ref('')
const forgeRealm = ref(props.player.realm)
const quote = shallowRef<Pick<CultivationGearItem, 'id' | 'revision' | 'price'> | null>(null)
const cancelPayment = ref<HTMLButtonElement | null>(null)
const exchange = ref<HTMLButtonElement | null>(null)
let previewTrigger: HTMLButtonElement | null = null

const gear = computed(() => props.player.gear)
const directory = computed(() => props.catalog.gear.items)
const battleSlots = ['weapon', 'robe', 'relic'] as const
const slotNames: Record<CultivationGearSlot, string> = { weapon: '主手', robe: '法衣', relic: '本命法宝', outfit: '时装', dye: '配色' }
const entry = (id: string) => directory.value.find(i => i.id === id)
const held = (id: string) => gear.value.owned.find(i => i.id === id)
const tierName = (n: number) => props.catalog.realms.find(r => r.id === n)?.name
const combat = (i: CultivationGearItem) => i.slot === 'weapon' || i.slot === 'robe' || i.slot === 'relic'
const equippedSlots = computed(() => battleSlots.map(slot => {
  const id = gear.value.equipped[slot]
  return { slot, id, item: entry(id) }
}))
const rack = computed(() => section.value === '器室' || section.value === '积分坊市' || (section.value === '衣橱' && outfitView.value === 'loadout'))
const items = computed(() => {
  if (section.value === '器室') return directory.value.filter(combat)
  if (section.value === '积分坊市') return directory.value.filter(i => i.source === 'points')
  return directory.value.filter(i => held(i.id))
})
const selected = computed(() => items.value.find(i => i.id === selectedId.value))
const owned = computed(() => selected.value && held(selected.value.id))
const markRecipe = computed(() => props.catalog.gear.marks?.find(row => row.slot === selected.value?.slot))
const markCost = computed(() => markRecipe.value && craftMaterialCost(props.catalog, props.player, markRecipe.value.realm,
  { herb: 0, beast: 0, feeUnits: 0, reagents: markRecipe.value.cost }))
const drawTarget = computed(() => props.catalog.artifacts?.gearTargets?.find(row => row.id === selected.value?.id))
const isWorn = computed(() => !!selected.value && gear.value.equipped[selected.value.slot] === selected.value.id)
const forgeable = computed(() => section.value === '器室' && !!selected.value && (owned.value || selected.value.source === 'craft'))
const targetRealm = computed(() => owned.value ? owned.value.realm + 1 : forgeRealm.value)
const targetTier = computed(() => tierName(targetRealm.value))
const cost = computed(() => forgeable.value && targetTier.value ? gearForgeCost(props.catalog, props.player, targetRealm.value) : undefined)
const atForge = computed(() => forgeable.value && !!targetTier.value && targetRealm.value <= props.player.realm
  && !!selected.value && targetRealm.value >= selected.value.minRealm)
const dyeBlocked = computed(() => selected.value?.slot === 'dye' && !!selected.value.requires
  && gear.value.equipped.outfit !== selected.value.requires && !isWorn.value)
function detail(i: CultivationGearItem) {
  return gearItemDescription(props.catalog, props.player, i, Math.max(i.minRealm, forgeRealm.value))
}
function resetPreview() { selectedId.value = ''; quote.value = null; previewTrigger = null }
function undoPreview(event: MouseEvent) {
  const trigger = previewTrigger
  resetPreview()
  if (event.detail === 0) trigger?.focus({ preventScroll: true })
}
watch([section, outfitView], resetPreview, { flush: 'sync' })
watch(() => props.catalog, () => { quote.value = null }, { flush: 'sync' })
watch([() => selected.value?.price, () => selected.value?.revision], () => { quote.value = null }, { flush: 'sync' })
function select(i: CultivationGearItem, event: MouseEvent) {
  quote.value = null
  previewTrigger = event.currentTarget as HTMLButtonElement
  if (i.source === 'craft' && !held(i.id)) forgeRealm.value = Math.min(props.player.realm, Math.max(i.minRealm, forgeRealm.value))
  selectedId.value = i.id
}
function fromEquipped(i: CultivationGearItem, event: MouseEvent) {
  if (!items.value.some(row => row.id === i.id)) section.value = '器室'
  select(i, event)
}
function tryBattle(i: CultivationGearItem, mark?: CultivationMark) {
  sparItem.value = i.id
  sparMark.value = mark
  sparView.value = 'gear'
  section.value = '试剑台'
}
function engrave() {
  const recipe = markRecipe.value
  if (props.locked || !selected.value || !owned.value || owned.value.mark || !recipe || !markCost.value?.affordable) return
  emit('command', { action: 'gear-engrave', item: selected.value.id, mark: recipe.id })
}
function buyReason(i: CultivationGearItem) {
  if (held(i.id)) return '已拥有'
  if (i.minRealm > props.player.realm) return '境界未解锁'
  if (i.requires && !held(i.requires)) return '需先拥有' + (entry(i.requires)?.name ?? i.requires)
  return gear.value.points < i.price ? '积分不足' : ''
}
async function confirmPrice(i: CultivationGearItem) {
  if (props.locked || buyReason(i)) return
  quote.value = { id: i.id, revision: i.revision, price: i.price }
  await nextTick()
  cancelPayment.value?.focus({ preventScroll: true })
}
async function cancelPrice() {
  quote.value = null
  await nextTick()
  exchange.value?.focus({ preventScroll: true })
}
function buy() {
  const q = quote.value
  const current = selected.value
  if (props.locked || !q || !current || current.source !== 'points' || current.id !== q.id || buyReason(current)
    || current.revision !== q.revision || current.price !== q.price) return
  quote.value = null
  emit('command', { action: 'gear-buy', item: q.id, revision: q.revision, price: q.price })
}
function forge() {
  if (props.locked || !selected.value || !atForge.value || !cost.value?.affordable) return
  emit('command', { action: owned.value ? 'gear-reforge' : 'gear-forge', item: selected.value.id, realm: targetRealm.value })
}
function equip(i: CultivationGearItem) {
  if (props.locked || !held(i.id) || dyeBlocked.value) return
  emit('command', { action: 'gear-equip', slot: i.slot, item: isWorn.value ? '' : i.id })
}
</script>

<template>
  <div class="equipment-workspace">
    <header class="equipment-head">
      <nav class="cult-tools" aria-label="炼器坊操作">
        <button v-for="s in sections" :key="s" type="button" :aria-pressed="section === s" @click="section = s">{{ s }}</button>
      </nav>
      <span v-if="section === '积分坊市'" class="wallet">社区积分 <strong>{{ gear.points.toLocaleString('zh-CN') }}</strong></span>
      <div v-if="section === '衣橱'" class="cult-tools" role="group" aria-label="衣橱操作">
        <button type="button" :aria-pressed="outfitView === 'outfit'" @click="outfitView = 'outfit'">换装</button>
        <button type="button" :aria-pressed="outfitView === 'face'" @click="outfitView = 'face'">捏脸</button>
        <button type="button" :aria-pressed="outfitView === 'loadout'" @click="outfitView = 'loadout'">战斗装配</button>
      </div>
      <div v-if="section === '试剑台' && catalog.petSpecialties?.length" class="cult-tools" role="group" aria-label="试剑项目">
        <button type="button" :aria-pressed="sparView === 'gear'" @click="sparView = 'gear'">装备试打</button>
        <button type="button" :aria-pressed="sparView === 'pet'" @click="sparView = 'pet'">灵宠试打</button>
      </div>
    </header>

    <section v-if="rack" class="equipment-bench">
      <div class="fitting-side">
        <GearFittingMirror :catalog="catalog" :gear="gear" :item="selected" />
        <div class="equipped-slots" role="group" aria-label="当前战斗装配">
          <template v-for="{ slot, id, item } in equippedSlots" :key="slot">
            <button v-if="item" type="button" data-dismiss-hint :data-item-name="item.name" :aria-description="detail(item)" @click="fromEquipped(item, $event)">
              <GearIcon :catalog="catalog" :item="item" /><span><small>{{ slotNames[slot] }}</small>{{ item.name }}</span>
            </button>
            <div v-else><small>{{ slotNames[slot] }}</small><span>{{ id || '未装备' }}</span></div>
          </template>
        </div>
      </div>

      <div class="rack-side">
        <div class="rack-heading">
          <h2>{{ section === '器室' ? '装备架' : section === '积分坊市' ? '坊市货架' : '我的持有物' }}</h2>
          <small v-if="items.length && !selected">点选试穿</small>
        </div>
        <div v-if="items.length" class="item-rack" role="group" aria-label="选择试穿器物">
          <button v-for="i in items" :key="i.id" type="button" class="gear-tile" data-dismiss-hint :data-item-name="i.name" :aria-description="detail(i)"
            :aria-pressed="selected?.id === i.id" @click="select(i, $event)">
            <GearIcon :catalog="catalog" :item="i" />
            <span>{{ i.name }}</span>
            <small>{{ gear.equipped[i.slot] === i.id ? '已装备' : held(i.id) ? '已拥有' : section === '积分坊市' ? i.price.toLocaleString('zh-CN') + ' 积分' : slotNames[i.slot] }}</small>
          </button>
        </div>
        <p v-else>{{ section === '衣橱' ? '还没有持有物，可以先在器室打造装备。' : '这里暂时没有可选器物。' }}</p>

        <div v-if="selected" class="bench-actions">
          <div class="chosen-heading">
            <h3>{{ selected.name }}</h3>
            <small v-if="owned && combat(selected)">{{ tierName(owned.realm) }}阶</small>
            <button type="button" class="untry" @click="undoPreview">还原试穿</button>
          </div>
          <form v-if="quote?.id === selected.id" class="purchase" aria-label="确认积分兑换" @submit.prevent="buy">
            <p>永久兑换{{ selected.name }}，支付 {{ quote.price }} 积分，余额将为 {{ gear.points - quote.price }}。</p>
            <button type="submit" class="cult-primary" :disabled="locked || !!buyReason(selected)">确认支付 {{ quote.price }} 积分</button>
            <button ref="cancelPayment" type="button" @click="cancelPrice">取消</button>
          </form>
          <template v-else>
            <div class="bench-controls">
              <template v-if="forgeable">
                <label v-if="!owned && selected.minRealm <= player.realm">打造境阶
                  <select v-model="forgeRealm">
                    <option v-for="r in catalog.realms.filter(r => r.id >= selected!.minRealm && r.id <= player.realm)" :key="r.id" :value="r.id">{{ r.name }}</option>
                  </select>
                </label>
                <button v-if="atForge" type="button" class="cult-primary" :disabled="locked || !cost?.affordable" @click="forge">{{ owned ? '重铸' : '打造' }}{{ targetTier }}阶{{ selected.name }}</button>
              </template>
              <button v-if="selected.source === 'points' && !owned" ref="exchange" type="button" class="cult-primary"
                :disabled="locked || !!buyReason(selected)" @click="confirmPrice(selected)">{{ buyReason(selected) || '兑换 · ' + selected.price.toLocaleString('zh-CN') + ' 积分' }}</button>
              <button v-if="owned" type="button" :disabled="locked || dyeBlocked" @click="equip(selected)">{{ isWorn ? '卸下' : '装备' }}{{ selected.name }}</button>
              <button v-if="selected.technique && isWorn && owned" type="button" :disabled="locked"
                @click="emit('command', { action: 'gear-attune', item: gear.active === selected.id ? '' : selected.id })">{{ gear.active === selected.id ? '关闭战技' : '激活战技' }}</button>
              <button v-if="combat(selected) && selected.minRealm <= player.realm" type="button" @click="tryBattle(selected)">去试剑台试打</button>
              <button v-if="drawTarget && !owned" type="button" @click="emit('draw', drawTarget.id)">前往定向抽取</button>
            </div>
            <small v-if="forgeable && !atForge">{{ owned && !targetTier ? '已达最高境阶。' : '达到' + (tierName(Math.max(targetRealm, selected.minRealm)) ?? '相应境阶') + '后可继续。' }}</small>
            <small v-else-if="atForge && !cost">当前境阶的用料信息缺失，请刷新洞府。</small>
            <small v-else-if="atForge && !cost?.affordable">材料或灵石不足，悬停装备可查看缺口。</small>
            <small v-if="dyeBlocked">先装备{{ entry(selected.requires)?.name ?? selected.requires }}即可使用此配色。</small>
            <section v-if="section === '器室' && markRecipe && markCost" class="engraving" aria-label="青竹谷刻纹">
              <header><h4 :data-item-name="markRecipe.name" :data-item-detail="markRecipe.description" tabindex="0">{{ markRecipe.name }}纹</h4>
                <small>{{ owned?.mark === markRecipe.id ? '已刻入 · 重铸保留' : '青竹谷器纹' }}</small>
                <button type="button" @click="tryBattle(selected, markRecipe.id)">试打刻纹前后</button>
              </header>
              <p>{{ markRecipe.description }}</p>
              <div v-if="!owned?.mark" class="engraving-cost">
                <span v-for="r in markCost.reagents" :key="r.kind" :class="{ short: r.held < r.amount }">
                  <MaterialIcon :kind="r.kind" /> {{ r.name }} <b>{{ r.held }}/{{ r.amount }}</b>
                </span>
                <button type="button" :disabled="locked || !owned || !markCost.affordable" @click="engrave">{{ !owned ? '持有后可刻纹' : !markCost.affordable ? '材料不足' : '消耗材料刻纹' }}</button>
              </div>
            </section>
          </template>
        </div>
      </div>
    </section>
    <PaperDollWardrobe v-if="section === '衣橱'" v-show="outfitView !== 'loadout'" :view="outfitView" :initial-outfit="initialItem === 'bamboo-traveler' ? initialItem : undefined"
      :catalog="catalog" :gear="gear" :locked="locked" @command="emit('command', $event)" @draw-outfit="emit('draw', 'bamboo-traveler')" />
    <template v-if="section === '试剑台'">
      <SparPanel v-show="sparView === 'gear' || !catalog.petSpecialties?.length" :catalog="catalog" :player="player" :initial="sparItem" :initial-mark="sparMark" />
      <PetSparPanel v-if="catalog.petSpecialties?.length" v-show="sparView === 'pet'" :catalog="catalog" :player="player" />
    </template>
  </div>
</template>

<style scoped>
.equipment-workspace { container-type: inline-size; }
.equipment-head, .rack-heading, .chosen-heading, .bench-controls { display: flex; align-items: center; flex-wrap: wrap; gap: .42rem .6rem; }
.equipment-head { justify-content: space-between; padding-bottom: .8rem; }
.equipment-head .cult-tools { margin: 0; gap: .15rem; padding: .15rem; border: 1px solid var(--cult-line); border-radius: .45rem; }
.equipment-head .cult-tools button { min-height: 2.15rem; padding: .3rem .65rem; border: 1px solid transparent; background: transparent; }
.equipment-head .cult-tools button[aria-pressed=true] { background: var(--fp-primary-soft); }
.wallet { color: var(--cult-reading); font-variant-numeric: tabular-nums; }
.wallet strong { color: var(--cult-ink); }
.equipment-bench { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 5fr); align-items: start; gap: clamp(.85rem, 2vw, 1.5rem); }
.fitting-side, .rack-side { min-width: 0; }
.equipped-slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .35rem; margin-top: .45rem; }
.equipped-slots > * { display: grid; justify-items: center; align-content: center; text-align: center; min-height: 3.2rem; padding: .25rem; font-size: .82rem; color: var(--cult-ink); border: 1px solid var(--cult-line); border-radius: .35rem; --gear-width: 2.25rem; }
.equipped-slots small, .gear-tile small { display: block; margin: 0; color: var(--cult-reading); font-size: .76rem; font-weight: 400; }
.equipped-slots > div { color: var(--cult-reading); border-style: dashed; }
.rack-heading { justify-content: space-between; padding-bottom: .55rem; }
.rack-heading h2, .chosen-heading h3 { margin: 0; }
.item-rack { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .4rem; max-height: max(10rem, min(22rem, 40dvh)); overflow-y: auto; padding: 2px; }
.item-rack .gear-tile { position: relative; display: grid; justify-items: center; align-content: center; gap: .05rem; padding: .3rem .2rem; line-height: 1.35; background: var(--fp-surface-subtle); --gear-width: 3.7rem; }
.gear-tile span { max-width: 100%; overflow-wrap: anywhere; }
.item-rack .gear-tile:hover { border-color: var(--cult-jade); }
.item-rack .gear-tile[aria-pressed=true] { border-color: var(--cult-jade); box-shadow: inset 0 0 0 1px var(--cult-jade); background: var(--fp-primary-soft); }
.bench-actions { padding-top: .65rem; margin-top: .65rem; border-top: 1px solid var(--cult-line); }
.chosen-heading { margin-bottom: .45rem; }
.untry { margin-inline-start: auto; }
.chosen-heading .untry { border: 0; padding: .25rem 0; background: transparent; color: var(--cult-jade); }
.bench-controls label { display: flex; align-items: center; gap: .3rem; margin: 0; font-size: .86rem; }
.bench-controls select { padding: .35rem; }
.bench-controls button, .purchase button { padding: .4rem .65rem; }
.purchase p { margin: .2rem 0 .5rem; }
.engraving { margin-top: .6rem; padding: .6rem .75rem; border-inline-start: 2px solid #9a7a48; background: var(--fp-surface-subtle); }
.engraving header, .engraving-cost { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .6rem; }
.engraving h4 { margin: 0; font: 600 1.15rem var(--cult-display); }
.engraving p { margin: .25rem 0; font-size: .85rem; }
.engraving small { margin: 0; }
.engraving button { margin-inline-start: auto; padding: .25rem .45rem; }
.engraving-cost span { white-space: nowrap; font-size: .82rem; }
.engraving-cost .short { color: var(--fp-danger, #993f34); }
@container (max-width: 47rem) {
  .equipment-bench { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
  .item-rack .gear-tile { --gear-width: 3rem; }
}
@container (max-width: 34rem) {
  .equipment-bench { grid-template-columns: minmax(0, 1fr); }
}
</style>
