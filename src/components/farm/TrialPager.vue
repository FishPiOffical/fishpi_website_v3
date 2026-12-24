<script setup lang="ts" generic="T extends string">
import { useId } from 'vue'
import PetIcon from '@/components/pets/PetIcon.vue'

const props = defineProps<{
  label: string
  previous: string
  next: string
  options: readonly { id: T; label: string }[]
  current: T
}>()
const emit = defineEmits<{ choose: [id: T] }>()
const selectId = useId()

function turn(step: number) {
  const { options, current } = props
  const index = options.findIndex(option => option.id === current)
  if (index >= 0) emit('choose', options[(index + step + options.length) % options.length]!.id)
}
function choose(event: Event) {
  const option = props.options[(event.target as HTMLSelectElement).selectedIndex]
  if (option) emit('choose', option.id)
}
</script>

<template>
  <div class="trial-pager">
    <button type="button" :aria-label="previous" @click="turn(-1)"><PetIcon name="chevron" /></button>
    <div>
      <label :for="selectId">{{ label }}</label>
      <select :id="selectId" :value="current" @change="choose">
        <option v-for="item in options" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
    </div>
    <button type="button" :aria-label="next" @click="turn(1)"><PetIcon name="chevron" /></button>
  </div>
</template>

<style scoped>
.trial-pager {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center;
  border-block: 1px solid var(--town-line); color: var(--town-green);
}
.trial-pager button { display: grid; place-items: center; height: 44px; border-radius: 9px; }
.trial-pager button:hover { background: var(--town-tint); }
.trial-pager svg { width: 18px; height: 18px; }
.trial-pager button:first-child svg { transform: rotate(180deg); }
.trial-pager div { display: flex; align-items: center; justify-content: center; gap: 6px; }
.trial-pager label { color: var(--town-muted); font-size: 13px; white-space: nowrap; }
.trial-pager select {
  font: inherit; font-weight: 700; color: inherit; background-color: transparent; cursor: pointer;
  min-width: 0; max-width: 100%; min-height: 44px; border: none; text-align: center; text-align-last: center;
  /* 保留全站选择框箭头，将两侧留白让给菜名和客人名。 */
  padding-inline: 2px 20px !important; background-position: right 2px center !important;
}
.trial-pager option { color: var(--town-ink); background: var(--town-plain); }
.trial-pager button:focus-visible, .trial-pager select:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
@container (max-width: 365px) {
  .trial-pager label { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
  .trial-pager select { font-size: 14px; }
}
@container (max-width: 310px) {
  .trial-pager select { font-size: 13px; padding-inline: 0 16px !important; }
}
</style>
