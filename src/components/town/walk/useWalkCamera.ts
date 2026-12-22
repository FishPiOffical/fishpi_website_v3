import { computed, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue'
import { height, point, width, type Point } from './paths'

const offset = (center: number, viewport: number, extent: number) =>
  Math.round(Math.max(viewport - extent, Math.min(0, viewport / 2 - center)))

/** 坐标、点击和拖动都按同一比例换算。拖动画面只挪镜头，再次走动才回到人物。 */
export function useWalkCamera(position: Ref<Point>) {
  const viewport = ref<HTMLElement>()
  const size = shallowRef(point(0, 0))
  const close = ref(false)
  const origin = shallowRef<Point>()
  const camera = computed(() => {
    const { x, y } = size.value
    const scale = close.value ? Math.max(x / width * 1.65, y / height, .68) : x / width
    const center = origin.value ?? position.value
    return { x: offset(center.x * scale, x, width * scale), y: offset(center.y * scale, y, height * scale), scale }
  })
  const boardStyle = computed(() => {
    const { x, y, scale } = camera.value
    return {
      width: width * scale + 'px', height: height * scale + 'px',
      transform: 'translate3d(' + x + 'px,' + y + 'px,0)',
    }
  })
  function focusMap() { viewport.value?.focus({ preventScroll: true }) }
  function follow() { origin.value = undefined }
  function toggleZoom() {
    close.value = !close.value
    follow()
  }
  function visible(p: Point) {
    const { x, y, scale } = camera.value
    const cx = p.x * scale + x, cy = p.y * scale + y
    return !close.value || (cx >= 44 && cy >= 18 && cx <= size.value.x - 44 && cy <= size.value.y - 18)
  }

  let drag: { id: number; x: number; y: number; start: Point } | undefined
  let moved = false
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return
    moved = false
    if (!close.value) return
    const { x, y, scale } = camera.value
    const start = point((size.value.x / 2 - x) / scale, (size.value.y / 2 - y) / scale)
    drag = { start, id: event.pointerId, x: event.clientX, y: event.clientY }
    // 把点击留给路牌本身，拖过边缘时也能收到松手事件。
    const node = (event.target as Element).closest('button') ?? viewport.value
    node?.setPointerCapture(event.pointerId)
  }
  function pan(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (!moved && Math.hypot(dx, dy) < 6) return
    moved = true
    const { scale } = camera.value
    origin.value = point(drag.start.x - dx / scale, drag.start.y - dy / scale)
  }
  function up(event: PointerEvent) {
    if (event.pointerId === drag?.id) drag = undefined
  }
  function target(event: MouseEvent) {
    if (!viewport.value || (event.detail && moved)) return
    const rect = viewport.value.getBoundingClientRect()
    const { x, y, scale } = camera.value
    if (!scale) return
    return point((event.clientX - x - rect.left) / scale, (event.clientY - y - rect.top) / scale)
  }
  let observer: ResizeObserver | undefined
  onMounted(() => {
    observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (rect) size.value = point(rect.width, rect.height)
    })
    if (viewport.value) observer.observe(viewport.value)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return { viewport, follow, focusMap, toggleZoom, visible, boardStyle, close, origin, down, pan, up, target }
}
