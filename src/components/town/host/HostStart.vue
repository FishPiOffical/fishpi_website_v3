<script setup lang="ts">
import { computed, ref } from 'vue'
import { hostGroups, type Host, type HostGroup } from '@/api/v3-town-host'
import PetIcon from '@/components/pets/PetIcon.vue'
import HostStall from './HostStall.vue'
import { invitations } from './banquet'

const props = defineProps<{ host: Host; disabled: boolean; harvest: boolean; shift: boolean }>()
const emit = defineEmits<{ start: [group: HostGroup]; open: [panel: 'harvest' | 'shift'] }>()
const group = ref<HostGroup>('street')
const locked = (value: HostGroup) => value !== 'street' && !props.host.known.includes(value)
const choices = computed(() => hostGroups.map(id => ({
  id, ...invitations[id], locked: locked(id), visits: props.host.pages.filter(p => p.group === id).length,
})))
function prepare(id: HostGroup) {
  if (!locked(id)) group.value = id
}
defineExpose({ prepare })
</script>

<template>
  <div class="host-columns host-start">
    <HostStall :group="group" />
    <aside class="host-sheet">
      <div aria-live="polite">
        <p class="host-kicker">挑一张请帖</p>
        <h2>{{ invitations[group].name }}</h2>
        <p class="host-copy">{{ invitations[group].story }}</p>
      </div>
      <div class="host-groups" role="group" aria-label="挑一桌客人">
        <button v-for="choice in choices" :key="choice.id" type="button" :data-group="choice.id"
          :aria-pressed="choice.id === group" :disabled="disabled || choice.locked" @click="group = choice.id">
          <PetIcon v-if="choice.locked" name="lock" />
          <PetIcon v-else-if="choice.id === group" name="check" />
          <span>{{ choice.name }}</span>
          <small>{{ choice.locked ? '结识' + choice.host : '回访 ' + choice.visits + ' / 3' }}</small>
        </button>
      </div>
      <div v-if="host.known.length < 3" class="host-hint">
        <p>在夜市或换班掌勺招待过的客人，也会送来请帖。</p>
        <div v-if="harvest || shift" class="town-inline">
          <button v-if="harvest" type="button" class="host-link" @click="emit('open', 'harvest')">去丰收夜市<PetIcon name="chevron" /></button>
          <button v-if="shift" type="button" class="host-link" @click="emit('open', 'shift')">去换班掌勺<PetIcon name="chevron" /></button>
        </div>
      </div>
      <p v-else class="host-copy">换个上菜顺序，就能遇见不同的回头客。</p>
      <div>
        <button type="button" class="town-cta" :disabled="disabled || locked(group)" @click="emit('start', group)">
          请客入席<PetIcon name="chevron" />
        </button>
        <p class="host-note">摊上备好了菜，不动库存，也不结算游园币。</p>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.host-groups {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px;
}
.host-groups button {
  position: relative; display: grid; justify-items: start; align-content: center; gap: 3px;
  border-radius: 10px; background: var(--town-plain); border: 1px solid var(--town-line);
  min-height: 70px; line-height: 1.5; padding: 9px 10px 9px 14px;
}
.host-groups button:disabled:not([aria-pressed=true]), .host-groups small { color: var(--town-muted); }
.host-groups button > svg { position: absolute; top: 10px; right: 10px; width: 16px; height: 16px; }
.host-groups button > span { font-family: var(--town-title); font-size: 16px; font-weight: 900; }
.host-groups small { font-size: 13px; }
.host-groups button[aria-pressed=true] { color: var(--town-green); background: var(--town-tint); border-color: currentColor; box-shadow: 0 0 0 1px; }
.host-groups button[aria-pressed=true] small { color: inherit; }
.host-groups button:enabled:hover { border-color: var(--town-green); }
.host-hint { font-size: 13px; color: var(--town-muted); }
.host-hint .town-inline { gap: 18px; margin: 0 0 -9px; }
@media (max-width: 540px), (max-width: 880px) and (max-height: 510px) {
  .host-groups { gap: 6px; }
  .host-groups button { padding: 6px 8px; min-height: 56px; gap: 1px; }
  .host-groups button > svg { top: 8px; right: 8px; width: 14px; height: 14px; }
  .host-groups button > span { font-size: 14px; }
  .host-groups small, .host-hint { font-size: 12px; }
}
</style>
