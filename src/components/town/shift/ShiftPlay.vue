<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { fitsClue, nextSwap, swapPlaces, type ActiveShift } from '@/api/v3-town-shift'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { menu } from '../town'
import { clueText, roles, setting } from './counter'
import ShiftScene from './ShiftScene.vue'

const props = defineProps<{ active: ActiveShift }>()
const game = useTownStore()
const slots = ref<string>(props.active.board.layout)
const selected = ref<number>()
const hint = ref(false)
const stopping = ref(false)
const stopButton = ref<HTMLButtonElement>()
const keepButton = ref<HTMLButtonElement>()
const arrangement = computed(() => setting(props.active))
const rows = computed(() => props.active.board.clues.map(c => ({
  text: clueText(props.active, c), ok: fitsClue(slots.value, c),
})))
const matched = computed(() => rows.value.filter(c => c.ok).length)
const ready = computed(() => matched.value === rows.value.length)
const help = computed(() => hint.value ? nextSwap(slots.value, props.active.board.clues) : undefined)
const instruction = computed(() => {
  if (help.value) return '试试交换第 ' + (help.value[0] + 1) + ' 位和第 ' + (help.value[1] + 1) + ' 位。'
  if (selected.value !== undefined) {
    const name = arrangement.value.movable[Number(slots.value[selected.value])]!.name
    return '选了' + name + '，再点一个位置交换。'
  }
  if (ready.value) return props.active.first ? '三份餐都配齐了，趁热端给客人吧。' : '都摆对了，交班后接着配另一半。'
  return '点两' + (arrangement.value.task === '客人' ? '位客人' : '份' + arrangement.value.task) + '交换位置，让每条要求都打勾。'
})
function swap(index: number) {
  if (stopping.value || game.blocked) return
  if (selected.value === undefined) selected.value = index
  else {
    if (selected.value !== index) slots.value = swapPlaces(slots.value, selected.value, index)
    selected.value = undefined
  }
  hint.value = false
}
function reset() {
  selected.value = undefined
  hint.value = false
  slots.value = props.active.board.layout
}
function handover() {
  if (!ready.value || game.blocked || stopping.value) return
  void game.submit(props.active.first ? 'shift-serve' : 'shift-pass', { slots: slots.value })
}

watch(stopping, async open => {
  await nextTick()
  const target = open ? keepButton.value : stopButton.value
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'nearest' })
})
</script>

<template>
  <ShiftScene :shift="active" :slots="slots" :selected="selected" :disabled="game.blocked || stopping" @swap="swap" />
  <section class="shift-sheet" aria-label="本班菜单" @keydown.esc="stopping = false">
    <div>
      <div class="town-row">
        <span class="shift-kicker">{{ active.first ? '第三步 · 搭档换位' : '第二步 · 接手菜单' }}</span>
        <button ref="stopButton" type="button" class="quiet" :disabled="game.blocked || stopping" @click="stopping = true">收摊</button>
      </div>
      <h2>{{ arrangement.task === '客人' ? '请三位客人入座' : '给每份餐配' + arrangement.task }}</h2>
      <small v-if="active.source">双人摊 · 你上回{{ roles[active.source.role] }}，带来了{{ menu[active.source.dish].name }}。</small>
      <small v-else>{{ active.first ? '上一班配好的餐已经留在桌上。' : '街坊备好了三份餐，看看谁点的。' }}</small>
    </div>
    <div class="order-slip">
      <div class="town-row">
        <strong>摊前留条</strong>
        <span>{{ matched }} / {{ rows.length }}</span>
      </div>
      <ul>
        <li v-for="item in rows" :key="item.text" :class="{ satisfied: item.ok }">
          <span class="tick" role="img" :aria-label="item.ok ? '已满足' : '待调整'"><PetIcon v-if="item.ok" name="check" /></span>
          {{ item.text }}
        </li>
      </ul>
    </div>
    <p class="instruction" role="status">{{ instruction }}</p>
    <template v-if="stopping">
      <p>要收起这班菜单吗？已收藏的招牌和双人摊客单都会保留。</p>
      <div class="stop-actions">
        <button class="town-secondary" type="button" :disabled="game.blocked" @click="game.submit('shift-cancel')">确认收摊</button>
        <button ref="keepButton" class="town-cta" type="button" :disabled="game.blocked" @click="stopping = false">接着玩</button>
      </div>
    </template>
    <div v-else class="play-actions">
      <button type="button" class="town-secondary" :disabled="game.blocked || slots === active.board.layout" @click="reset">重摆</button>
      <button type="button" class="town-secondary" :disabled="game.blocked || ready" @click="selected = undefined; hint = true">提示</button>
      <button type="button" class="town-cta" :disabled="game.blocked || !ready" @click="handover">
        {{ active.first ? '出餐' : '交班换位' }}<PetIcon name="chevron" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.quiet { color: var(--town-muted); font-size: 13px; min-height: 44px; padding-inline: 10px; text-decoration: underline; text-underline-offset: 4px; }
.order-slip {
  padding: 13px 16px; border: 1px solid var(--town-line); border-radius: 4px;
  background: var(--town-plain); box-shadow: 0 3px 5px #69350c0b; position: relative;
}
.order-slip::before {
  content: ""; position: absolute; width: 24%; height: 17px;
  background: #dfb55e66; top: -9px; left: 38%; transform: rotate(-3deg);
}
.order-slip .town-row { font-family: var(--town-title); color: var(--town-amber); padding-bottom: 7px; }
li { display: flex; gap: 8px; min-height: 43px; align-items: center; border-top: 1px dashed var(--town-line); }
.tick { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--town-line); display: grid; place-items: center; }
.satisfied .tick { background: var(--town-green); color: var(--town-plain); border-color: transparent; }
.tick svg { width: 15px; height: 15px; }
.satisfied, .instruction { color: var(--town-green); }
.instruction { min-height: 3.2em; font-weight: 600; }
.play-actions, .stop-actions { display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: 9px; }
.stop-actions { grid-template-columns: 1fr 1fr; }
@media (max-width: 880px) {
  .instruction { min-height: 0; }
  .order-slip { padding: 10px 12px; }
  li { min-height: 36px; font-size: 14px; }
  .play-actions .town-secondary { padding-inline: 10px; }
}
</style>
