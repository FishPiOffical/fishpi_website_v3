<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import { encounterPageArt, encounterPagesForRegion, type EncounterPath } from '@/components/cultivation/encounterPages'
import { petBattlePoster } from '@/components/pets/animations'
import MaterialIcon from './MaterialIcon.vue'
import PetGrowthDetails from './PetGrowthDetails.vue'
import StationRouteIcon from './StationRouteIcon.vue'

const props = defineProps<{
  area: CultivationCatalog['world']['regions'][number]
  specialties?: CultivationCatalog['petSpecialties']
  player: CultivationState
  locked: boolean
  initialPath?: EncounterPath
}>()
const emit = defineEmits<{
  command: [input: CultivationInput]
  'read-encounter': [region: number, path: EncounterPath, trigger: HTMLButtonElement]
}>()
const legendId = useId()
const suppliesId = useId()
const suppliesHint = '勾选后，当天普通怪奖励领满就会保留回春丹、兽粮和派小鱼的水势。'
const routeChoices = ref<HTMLFieldSetElement | null>(null)
const routeHeading = ref<HTMLElement | null>(null)
function focusRoute() { routeHeading.value?.focus({ preventScroll: true }) }
function focusCompanion() {
  const radio = routeChoices.value?.querySelector<HTMLInputElement>('input[value="scent"]')
  if (!pet.value || !radio) return
  path.value = 'scent'
  radio.focus({ preventScroll: true })
  radio.scrollIntoView?.({ block: 'center' })
}
defineExpose({ focusCompanion, focusRoute })
const pet = computed(() => props.player.world.companion)
const trip = computed(() => props.player.expedition)
function savedPath() {
  if (!trip.value?.startedAt) return pet.value ? 'scent' : 'footprints'
  return trip.value.path === 'scent' && pet.value?.id === trip.value.companion?.id ? 'scent' : 'footprints'
}
const path = ref<EncounterPath>(props.initialPath ?? savedPath())
const feed = ref(trip.value?.feed ?? false)
const suppliesOnlyWhenRewarded = ref(trip.value?.suppliesOnlyWhenRewarded)
const preferHerbs = ref(trip.value?.preferHerbs ?? false)
const specialty = computed(() => props.specialties?.find(s => s.species === pet.value?.species))
const odds = computed(() => pet.value?.growth?.encounterOdds ?? specialty.value?.encounterOdds)
const canSort = computed(() => specialty.value?.species === 'momota' && path.value === 'scent' && trip.value?.preferHerbs !== undefined)
watch([() => trip.value?.path, () => trip.value?.companion?.id, () => trip.value?.region,
  () => trip.value?.feed, () => trip.value?.preferHerbs, () => trip.value?.suppliesOnlyWhenRewarded, () => trip.value?.startedAt], () => {
  path.value = savedPath()
  feed.value = trip.value?.feed ?? false
  preferHerbs.value = trip.value?.preferHerbs ?? false
  suppliesOnlyWhenRewarded.value = trip.value?.suppliesOnlyWhenRewarded
})
watch(() => pet.value?.id, () => {
  path.value = 'footprints'
  feed.value = false
  preferHerbs.value = false
})
watch(() => props.initialPath, route => { if (route) path.value = route })
const unchanged = computed(() => props.player.hunting && trip.value?.region === props.area.id && trip.value.path === path.value
  && trip.value.suppliesOnlyWhenRewarded === suppliesOnlyWhenRewarded.value
  && (path.value === 'footprints' || (trip.value.companion?.id === pet.value?.id && trip.value.feed === feed.value
    && (!canSort.value || trip.value.preferHerbs === preferHerbs.value))))
const canStart = computed(() => !!trip.value && !props.locked && props.area.id <= props.player.realm && !unchanged.value
  && (path.value === 'footprints' || !!pet.value))
const pages = computed(() => encounterPagesForRegion(props.player.world, props.area.id))
const trails = ['footprints', 'scent'] as const
const petAvatar = computed(() => pet.value && petBattlePoster(pet.value.species))
const routes = computed(() => trails.map(trail => {
  const page = pages.value?.find(entry => entry.path === trail)
  const title = page?.title || props.area.encounter?.[trail]
  const readable = !!page && !!encounterPageArt(props.area.id, trail)
  const thumb = readable ? encounterPageArt(props.area.id, trail, true) : undefined
  const mode = trail === 'footprints' ? '独行' : '携宠'
  return { trail, title, mode, readable, thumb, collected: !!page }
}))
function readPage(trail: EncounterPath, event: MouseEvent) {
  emit('read-encounter', props.area.id, trail, event.currentTarget as HTMLButtonElement)
}
function depart() {
  if (!canStart.value) return
  const supplies = suppliesOnlyWhenRewarded.value === undefined ? {} : { suppliesOnlyWhenRewarded: suppliesOnlyWhenRewarded.value }
  if (path.value === 'scent' && pet.value) {
    emit('command', { action: 'hunt', active: true, region: props.area.id, path: 'scent', petId: pet.value.id, feed: feed.value, ...supplies,
      ...(canSort.value ? { preferHerbs: preferHerbs.value } : {}) })
  } else if (path.value === 'footprints') {
    emit('command', { action: 'hunt', active: true, region: props.area.id, path: 'footprints', ...supplies })
  }
}
</script>
<template>
  <form :aria-labelledby="legendId" @submit.prevent="depart">
    <fieldset ref="routeChoices" class="cult-choices"><legend ref="routeHeading" :id="legendId" tabindex="-1">{{ area.name }}历练</legend>
      <div class="explore-routes-grid">
        <div v-for="route in routes" :key="route.trail" class="explore-route"
          :class="{ selected: path === route.trail, disabled: route.trail === 'scent' && !pet }">
          <label>
            <input v-model="path" type="radio" :name="legendId" :value="route.trail" :disabled="route.trail === 'scent' && !pet">
            <span class="route-visual" aria-hidden="true">
              <img v-if="route.thumb" :src="route.thumb" width="72" height="48" loading="lazy" alt="">
              <img v-else-if="route.trail === 'scent' && petAvatar" class="route-pet" :src="petAvatar" width="48" height="48" loading="lazy" alt="">
              <StationRouteIcon v-else :route="route.trail === 'scent' ? 'pet' : 'foot'" />
            </span>
            <span class="route-copy"><template v-if="route.trail === 'scent'">{{ pet ? '携' + pet.name + '同行' : '需领养灵宠' }}</template><template v-else>{{ route.mode }}</template>
              <template v-if="route.title"> · {{ route.title }}</template><template v-if="pages && !route.readable"> · {{ route.collected ? '已收录' : '未收录' }}</template>
            </span>
          </label>
          <button v-if="route.readable" type="button" :aria-label="'翻开' + (route.title || route.mode) + '画页'" @click="readPage(route.trail, $event)">翻画页</button>
        </div>
      </div>
    </fieldset>
    <div class="explore-toggles">
      <label v-if="suppliesOnlyWhenRewarded !== undefined" class="cult-check" :for="suppliesId" :title="suppliesHint">
        <input :id="suppliesId" v-model="suppliesOnlyWhenRewarded" type="checkbox" :aria-description="suppliesHint">
        <span>普通怪有奖时才用补给</span></label>
      <label v-if="canSort" class="cult-check"><input v-model="preferHerbs" type="checkbox"><span><MaterialIcon kind="herb" :realm="area.id" />优先收集灵植</span></label>
      <label v-if="path === 'scent' && pet" class="cult-check"><input v-model="feed" type="checkbox">
        <span><MaterialIcon kind="food" />普通战也可用兽粮护主（默认留给首领）</span></label>
    </div>
    <p>途中自动遭遇{{ area.ordinaryName }}和当地奇遇。离开地图后，历练继续。</p>
    <small v-if="area.id > player.realm">这张地图还未解锁。</small>
    <small v-else-if="!trip">当前服务尚未开放后台历练。</small>
    <div class="cult-actions">
      <button type="submit" class="cult-primary" :disabled="!canStart">{{ unchanged ? '当前历练路线' : player.hunting ? '调整历练' : '开始历练' }}</button>
      <button v-if="player.hunting" type="button" :disabled="locked" @click="emit('command', { action: 'hunt', active: false })">暂停历练</button>
    </div>
    <details v-if="path === 'scent' && pet && specialty" class="companion-info">
      <summary>{{ pet.name }} · {{ specialty.speciesName }}的{{ specialty.name }}</summary>
      <PetGrowthDetails v-if="pet.growth" :growth="pet.growth" :species="pet.species" />
      <dl class="pet-specialty">
        <dt>{{ pet.growth ? '基础遇怪' : '遇怪' }}</dt><dd>{{ specialty.normal }}</dd>
        <dt>奇遇</dt><dd>{{ specialty.encounter }}<small v-if="odds">{{ pet.growth ? '当前概率 · ' : '' }}药脉 {{ odds.herbs }}% · 矿脉 {{ odds.ore }}% · 药师 {{ odds.healer }}%</small></dd>
        <dt>{{ pet.growth ? '基础首领' : '首领' }}</dt><dd>{{ specialty.boss }}</dd>
      </dl>
      <p v-if="specialty.species === 'paixiaoyu' && trip?.tideReady && trip.companion?.id === pet.id">已存一层水势，{{ trip.suppliesOnlyWhenRewarded ? '可用于有奖普通战或首领战。' : '将带入下一场战斗。' }}</p>
    </details>
  </form>
</template>
<style scoped>
.explore-routes-grid { display: grid; gap: .45rem; }
.explore-route {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  column-gap: .45rem;
  padding: .38rem .5rem;
  border-radius: .45rem;
  border: 1px solid var(--cult-line);
  background: var(--cult-paper-elevated);
}
.explore-route.selected {
  border-color: var(--cult-jade);
  background: var(--fp-primary-soft);
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.explore-route.disabled { opacity: .65; }
.explore-route label {
  display: grid;
  grid-template-columns: auto 3rem minmax(0, 1fr);
  align-items: center;
  gap: .5rem;
  margin: 0;
  cursor: pointer;
}
.route-visual {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 2.2rem;
  border-radius: .3rem;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 40%, var(--cult-line));
  background: var(--cult-paper-deep);
  color: var(--cult-jade);
}
.route-visual img { display: block; width: 100%; height: 100%; object-fit: cover; }
.route-visual img.route-pet { object-fit: contain; }
.route-copy { font-size: .88rem; line-height: 1.35; color: var(--cult-ink); }
.explore-route button { padding: .24rem .55rem; font-size: .8rem; }
.explore-toggles { display: grid; gap: .35rem; margin: .55rem 0; }
.explore-toggles .cult-check {
  margin: 0;
  padding: .38rem .6rem;
  border-radius: .42rem;
  border: 1px solid var(--cult-line);
  background: var(--cult-paper-elevated);
  font-size: .88rem;
}
.companion-info {
  padding: .45rem .65rem;
  border-radius: .48rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 40%, var(--cult-line));
  background: var(--cult-paper-elevated);
}
.companion-info summary { font-weight: 600; }
.pet-specialty { display: grid; grid-template-columns: max-content 1fr; column-gap: .85rem; row-gap: .45rem; margin-block: .5rem; }
.pet-specialty dt { font-weight: 600; }
.pet-specialty dd { margin: 0; }
.pet-specialty small { display: block; }
</style>
