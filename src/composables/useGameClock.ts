import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/** 倒计时仅用于显示。回到页面及跨过日切时重读，停留期间不轮询。 */
export function useGameClock(game: {
  state: { serverNow: number; nextDay: number } | null
  receivedAt: number
  blocked: boolean
  reload: () => Promise<void>
}) {
  const current = ref(Date.now())
  const now = computed(() => (game.state?.serverNow ?? 0) + Math.max(0, current.value - game.receivedAt))
  let timer: ReturnType<typeof setInterval>
  function tick() {
    current.value = Date.now()
    if (game.state && now.value >= game.state.nextDay && !game.blocked) void game.reload()
  }
  function visibility() {
    clearInterval(timer)
    if (document.hidden) return
    if (!game.blocked) void game.reload()
    tick()
    timer = setInterval(tick, 1000)
  }
  onMounted(() => {
    if (!document.hidden) timer = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', visibility)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', visibility)
  })
  return now
}
