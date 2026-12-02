<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationPaperDoll, CultivationPortraitVariant, CultivationState } from '@/api/v3-cultivation'
import type { AvatarDirection } from './paperDoll'
import CultivationAvatar from './CultivationAvatar.vue'
import CultivationLook from './CultivationLook.vue'
import { hasFixedOutfit } from './itemArt'

const props = defineProps<{
  region: CultivationCatalog['world']['regions'][number]
  catalog: CultivationCatalog
  world: CultivationState['world']
  look: CultivationPaperDoll
  variant?: CultivationPortraitVariant
  dye?: string
  relic?: string
  locked: boolean
  inspect?: boolean
  roaming?: boolean
  bossDetail: string
  selectedTile?: { x: number; y: number } | null
}>()
const emit = defineEmits<{ move: [x: number, y: number]; inspect: [x: number, y: number] }>()
const tiles = computed(() => {
  const { region: area, world } = props
  return Array.from({ length: area.width * area.height }, (_, i) => {
    const x = i % area.width, y = Math.floor(i / area.width)
    const here = x === world.x && y === world.y
    const monster = world.monsters.find(m => m.target === 'elite' && m.hp > 0 && m.x === x && m.y === y)
    const others = world.nearby.filter(p => p.x === x && p.y === y)
    const visitors = others.filter(p => p.paperDoll || hasFixedOutfit(p.outfit)).slice(0, here || monster ? 1 : 2)
    return { x, y, here, monster, others, visitors }
  })
})
const sharesPlayerTile = computed(() => tiles.value.some(t => t.here && (t.monster || t.visitors.length)))

const compass: readonly AvatarDirection[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
const marker = ref<HTMLElement | null>(null)
const direction = ref<AvatarDirection>('se')
const walking = ref(false)
let requested: { x: number; y: number } | null = null
let movement: Animation | null = null
let motionPreference: MediaQueryList | undefined

function choose(tile: typeof tiles.value[number]) {
  const { x, y } = tile
  if (props.inspect) {
    if (tile.others.length) emit('inspect', x, y)
    return
  }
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
  if (!local && !props.roaming) return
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
    <img class="terrain-ground" :src="cultivationImage('map-' + region.id + '.webp')" width="640" height="640" alt="">
    <div class="cult-map" :class="{ 'inspect-mode': inspect }" :style="{ gridTemplateColumns: 'repeat(' + region.width + ', minmax(0, 1fr))', gridTemplateRows: 'repeat(' + region.height + ', minmax(0, 1fr))' }" role="group" :aria-label="region.name + '地图'">
      <button v-for="tile in tiles" :key="tile.x + '-' + tile.y" type="button"
        :class="{ current: tile.here, occupied: tile.monster, visited: tile.visitors.length }"
        :aria-label="[tile.x + 1, tile.y + 1, tile.here ? '我在这里' : '', tile.monster?.name, tile.others.length ? tile.others.length + ' 位道友' : '', ...tile.others.map(p => p.name)].filter(Boolean).join('，')"
        :aria-pressed="inspect && tile.others.length ? selectedTile?.x === tile.x && selectedTile.y === tile.y : undefined"
        :data-item-name="tile.monster?.name" :aria-description="tile.monster ? bossDetail : undefined"
        :aria-disabled="tile.monster && (inspect ? !tile.others.length : locked || tile.here) ? true : undefined"
        :disabled="!tile.monster && (inspect ? !tile.others.length : locked || tile.here)" @click="choose(tile)">
        <img v-if="tile.monster" class="terrain-marker"
          :src="cultivationImage('monster-' + region.id + '-' + tile.monster.target + '.webp')" width="52" height="52" alt="">
        <span v-if="tile.visitors.length" class="visitors" :class="{ pair: tile.visitors.length > 1 }" aria-hidden="true">
          <CultivationLook v-for="(p, i) in tile.visitors" :key="i" marker
            :catalog="catalog" :paper-doll="p.paperDoll" :variant="p.portraitVariant" :relic="p.relic" :outfit="p.outfit" :dye="p.dye" />
        </span>
        <span v-if="tile.monster" class="beast-label">首领</span>
        <span v-if="tile.others.length" class="visitor-label">{{ tile.others.length }} 人</span>
      </button>
    </div>
    <div ref="marker" class="terrain-player" :class="{ shared: sharesPlayerTile && !walking }" aria-hidden="true" :style="{
      width: 100 / region.width + '%', height: 100 / region.height + '%', transform: tileTransform(world.x, world.y)
    }">
      <span class="here-label">我</span>
      <CultivationAvatar :look="look" :variant="variant" :dye="dye" :relic="relic" :direction="direction" :walking="walking" size="map" show-direction />
    </div>
  </div>
</template>

<style scoped>
.terrain {
  position: relative;
  isolation: isolate;
  border: 2px solid color-mix(in srgb, var(--cult-gilt) 62%, #647a68);
  border-radius: .7rem;
  box-shadow: 0 .35rem 1rem rgba(24, 48, 41, .16);
  overflow: hidden;
  background: #bacbb4;
}
.terrain-ground { width: 100%; height: auto; aspect-ratio: 1; display: block; object-fit: cover; }
.terrain .cult-map { position: absolute; inset: 0; gap: 0; }
.terrain .cult-map button {
  position: relative;
  display: block;
  padding: 0;
  border-radius: 0;
  min-height: 0;
  border: 1px solid rgba(250, 244, 222, .32);
  background: transparent;
  box-shadow: none;
}
.terrain .cult-map button.current {
  box-shadow: inset 0 0 0 2px #1f4f42, inset 0 0 14px rgba(246, 223, 155, .42);
  background: rgba(255, 250, 232, .14);
}
.terrain .inspect-mode button.occupied:disabled { opacity: 1; }
.terrain .cult-map button[aria-pressed=true] { box-shadow: inset 0 0 0 3px #ffeba7, inset 0 0 0 5px #385a4b; }
.terrain .cult-map button:focus-visible { outline: 3px solid #102c23; outline-offset: -4px; z-index: 1; }
.terrain .cult-map button:enabled:hover { background: rgba(255, 249, 219, .24); box-shadow: inset 0 0 0 1px rgba(240, 212, 146, .75); }
.terrain-marker { position: absolute; inset: 3% 12% 15%; width: 76%; height: 82%; object-fit: contain; filter: drop-shadow(0 2px 3px #eff4df); }
.visitors { position: absolute; inset: 8% 4% 0; display: grid; place-items: end center; pointer-events: none; }
.visitors.pair .dress--marker { position: absolute; bottom: 0; left: -3%; width: 66%; height: auto; aspect-ratio: 1; }
.visitors.pair .dress--marker + .dress--marker { left: auto; right: -3%; bottom: 5%; }
.current .visitors { inset: auto 0 0 auto; width: 60%; aspect-ratio: 1; }
.occupied:not(.current) .visitors { inset: auto auto 0 -1%; width: 65%; aspect-ratio: 1; }
.terrain .cult-map button.visited.occupied .terrain-marker { inset: 10% 0 auto auto; width: 54%; height: 62%; }
.terrain .cult-map button.current.visited.occupied .terrain-marker { inset: 0 auto auto 28%; width: 44%; height: 42%; }
.terrain .cult-map button.visited.occupied:not(.current) .beast-label { inset: auto 4% 3% auto; transform: none; }
.terrain .cult-map button.current.visited.occupied .beast-label { inset: 29% 50% auto auto; }
.beast-label, .visitor-label { position: absolute; font: 650 clamp(.62rem, 2vw, .76rem)/1.3 var(--cult-display); padding: .04em .32em; border-radius: .22em; }
.here-label {
  position: absolute;
  inset: 3% auto auto 3%;
  padding: .04em .34em;
  border-radius: .22em;
  border: 1px solid #d9be83;
  background: #1f4f42;
  color: #fff6dc;
  font: 700 clamp(.62rem, 2vw, .76rem)/1.3 var(--cult-display);
}
.visitor-label { inset: 3% 3% auto auto; border: 1px solid #c9ba8e; background: #fbf5dfee; color: #243b31; }
.beast-label { inset: auto 50% 3% auto; transform: translateX(50%); white-space: nowrap; color: #fff6df; border: 1px solid #d5ab74; background: #743a2e; }
.terrain-player {
  position: absolute;
  inset: 0 auto auto 0;
  display: grid;
  place-items: center;
  z-index: 1;
  pointer-events: none;
}
.terrain .cult-map button.current .terrain-marker { inset: 2% 0 auto auto; width: 49%; height: 57%; }
.terrain .cult-map button.current.occupied:not(.visited) .beast-label { inset: auto 2% 13% auto; transform: none; }
.terrain-player.shared .cult-avatar { justify-self: start; align-self: end; width: 68%; height: auto; aspect-ratio: 1; }
</style>
