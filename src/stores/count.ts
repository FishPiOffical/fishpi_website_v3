import { computed, ref, useTemplateRef, watch } from 'vue'
import { defineStore } from 'pinia'

/** 与现网 js/count.js 共用 localStorage 键与字段，同域下设置互通。 */
export interface CountData {
  /** 下班时间 HHmm */
  time: string
  /** 午饭时间 HHmm */
  lunch: string
  /** 日薪，0 表示不显示 */
  salary: string
  /** 上班时间 HHmm */
  startTime: string
  left?: number
  top?: number
}

export type CountView =
  | { kind: 'lunch'; time: string }
  | { kind: 'work'; time: string; earned: string | null }
  | { kind: 'done'; salary: string | null }

export interface CountToast {
  type: 'success' | 'danger'
  text: string
}

const STORAGE_KEY = 'count'

function normalize(raw: Partial<CountData> | null | undefined): CountData {
  const d = raw || {}
  const salary = String(d.salary ?? '365')
  return {
    time: d.time || '1800',
    lunch: d.lunch || '1130',
    salary: /^\d+(\.\d+)?$/.test(salary) ? salary : '365',
    startTime: d.startTime || '0900',
    left: Number.isFinite(d.left) ? d.left : undefined,
    top: Number.isFinite(d.top) ? d.top : undefined,
  }
}

function todayAt(hhmm: string, base: Date) {
  const [h, m] = (hhmm.match(/\d{2}/g) || ['00', '00']).map(Number)
  const d = new Date(base)
  d.setHours(h || 0, m || 0, 0, 0)
  return d
}

function fmt(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

export const useCountStore = defineStore('count', () => {
  const data = ref<CountData>(normalize(null))
  const loaded = ref(false)
  const view = ref<CountView | null>(null)
  const toast = ref<CountToast | null>(null)

  const enabled = computed(() => loaded.value)

  let running = false
  let visibleClocks = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let toastTimer: ReturnType<typeof setTimeout> | undefined
  const firedAlarms = new Map<string, number>()

  function load() {
    if (typeof localStorage === 'undefined') return
    try {
      data.value = normalize(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'))
    } catch {
      data.value = normalize(null)
    }
    loaded.value = true
    save()
  }

  function save() {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data.value))
  }

  function update(patch: Partial<CountData>) {
    data.value = normalize({ ...data.value, ...patch })
    save()
  }

  function alarm(key: string, at: Date, type: CountToast['type'], text: string) {
    if (firedAlarms.get(key) === at.getTime()) return
    firedAlarms.set(key, at.getTime())
    toast.value = { type, text }
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast.value = null), 30000)
  }

  function tick() {
    clearTimeout(timer)
    if (!running || !enabled.value) return
    const now = new Date()
    const d = data.value
    const salary = Number.parseFloat(d.salary) || 0
    const lunch = todayAt(d.lunch, now)
    const end = todayAt(d.time, now)
    const eatMs = lunch.getTime() - now.getTime()
    const leftMs = end.getTime() - now.getTime()

    // 定时器可能比整点稍晚执行。提醒独立于面板显示，避免整点刚过就错过。
    const due = (ms: number) => ms <= 0 && ms > -1000
    if (due(eatMs)) alarm('lunch', lunch, 'success', '中午咯，该吃饭啦～')
    if (due(leftMs - 120000)) alarm('soon', end, 'danger', '马上就要下班啦，赶快收拾收拾吧～')
    if (due(leftMs)) {
      alarm('off', end, 'success', salary > 0 ? `下班啦！今天你赚了￥${d.salary}！` : '下班了！下班了！下班了！！！')
    }

    const midnight = new Date(now)
    midnight.setHours(24, 0, 0, 0)
    let delay = midnight.getTime() - now.getTime()
    for (const ms of [eatMs, leftMs - 120000, leftMs]) {
      if (ms > 0) delay = Math.min(delay, ms)
    }

    if (eatMs > 0 && eatMs < 3600_000) {
      view.value = { kind: 'lunch', time: fmt(eatMs) }
    } else if (leftMs > 0) {
      let earned: string | null = null
      if (salary > 0) {
        const start = todayAt(d.startTime, now)
        const workMs = end.getTime() - start.getTime()
        const passed = Math.min(Math.max(now.getTime() - start.getTime(), 0), Math.max(workMs, 0))
        earned = (workMs > 0 ? (salary * passed) / workMs : 0).toFixed(3)
      }
      view.value = { kind: 'work', time: fmt(leftMs), earned }
    } else {
      view.value = { kind: 'done', salary: salary > 0 ? d.salary : null }
    }

    // 卡片和折叠摘要共用一个计时器。没有可见读者时只等下一次提醒或本地午夜。
    if (visibleClocks && !document.hidden && view.value.kind !== 'done') delay = Math.min(delay, 200)
    timer = setTimeout(tick, delay)
  }

  function observeClock(element: HTMLElement) {
    let visible = false
    let disposed = false
    function change(next: boolean) {
      if (disposed || next === visible) return
      visible = next
      visibleClocks += next ? 1 : -1
      if (visibleClocks === (next ? 1 : 0)) tick()
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null
      : new IntersectionObserver(entries => change(!!entries.at(-1)?.isIntersecting))
    if (observer) observer.observe(element)
    else change(true)
    return () => {
      observer?.disconnect()
      change(false)
      disposed = true
    }
  }

  function stop() {
    running = false
    clearTimeout(timer)
    dismissToast()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', tick)
  }

  function start() {
    if (running || typeof document === 'undefined') return
    running = true
    document.addEventListener('visibilitychange', tick)
    tick()
  }

  watch(
    [enabled, () => data.value.time, () => data.value.lunch, () => data.value.startTime, () => data.value.salary],
    tick,
    { flush: 'sync' },
  )

  function dismissToast() {
    toast.value = null
    clearTimeout(toastTimer)
  }

  return { data, loaded, enabled, view, toast, load, save, update, start, stop, observeClock, dismissToast }
})

/** 绑定到实际显示数字的节点。v-if 切换、换页和卸载时自动取消观察。 */
export function useCountClock(name: string) {
  const count = useCountStore()
  const element = useTemplateRef<HTMLElement>(name)
  watch(element, (node, _, cleanup) => {
    if (node) cleanup(count.observeClock(node))
  }, { flush: 'post' })
}
