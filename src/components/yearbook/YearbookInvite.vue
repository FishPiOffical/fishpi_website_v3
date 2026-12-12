<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import FpDialog from '@/components/FpDialog.vue'
import { siteDialogCountKey } from '@/composables/useDialog'
import { useSettingsDrawerStore } from '@/stores/settingsDrawer'
import { dismissInvitation, invitationKey, mayInvite } from './invitation'
import { scheduleTime } from './story'
import { useYearbook } from './useYearbook'
import YearbookScene from './YearbookScene.vue'

const props = defineProps<{ owner: string; blocked: boolean }>()
const dialogs = inject(siteDialogCountKey, null)
const settings = useSettingsDrawerStore()
const { status, busy, error, load, signedIn } = useYearbook('manual')
const open = ref(false)
const opensAt = ref(0)
const ticket = ref<HTMLElement>()
const reserved = computed(() => status.value?.state === 'reserved')
let previous: HTMLElement | null = null
let expiry: ReturnType<typeof setTimeout> | undefined
let expires = 0

function eligible() {
  return (
    signedIn.value &&
    !props.blocked &&
    !settings.open &&
    !dialogs?.value &&
    !document.hidden &&
    !document.querySelector('dialog[open], [role="dialog"]:not([hidden])') &&
    !document.activeElement?.matches(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
    ) &&
    mayInvite(props.owner)
  )
}

function hide() {
  clearTimeout(expiry)
  open.value = false
  if (ticket.value?.contains(document.activeElement)) previous?.focus({ preventScroll: true })
}
function dismiss(permanently = false) {
  if (!reserved.value) dismissInvitation(props.owner, permanently)
  hide()
}
function sync(event: StorageEvent) {
  if (event.key === invitationKey(props.owner) && !mayInvite(props.owner)) hide()
}
function checkExpiry() {
  if (open.value && Date.now() >= expires) hide()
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
  if (reserved.value || Date.now() >= expires) return hide()
  // 提交结果未知或回读失败时，按钮只核对本人状态。
  await load(!error.value)
  if (status.value && status.value.serverTime >= status.value.opensAt) hide()
}

onMounted(async () => {
  if (!eligible()) return
  await load()
  const data = status.value
  if (data?.state !== 'available' || data.serverTime >= data.opensAt || !eligible()) return
  opensAt.value = data.opensAt
  const remaining = data.opensAt - data.serverTime
  expires = Date.now() + remaining
  expiry = setTimeout(hide, remaining)
  window.addEventListener('storage', sync)
  document.addEventListener('visibilitychange', checkExpiry)
  previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  open.value = true
  await nextTick()
  ticket.value?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  clearTimeout(expiry)
  window.removeEventListener('storage', sync)
  document.removeEventListener('visibilitychange', checkExpiry)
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
            <span>开放查看 · 北京时间</span>
            <strong>{{ scheduleTime(opensAt) }}</strong>
          </div>
          <div aria-live="polite">
            <span v-if="reserved" class="stamp">已预约</span>
            <span v-else class="barcode" aria-hidden="true"></span>
          </div>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <button class="primary" type="button" :aria-disabled="busy" @click="act">
          {{ busy ? '请稍候…' : error ? '核对预约结果' : reserved ? '收好船票' : '预约我的年报' }}
          <svg
            v-if="!reserved"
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
            <button type="button" @click="dismiss()">稍后再说</button>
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
