<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { TrialId } from '@/api/v3-farm-trial'
import type { Town } from '@/api/v3-town'
import { nextGuest, type Banner, type Harvest } from '@/api/v3-town-harvest'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import type { TownPanel } from '../town'
import GameStatus from '../GameStatus.vue'
import { farmPath, plate, type Plate, type Tab } from './menu'
import HarvestScene from './HarvestScene.vue'
import HarvestKitchen from './HarvestKitchen.vue'
import HarvestBook from './HarvestBook.vue'
import HarvestFlags from './HarvestFlags.vue'
import TrialGuests from './TrialGuests.vue'
import HarvestTables from './HarvestTables.vue'

const props = defineProps<{ state: Town; market: Harvest; now: number; tables: boolean }>()
const emit = defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const counter = ref<HTMLElement>()
const tab = ref<Tab>('kitchen')
const again = ref(false)
const order = computed(() => nextGuest(props.market))
const preparing = computed(() => !props.market.shift || (!order.value && again.value))
const route = useRoute()
const router = useRouter()
async function visitTables(enter: boolean) {
  if (game.confirming) return
  const failure = await router.replace({ query: { ...route.query, tab: enter ? 'tables' : undefined, special: undefined }, hash: route.hash })
  if (!failure && !enter) await focus('kitchen')
}
const menu = computed(() => props.state.farm?.trial)
const selected = ref<TrialId>()
const special = computed(() => {
  const list = menu.value?.recipes
  return list?.find(r => r.id === selected.value)?.id ?? menu.value?.featured ?? list?.find(r => !r.servedDay)?.id ?? list?.[0]?.id
})
// 从田里过来时，小镇可能还在重读上一份农场快照。只定位本人确实学过的种法。
watch(() => menu.value?.recipes.find(r => r.id === route.query.special)?.id, id => {
  if (id) {
    selected.value = id
    tab.value = 'regulars'
  }
}, { immediate: true })
watch(special, id => {
  if (!id && tab.value === 'regulars') tab.value = 'kitchen'
})
const picked = ref<Plate>()
const reading = ref<Plate>(plate('soup'))
const selection = ref<Banner>(props.market.banner || 'boat')
const trying = ref(false)
const ready = computed(() => !!order.value && order.value.readyAt <= props.now)
const preview = computed(() => tab.value === 'book' ? reading.value : tab.value === 'kitchen' ? picked.value : undefined)
const flag = computed(() => tab.value === 'flags' && trying.value ? selection.value : undefined)

// 按新快照中的场次和客人清选择。轮换令牌、切换页签和重读同一单不重置配料。
watch([() => props.market.shift?.openedAt, () => order.value?.guest], () => {
  picked.value = undefined
  again.value = false
})
watch(() => props.market.banner, () => { trying.value = false })
function select(id: Banner) {
  selection.value = id
  trying.value = true
}
function changeSpecial(id?: TrialId) {
  if (id) selected.value = id
  if (route.query.special !== id) void router.replace({ query: { ...route.query, special: id }, hash: route.hash })
}
function show(name: Tab) {
  if (name === 'regulars' || tab.value === 'regulars') changeSpecial(name === 'regulars' ? special.value : undefined)
  if (name === 'flags' && tab.value !== name) {
    selection.value = props.market.banner || props.market.banners.at(-1) || 'boat'
    trying.value = true
  }
  if (name === 'book' && tab.value !== name) {
    const latest = props.market.pages.at(-1)
    if (latest) reading.value = plate(latest.dish, latest.crop)
  }
  tab.value = name
}
async function focus(name: Tab) {
  show(name)
  await nextTick()
  counter.value?.querySelector<HTMLButtonElement>('.sections [aria-pressed="true"]')?.focus({ preventScroll: true })
  counter.value?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <div class="town-board harvest-board" :aria-busy="game.loading || game.busy">
    <HarvestTables v-if="tables && market.tables" :state="state" :tables="market.tables" :now="now"
      :arrival="ready" @back="visitTables(false)" />
    <template v-else>
      <HarvestScene :state="state" :market="market" :now="now" :preparing="preparing" :stale="game.stale"
        :special="tab === 'regulars' ? special : undefined" :preview="preview" :flag="flag" @flags="focus('flags')" @kitchen="focus('kitchen')" />
      <aside ref="counter" class="town-book register" tabindex="-1" aria-label="餐车手记">
        <nav class="sections" :class="{ expanded: special || market.tables }" aria-label="夜市手记">
          <button type="button" :aria-pressed="tab === 'kitchen'" @click="show('kitchen')">
            <PetIcon name="shop" />摊前<i v-if="ready && tab !== 'kitchen'" aria-label="客人到了" />
          </button>
          <button v-if="market.tables" type="button" @click="visitTables(true)">
            换桌<i v-if="market.tables.active?.harvest.length === 6" aria-label="可以开席了" />
          </button>
          <button type="button" :aria-pressed="tab === 'book'" @click="show('book')"><PetIcon name="course" />食谱</button>
          <button v-if="special" type="button" :aria-pressed="tab === 'regulars'" @click="show('regulars')">
            <PetIcon name="growth" />常客
          </button>
          <button type="button" :aria-pressed="tab === 'flags'" @click="show('flags')"><PetIcon name="gift" />摊旗</button>
          <button type="button" @click="emit('open', 'home')"><PetIcon name="home" />回小院</button>
        </nav>
        <GameStatus :game="game" />
        <RouterLink v-if="game.crossPending" class="town-link" :to="farmPath">去农场核对上次的操作后再解锁新口味</RouterLink>
        <button v-if="tab !== 'kitchen' && ready" type="button" class="town-inline arrival" @click="focus('kitchen')">
          客人到摊前了，去招呼<PetIcon name="chevron" />
        </button>
        <HarvestKitchen v-if="tab === 'kitchen'" :state="state" :market="market" :now="now" :preparing="preparing"
          v-model:picked="picked" :order="order" @show="focus" @prepare="again = $event" />
        <HarvestBook v-else-if="tab === 'book'" v-model:reading="reading" :state="state" :market="market" />
        <TrialGuests v-else-if="tab === 'regulars' && state.farm && menu && special" :menu="menu" :recipe="special"
          :day="state.day" :farm-revision="state.farm.revision" @select="changeSpecial" />
        <HarvestFlags v-else :market="market" :selection="selection" :trying="trying" @update:selection="select" />
        <button v-if="state.host && tab === 'kitchen'" type="button" class="town-inline arrival" @click="emit('open', 'host')">
          一日东家 · {{ state.host.active ? '接着招待' : '请街坊吃饭' }}<PetIcon name="chevron" />
        </button>
      </aside>
    </template>
  </div>
</template>

<style scoped>
.harvest-board { grid-template-columns: minmax(0,1fr) clamp(355px,32%,420px); }
.register { position: relative; gap: 16px; min-height: 0; outline: none; }
.sections { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--town-line); gap: 8px; }
.sections button {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px; position: relative; color: var(--town-muted);
  font-weight: 700; white-space: nowrap; min-height: 44px; padding-bottom: 8px;
}
.sections svg { width: 17px; height: 17px; }
.sections.expanded { gap: 4px; }
.sections.expanded button { flex: 1; min-width: 40px; }
.sections.expanded i { top: 1px; right: 0; width: 7px; height: 7px; }
.sections.expanded svg { display: none; }
.sections button[aria-pressed=true], .sections button:hover { color: var(--town-green); }
.sections button[aria-pressed=true]::after {
  content: ""; position: absolute; bottom: -1px; width: 100%; height: 3px; background: var(--town-green); border-radius: 4px;
}
.sections i { position: absolute; right: -5px; top: 2px; border-radius: 50%; background: #d34826; width: 8px; height: 8px; }
.arrival { min-height: 40px; width: 100%; justify-content: center; border-radius: 8px; background: var(--town-tint); color: var(--town-green); font-weight: 700; }
@media (max-width: 1170px) {
  .register { padding: 14px 17px 18px; gap: 12px; }
}
@media (max-width: 940px) {
  .harvest-board { grid-template-columns: minmax(0,1fr); }
  .register { padding: 8px max(18px, (100% - 490px) / 2) 18px; }
  .register :deep(.town-notice) {
    position: absolute; inset: auto 8px calc(100% + 56px) auto; transform: none;
    padding: 6px 10px; font-size: 13px; max-width: calc(100% - 16px);
  }
}
@media (min-width: 870px) and (max-width: 940px), (min-width: 550px) and (max-height: 500px) {
  .harvest-board { grid-template-columns: minmax(0,1fr) min(340px,46%); }
  .register { padding: 10px 13px 15px; border-left: 1px solid var(--town-line); border-top: 0; }
  .register :deep(.town-notice) { bottom: 8px; right: calc(100% + 12px); }
}
@media (max-width: 390px), (max-width: 715px) and (max-height: 500px) {
  .sections button { font-size: 13px; gap: 3px; }
  .sections svg { width: 15px; height: 15px; }
  .register { padding-inline: 18px 12px; }
}
@media (min-width: 550px) and (max-width: 1080px) and (max-height: 500px) {
  .harvest-board { grid-template-columns: var(--cart-width) minmax(0,1fr); border-radius: 12px; overflow: clip; }
  .register { padding: 0 10px 9px; gap: 5px; }
  .sections button { min-height: 40px; padding-bottom: 1px; }
  .register :deep(.town-notice) { inset: auto calc(100% + 8px) 8px auto; width: max-content; max-width: 216px; font-size: 12px; padding: 4px 6px; }
}
@media (max-width: 550px) and (max-height: 800px) {
  .register { padding-block: 2px 12px; gap: 8px; }
  .sections button { min-height: 40px; padding-bottom: 2px; }
}
@media (min-width: 550px) and (max-height: 350px) {
  .register { gap: 1px; }
}
</style>
