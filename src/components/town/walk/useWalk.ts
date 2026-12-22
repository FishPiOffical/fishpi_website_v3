import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import type { TownStop } from '@/api/v3-town'
import { avatarDirections, type AvatarDirection } from '@/components/cultivation/paperDoll'
import { along, distance, doors, onPath, pathTo, point, square, type Point } from './paths'
import { stopAt } from './guide'

const speed = 265
const keys = new Map([
  ['ArrowLeft', point(-1, 0)], ['ArrowRight', point(1, 0)], ['ArrowUp', point(0, -1)], ['ArrowDown', point(0, 1)],
  ['a', point(-1, 0)], ['d', point(1, 0)], ['w', point(0, -1)], ['s', point(0, 1)],
])
const keyName = (key: string) => key.length === 1 ? key.toLowerCase() : key

/** 沿玩家刚走过的短路段跟随，转弯时不会斜穿河面。只保留约一步的足迹。 */
function companion(at: Point) {
  const tail = pathTo(at, at === square ? point(425, 486) : square)
  const path = [at]
  let left = 74
  for (const p of tail) {
    const prev = path[0]!
    const span = distance(prev, p)
    path.unshift(span > left ? along(prev, p, left / span) : p)
    left -= span
    if (left <= 0) break
  }
  return path
}

export function useWalk(start?: TownStop) {
  const position = shallowRef(start ? doors[start] : square)
  const direction = ref<AvatarDirection>('s')
  const stride = ref(0)
  const reduced = ref(false)
  const moving = ref(false)
  const destination = ref<TownStop>()
  const route = shallowRef<Point[]>([])
  const here = computed(() => moving.value ? undefined : stopAt(position.value))
  let footprints = companion(position.value)
  const follower = shallowRef(footprints[0]!)
  let last = 0, frame = 0
  const held = new Set<string>()
  const stick = shallowRef(point(0, 0))
  const rest = () => { stick.value = point(0, 0) }

  function advance(p: Point) {
    const previous = position.value
    const span = distance(previous, p)
    if (span < 0.001) return
    const angle = Math.atan2(p.x - previous.x, p.y - previous.y)
    direction.value = avatarDirections[(Math.round(angle * 4 / Math.PI) + 8) % 8]!
    position.value = p
    stride.value += span
    if (distance(footprints.at(-1)!, p) < 3) return
    footprints.push(p)
    let left = 74
    for (let i = footprints.length - 1; i > 0; i--) {
      const a = footprints[i]!, b = footprints[i - 1]!
      const step = distance(a, b)
      if (step >= left) {
        follower.value = along(a, b, left / step)
        footprints.splice(0, i - 1)
        break
      }
      left -= step
    }
  }

  function halt() {
    cancelAnimationFrame(frame)
    last = frame = 0
    held.clear()
    rest()
    moving.value = false
    destination.value = undefined
    route.value = []
  }

  function tick(time: number) {
    frame = 0
    const amount = speed * (last ? Math.min(Math.max(time - last, 0), 48) : 16) / 1000
    last = time
    let { x, y } = stick.value
    for (const key of held) {
      const v = keys.get(key)!
      x += v.x
      y += v.y
    }
    if (x || y) {
      const scale = amount / Math.max(1, Math.hypot(x, y))
      advance(onPath(point(position.value.x + x * scale, position.value.y + y * scale)))
    } else if (route.value.length) {
      let budget = amount
      while (budget > 0 && route.value.length) {
        const next = route.value[0]!
        const span = distance(position.value, next)
        if (span > budget) {
          advance(along(position.value, next, budget / span))
          break
        }
        advance(next)
        route.value = route.value.slice(1)
        budget -= span
      }
    } else if (!held.size) {
      halt()
      return
    }
    frame = requestAnimationFrame(tick)
  }

  function run() {
    moving.value = true
    if (!frame) frame = requestAnimationFrame(tick)
  }

  function go(p: Point, stop?: TownStop) {
    halt()
    const steps = pathTo(position.value, p)
    if (reduced.value) {
      for (const step of steps) advance(step)
      return
    }
    if (!steps.length || distance(steps.at(-1)!, position.value) < 1) return
    destination.value = stop
    route.value = steps
    run()
  }

  function manual() {
    if (route.value.length) {
      destination.value = undefined
      route.value = []
    }
    // 轻点也应起步，按下和松开可能恰好都在下一帧之前发生。
    if (!frame) {
      moving.value = true
      tick(performance.now())
    }
  }

  function steer(v: Point) {
    stick.value = v
    manual()
  }
  function keydown(event: KeyboardEvent) {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'Escape') {
      halt()
      return
    }
    const key = keyName(event.key)
    if (!keys.has(key) || (event.repeat && !held.has(key))) return
    event.preventDefault()
    if (event.repeat) return
    held.add(key)
    manual()
  }
  function keyup(event: KeyboardEvent) { held.delete(keyName(event.key)) }

  let preference: MediaQueryList
  function motion() {
    reduced.value = preference.matches
    if (reduced.value && route.value.length) {
      for (const p of route.value) advance(p)
      halt()
    }
  }
  onMounted(() => {
    preference = matchMedia('(prefers-reduced-motion: reduce)')
    motion()
    preference.addEventListener('change', motion)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', halt)
    document.addEventListener('visibilitychange', halt)
  })
  onBeforeUnmount(() => {
    halt()
    preference?.removeEventListener('change', motion)
    window.removeEventListener('keyup', keyup)
    window.removeEventListener('blur', halt)
    document.removeEventListener('visibilitychange', halt)
    footprints = []
  })
  return { position, direction, follower, stride, moving, reduced, destination, route, here, go, halt, keydown, stick, steer, rest }
}
