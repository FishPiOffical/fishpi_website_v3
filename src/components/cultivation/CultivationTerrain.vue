<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationPaperDoll, CultivationState } from '@/api/v3-cultivation'
import type { AvatarDirection } from './qAvatar'
import CultivationAvatar from './CultivationAvatar.vue'

const props = defineProps<{
  region: CultivationCatalog['world']['regions'][number]
  world: CultivationState['world']
  look: CultivationPaperDoll
  dye?: string
  locked: boolean
}>()
const emit = defineEmits<{ move: [x: number, y: number] }>()
const tiles = computed(() => {
  const { region: area, world } = props
  return Array.from({ length: area.width * area.height }, (_, i) => {
    const x = i % area.width, y = Math.floor(i / area.width)
    const here = x === world.x && y === world.y
    const monster = world.monsters.find(m => m.x === x && m.y === y)
    const others = world.nearby.filter(p => p.x === x && p.y === y)
    return { x, y, here, monster, others }
  })
})

const compass: readonly AvatarDirection[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
const marker = ref<HTMLElement | null>(null)
const direction = ref<AvatarDirection>('se')
const walking = ref(false)
let requested: { x: number; y: number } | null = null
let movement: Animation | null = null
let motionPreference: MediaQueryList | undefined

function choose(x: number, y: number) {
  if (requested || props.locked || (props.world.x === x && props.world.y === y)) return
  const target = { x, y }
  requested = target
  emit('move', x, y)
  // 切换账号或正在重读时，store 可能拒绝这次点击。
  void nextTick(() => { if (requested === target && !props.locked) requested = null })
}
function tileTransform(x: number, y: number) {
  return 'translate(' + x * 100 + '%, ' + y * 100 + '%)'
}
function stopWalking() {
  const old = movement
  movement = null
  walking.value = false
  old?.cancel()
}
function motionChanged() {
  if (document.hidden || !motionPreference?.matches) stopWalking()
}
onMounted(() => {
  motionPreference = window.matchMedia?.('(prefers-reduced-motion: no-preference)')
  motionPreference?.addEventListener('change', motionChanged)
  document.addEventListener('visibilitychange', motionChanged)
})
onBeforeUnmount(() => {
  stopWalking()
  motionPreference?.removeEventListener('change', motionChanged)
  document.removeEventListener('visibilitychange', motionChanged)
})

// 移动失败时坐标不变，解锁后丢弃这次点击。后续手动刷新不应重播。
watch(() => props.locked, locked => { if (!locked) requested = null }, { flush: 'post' })
watch([() => props.world.x, () => props.world.y], ([x, y], [previousX, previousY]) => {
  const local = requested?.x === x && requested.y === y
  requested = null
  const element = marker.value
  let fromX = previousX, fromY = previousY
  if (movement && element) {
    // 连续移动从画面上的当前位置转向，避免先跳到上一格的终点。
    const { width, height } = element.getBoundingClientRect()
    const transform = getComputedStyle(element).transform
    if (transform !== 'none' && width && height) {
      const matrix = new DOMMatrixReadOnly(transform)
      fromX = matrix.m41 / width
      fromY = matrix.m42 / height
    }
  }
  stopWalking()
  if (!local) return
  const dx = x - fromX, dy = y - fromY
  const distance = Math.hypot(dx, dy)
  if (distance < 0.001) return
  direction.value = compass[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]!
  if (!element?.animate || !motionPreference?.matches || document.hidden) return
  const animation = element.animate(
    [{ transform: tileTransform(fromX, fromY) }, { transform: tileTransform(x, y) }],
    { duration: Math.min(1200, Math.max(460, distance * 410)), easing: 'linear' },
  )
  movement = animation
  walking.value = true
  animation.onfinish = () => {
    if (movement === animation) stopWalking()
  }
})
</script>

<template>
  <div class="terrain">
    <img class="terrain-ground" :src="'/images/cultivation/map-' + region.id + '.webp'" width="640" height="640" alt="">
    <div class="cult-map" :style="{ gridTemplateColumns: 'repeat(' + region.width + ', minmax(0, 1fr))', gridTemplateRows: 'repeat(' + region.height + ', minmax(0, 1fr))' }" role="group" :aria-label="region.name + '地图'">
      <button v-for="tile in tiles" :key="tile.x + '-' + tile.y" :class="{current: tile.here, occupied: tile.monster}"
        :aria-label="[tile.x + 1, tile.y + 1, tile.here ? '我在这里' : '', tile.monster?.name, ...tile.others.map(p => p.name)].filter(Boolean).join('，')"
        :disabled="locked || tile.here" @click="choose(tile.x, tile.y)">
        <img v-if="tile.monster && ['normal','elite'].includes(tile.monster.target)" class="terrain-marker"
          :src="'/images/cultivation/monster-' + region.id + '-' + tile.monster.target + '.webp'" width="52" height="52" alt="">
        <span v-if="tile.monster" class="beast-label">{{ tile.monster.target === 'elite' ? '精英' : '魔兽' }}</span>
        <span v-if="tile.others.length" class="visitor-label">{{ tile.others.length }} 人</span>
      </button>
    </div>
    <div ref="marker" class="terrain-player" aria-hidden="true" :style="{
      width: 100 / region.width + '%', height: 100 / region.height + '%', transform: tileTransform(world.x, world.y)
    }">
      <span class="here-label">我</span>
      <CultivationAvatar :look="look" :dye="dye" :direction="direction" :walking="walking" size="map" />
    </div>
  </div>
</template>

<style scoped>
.terrain { position: relative; isolation: isolate; border: 1px solid #647a68; border-radius: .65rem; overflow: hidden; background: #bacbb4; }
.terrain-ground { width: 100%; height: auto; aspect-ratio: 1; display: block; object-fit: cover; }
.terrain .cult-map { position: absolute; inset: 0; gap: 0; }
.terrain .cult-map button { position: relative; display: block; padding: 0; border-radius: 0; min-height: 0; border: 1px solid rgb(247 247 223 / 39%); background: transparent; }
.terrain .cult-map button.current { box-shadow: inset 0 0 0 2px #204d43; background: rgb(255 255 255 / 10%); }
.terrain .cult-map button:focus-visible { outline: 3px solid #102c23; outline-offset: -4px; z-index: 1; }
.terrain .cult-map button:enabled:hover { background: rgb(255 249 219 / 23%); }
.terrain-marker { position: absolute; inset: 3% 12% 15%; width: 76%; height: 82%; object-fit: contain; filter: drop-shadow(0 1px 2px #eff4df); }
.terrain .cult-map button span { position: absolute; font: 650 clamp(.62rem, 2vw, .78rem)/1.3 system-ui, sans-serif; padding: 0 .25em; border-radius: .18em; }
.here-label { position: absolute; inset: 3% auto auto 3%; padding: 0 .25em; border-radius: .18em; background: #28594c; color: white; font: 650 clamp(.62rem, 2vw, .78rem)/1.3 system-ui, sans-serif; }
.visitor-label { inset: 3% 3% auto auto; background: #fffcdd; color: #28392f; }
.beast-label { inset: auto 50% 3% auto; transform: translateX(50%); white-space: nowrap; color: #fff9e5; background: #614d3e; }
.terrain-player {
  position: absolute;
  inset: 0 auto auto 0;
  display: grid;
  place-items: center;
  z-index: 1;
  pointer-events: none;
}
.terrain .cult-map button.current .terrain-marker { inset: 2% 0 auto auto; width: 49%; height: 57%; }
</style>
