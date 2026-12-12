<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import FpDialog from '@/components/FpDialog.vue'
import { siteDialogCountKey } from '@/composables/useDialog'
import { useSettingsDrawerStore } from '@/stores/settingsDrawer'
import { dismissInvitation, invitationKey, mayInvite, nextInvitationCheck } from './invitation'
import { scheduleTime } from './story'
import { useYearbook } from './useYearbook'
import YearbookScene from './YearbookScene.vue'

const props = defineProps<{ owner: string; blocked: boolean }>()
const dialogs = inject(siteDialogCountKey, null)
const settings = useSettingsDrawerStore()
const { status, busy, error, load, signedIn } = useYearbook('manual')
const open = ref(false)
const opensAt = ref(Date.parse('2026-12-31T10:00:00+08:00'))
const bookingAt = Date.parse('2026-12-13T00:00:00+08:00')
const previewAt = bookingAt - 86_400_000
const preview = ref(false)
const ticket = ref<HTMLElement>()
const reserved = computed(() => status.value?.state === 'reserved')
let previous: HTMLElement | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let obstruction: MutationObserver | undefined
let mounted = false
let expires = 0
let checked = false

function wakeAt(time: number) {
  clearTimeout(timer)
  timer = setTimeout(check, Math.min(2_147_000_000, Math.max(0, time - Date.now()) + 50))
}

function eligible() {
  if (props.blocked || settings.open || dialogs?.value || document.hidden) return false
  if (document.activeElement?.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
    return false
  // 原生弹窗和非 FpDialog 浮层没有共享计数。只在实际被遮挡期间等待它关闭。
  const other = Array.from(document.querySelectorAll('dialog[open], [role="dialog"]:not([hidden])')).find(
    (el) => el.getClientRects().length && el.getAttribute('aria-hidden') !== 'true',
  )
  if (!other) return true
  obstruction ??= new MutationObserver(check)
  obstruction.observe(document.body, { childList: true, subtree: true })
  obstruction.observe(other, {
    attributes: true,
    attributeFilter: ['open', 'hidden', 'aria-hidden', 'style', 'class'],
  })
  return false
}

function hide() {
  clearTimeout(timer)
  open.value = false
  if (ticket.value?.contains(document.activeElement)) previous?.focus({ preventScroll: true })
}
function dismiss(permanently = false) {
  if (!reserved.value) dismissInvitation(props.owner, permanently)
  hide()
  if (preview.value && !permanently) wakeAt(bookingAt)
}
function sync(event: StorageEvent) {
  if (event.key !== invitationKey(props.owner) || mayInvite(props.owner)) return
  hide()
  if (Date.now() < bookingAt && event.newValue !== 'off') wakeAt(bookingAt)
}
function present(until: number) {
  expires = until
  wakeAt(until)
  previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  open.value = true
  void nextTick(() => ticket.value?.focus({ preventScroll: true }))
}

// 预告不请求接口。到预约时间再读取本人状态，输入、切后台或系统弹窗只推迟展示。
async function check() {
  obstruction?.disconnect()
  if (!mounted || !signedIn.value || busy.value) return
  const now = Date.now()
  if (open.value) {
    if (now < expires) return
    hide()
    if (!preview.value) return
  }
  if (now < previewAt) return wakeAt(previewAt)
  if (now < bookingAt) wakeAt(bookingAt)
  if (now >= opensAt.value || !mayInvite(props.owner)) return
  if (now < bookingAt) {
    if (eligible()) {
      preview.value = true
      present(bookingAt)
    }
    return
  }
  if (!eligible()) return
  preview.value = false
  if (!checked) {
    const next = nextInvitationCheck(props.owner)
    if (next) return wakeAt(next)
    checked = true
    await load()
    if (!mounted) return
    const data = status.value
    if (data?.state === 'upcoming') {
      // 浏览器时钟快于服务端，等到服务器给出的开放时刻再核对。
      checked = false
      wakeAt(Date.now() + data.bookingAt - data.serverTime)
      return
    }
    if (data?.state !== 'available' || data.serverTime >= data.opensAt) return
    opensAt.value = data.opensAt
    expires = Date.now() + data.opensAt - data.serverTime
  }
  if (status.value?.state === 'available' && Date.now() < expires && mayInvite(props.owner) && eligible())
    present(expires)
}
function afterFocus() {
  void nextTick(check)
}
function resumeRead() {
  if (open.value || !error.value) return
  checked = false
  void nextTick(check)
}
function cycleFocus(event: KeyboardEvent) {
  const buttons = ticket.value?.querySelectorAll('button')
  if (!buttons?.length) return
  const first = buttons[0]!,
    last = buttons[buttons.length - 1]!
  if (event.shiftKey && (event.target === first || event.target === ticket.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && event.target === last) {
    event.preventDefault()
    first.focus()
  }
}
async function act() {
  if (!open.value || busy.value) return
  if (preview.value) return dismiss()
  if (reserved.value || Date.now() >= expires) return hide()
  // 提交结果未知或回读失败时，按钮只核对本人状态。
  await load(!error.value)
  if (status.value && status.value.serverTime >= status.value.opensAt) hide()
}

watch([() => props.blocked, () => settings.open, () => dialogs?.value], check, { flush: 'post' })
onMounted(() => {
  mounted = true
  window.addEventListener('storage', sync)
  window.addEventListener('fp:retry-public', resumeRead)
  document.addEventListener('visibilitychange', check)
  document.addEventListener('focusout', afterFocus)
  void check()
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(timer)
  obstruction?.disconnect()
  window.removeEventListener('storage', sync)
  window.removeEventListener('fp:retry-public', resumeRead)
  document.removeEventListener('visibilitychange', check)
  document.removeEventListener('focusout', afterFocus)
})
</script>

<template>
  <FpDialog :open="open" title="2026 摸鱼年报预约" :width="438" flush hide-header @close="dismiss()">
    <section ref="ticket" class="ticket" tabindex="-1" @keydown.tab="cycleFocus">
      <div class="harbor">
        <YearbookScene scene="welcome" decorative />
        <div class="letter">
          <div class="mast">
            <svg
              viewBox="0 0 26 24"
              width="25"
              height="23"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M2 14h22l-4 5H6ZM13 2v10h9L13 2Zm-3 3-6 7h6V5ZM2 22q3-2 6 0t6 0t6 0q2-1 4 0" />
            </svg>
            摸鱼派 · 年度船票
          </div>
          <h2>2026 摸鱼年报</h2>
          <p>这一年，哪个词最像你？</p>
        </div>
        <button class="close" type="button" aria-label="关闭" @click="dismiss()">
          <svg
            viewBox="0 0 20 20"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="m4 4 12 12M4 16 16 4" />
          </svg>
        </button>
      </div>
      <div class="stub">
        <div class="boarding">
          <div>
            <span>{{ preview ? '开放预约' : '开放查看' }} · 北京时间</span>
            <strong>{{ scheduleTime(preview ? bookingAt : opensAt) }}</strong>
          </div>
          <div aria-live="polite">
            <span v-if="reserved" class="stamp">已预约</span>
            <span v-else class="barcode" aria-hidden="true"></span>
          </div>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <button class="primary" type="button" :aria-disabled="busy" @click="act">
          {{
            preview ? '知道了' : busy ? '请稍候…' : error ? '核对预约结果' : reserved ? '收好船票' : '预约我的年报'
          }}
          <svg
            v-if="!reserved && !preview"
            width="21"
            height="20"
            viewBox="0 0 21 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M2 10h16m-6-6 6 6-6 6" />
          </svg>
        </button>
        <div class="options">
          <span v-if="reserved">届时从头像菜单打开「2026 摸鱼年报」</span>
          <template v-else>
            <span v-if="preview">开放后可从头像菜单预约</span>
            <button v-else type="button" @click="dismiss()">稍后再说</button>
            <button type="button" title="此账号在本浏览器不再收到今年的预约提醒" @click="dismiss(true)">
              不再弹出
            </button>
          </template>
        </div>
      </div>
    </section>
  </FpDialog>
</template>

<style scoped>
.ticket {
  --ink: #10464c;
  --paper: #fffaf0;
  background: var(--paper);
  color: var(--ink);
  outline: none;
}
.harbor {
  position: relative;
  background: #d8f2ed;
  height: clamp(258px, 70vw, 308px);
}
.letter {
  position: relative;
  padding: 22px clamp(20px, 6vw, 30px);
  pointer-events: none;
}
.mast {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  letter-spacing: 0.14em;
  font-weight: 600;
}
.mast svg {
  color: #b64a2c;
}
h2,
strong,
.stamp {
  font-family: 'Songti SC', STSong, 'Noto Serif SC', serif;
  font-weight: 700;
  color: var(--ink);
}
h2 {
  margin: 18px 0 6px;
  font-size: clamp(26px, 8.2vw, 38px);
  line-height: 1.25;
  letter-spacing: 0.035em;
}
p {
  margin: 0;
}
.letter p {
  letter-spacing: 0.045em;
  font-size: clamp(13px, 3.5vw, 16px);
}
button {
  background: none;
  border: 0;
  color: inherit;
  cursor: pointer;
  font: inherit;
  padding: 0;
  transition:
    background-color 0.18s,
    transform 0.18s;
}
button:focus-visible {
  outline: 2px solid #bf4f29;
  outline-offset: 2px;
}
.close {
  position: absolute;
  right: 10px;
  top: 10px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
.close:hover {
  background: #ffffff80;
}
.stub {
  padding: 0 clamp(20px, 6vw, 30px) 8px;
}
.boarding {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 18px 0;
  margin-bottom: 18px;
  border-bottom: 1px dashed #a8b7ab;
  font-size: 12px;
  color: #4d6868;
  letter-spacing: 0.08em;
}
strong {
  display: block;
  margin-top: 2px;
  font-size: clamp(19px, 5.8vw, 25px);
  line-height: 1.4;
  letter-spacing: 0.02em;
}
.barcode {
  display: block;
  width: clamp(53px, 18vw, 92px);
  height: 37px;
  background: repeating-linear-gradient(
    90deg,
    #255758 0 2px,
    transparent 2px 4px,
    #255758 4px 5px,
    transparent 5px 7px,
    #255758 7px 11px,
    transparent 11px 14px,
    #255758 14px 15px,
    transparent 15px 18px,
    #255758 18px 21px,
    transparent 21px 23px
  );
}
.stamp {
  display: block;
  transform: rotate(-8deg);
  border: 3px double;
  border-radius: 5px;
  padding: 2px 6px;
  font-size: clamp(15px, 4vw, 20px);
  color: #b0442d;
  white-space: nowrap;
}
.stub p {
  margin-bottom: 12px;
  color: #983820;
  overflow-wrap: anywhere;
}
.primary {
  width: 100%;
  position: relative;
  border-radius: 30px;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: 0.04em;
  height: 48px;
  background: #0d655c;
  color: white;
}
.primary svg {
  position: absolute;
  right: 20px;
  top: 14px;
}
.primary:hover {
  background: #08554f;
  transform: translateY(-1px);
}
.primary:active {
  transform: translateY(1px);
}
.primary[aria-disabled='true'] {
  cursor: wait;
  opacity: 0.8;
}
.options {
  min-height: 44px;
  margin-top: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  text-align: center;
  color: #526865;
}
.options button {
  min-height: 44px;
  padding: 0 18px;
  position: relative;
}
.options button + button:before {
  content: '';
  position: absolute;
  left: 0;
  top: 15px;
  height: 14px;
  border-left: 1px solid #bbc4b9;
}
.options button:hover {
  color: var(--ink);
  text-decoration: underline;
}
@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
  .primary:is(:hover, :active) {
    transform: none;
  }
}
</style>
