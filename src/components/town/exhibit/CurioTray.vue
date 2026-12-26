<script setup lang="ts">
import { exhibits, type Curio } from '@/api/town-catalog'
import { spriteStyle } from '../album/pages'
import { ornaments, positions } from './art'
import { curios } from './riddle'

const items = defineModel<Curio[]>({ required: true })
const props = defineProps<{ disabled?: boolean }>()
function toggle(item: Curio) {
  if (props.disabled) return
  if (items.value.includes(item)) items.value = items.value.filter(id => id !== item)
  else if (items.value.length < 3) items.value = [...items.value, item]
}
</script>

<template>
  <div class="curio-tray">
    <div class="town-row">
      <p class="town-small" aria-live="polite">
        {{ items.length < 3 ? ['先摆左边', '接着摆在中间', '最后摆右边'][items.length] : '摆好了，再点一次可取下' }}
        · {{ items.length }}/3
      </p>
      <button type="button" class="winter-text" :disabled="disabled || !items.length" @click="items = []">清空重摆</button>
    </div>
    <div class="curio-grid" role="group" aria-label="从左到右摆三件">
      <button v-for="id in exhibits" :key="id" type="button" :data-curio="id"
        :aria-pressed="items.includes(id)" :disabled="disabled || (items.length === 3 && !items.includes(id))"
        @click="toggle(id)">
        <span class="winter-object" :style="spriteStyle(ornaments[id])"></span>
        <b>{{ curios[id].name }}</b>
        <span v-if="items.includes(id)" class="curio-tag">{{ positions[items.indexOf(id)] }}</span>
      </button>
    </div>
  </div>
</template>
