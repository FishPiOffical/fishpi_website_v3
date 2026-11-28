<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{
  area: CultivationCatalog['world']['regions'][number]
  player: CultivationState
  locked: boolean
  initialPath?: 'footprints' | 'scent'
}>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const legendId = useId()
const pet = computed(() => props.player.world.companion)
const trip = computed(() => props.player.expedition)
function savedPath() {
  if (!trip.value?.startedAt) return pet.value ? 'scent' : 'footprints'
  return trip.value.path === 'scent' && pet.value?.id === trip.value.companion?.id ? 'scent' : 'footprints'
}
const path = ref<'footprints' | 'scent'>(props.initialPath ?? savedPath())
const feed = ref(trip.value?.feed ?? false)
watch([() => trip.value?.path, () => trip.value?.companion?.id, () => trip.value?.region,
  () => trip.value?.feed, () => trip.value?.startedAt], () => {
  path.value = savedPath()
  feed.value = trip.value?.feed ?? false
})
watch(() => pet.value?.id, () => {
  path.value = 'footprints'
  feed.value = false
})
watch(() => props.initialPath, route => { if (route) path.value = route })
const unchanged = computed(() => props.player.hunting && trip.value?.region === props.area.id && trip.value.path === path.value
  && (path.value === 'footprints' || (trip.value.companion?.id === pet.value?.id && trip.value.feed === feed.value)))
const canStart = computed(() => !!trip.value && !props.locked && props.area.id <= props.player.realm && !unchanged.value
  && (path.value === 'footprints' || !!pet.value))
const pages = computed(() => props.player.world.encounterJournal?.filter(p => p.region === props.area.id)
  ?? (props.area.id === 0 ? props.player.world.groveJournal : undefined))
function status(route: 'footprints' | 'scent') {
  return pages.value ? (pages.value.some(page => page.path === route) ? ' · 已收录' : ' · 未收录') : ''
}
function depart() {
  if (!canStart.value) return
  if (path.value === 'scent' && pet.value) {
    emit('command', { action: 'hunt', active: true, region: props.area.id, path: 'scent', petId: pet.value.id, feed: feed.value })
  } else if (path.value === 'footprints') {
    emit('command', { action: 'hunt', active: true, region: props.area.id, path: 'footprints' })
  }
}
</script>
<template>
  <form :aria-labelledby="legendId" @submit.prevent="depart">
    <fieldset class="cult-choices"><legend :id="legendId">{{ area.name }}历练</legend>
      <label><input v-model="path" type="radio" :name="legendId" value="footprints">
        独行<span v-if="area.encounter"> · {{ area.encounter.footprints }}{{ status('footprints') }}</span></label>
      <label><input v-model="path" type="radio" :name="legendId" value="scent" :disabled="!pet">
        {{ pet ? '携' + pet.name + '同行' : '需领养灵宠' }}<span v-if="area.encounter"> · {{ area.encounter.scent }}{{ status('scent') }}</span></label>
    </fieldset>
    <label v-if="path === 'scent' && pet" class="cult-check"><input v-model="feed" type="checkbox">
      普通战也可用兽粮护主（默认留给首领）</label>
    <p>途中自动遭遇{{ area.ordinaryName }}和当地奇遇。离开地图后，历练继续。</p>
    <small v-if="area.id > player.realm">这张地图还未解锁。</small>
    <small v-else-if="!trip">当前服务尚未开放后台历练。</small>
    <div class="cult-actions">
      <button type="submit" class="cult-primary" :disabled="!canStart">{{ unchanged ? '当前历练路线' : player.hunting ? '调整历练' : '开始历练' }}</button>
      <button v-if="player.hunting" type="button" :disabled="locked" @click="emit('command', { action: 'hunt', active: false })">暂停历练</button>
    </div>
  </form>
</template>
