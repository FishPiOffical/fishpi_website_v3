<script lang="ts">
// 仅在本页内记住“稍后”，进入沉浸阅读或工作模式再返回也不重复打断。
let deferred = ''
</script>

<script setup lang="ts">
import { getActivePinia } from 'pinia'
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { draftReason } from './drafts'
import { pendingWriteReason } from './pendingWrites'
import { watchReleases, type Release } from './release'

const title = useId()
const pinia = getActivePinia()!
const dialog = ref<HTMLDialogElement>()
const release = ref<Release | null>(null)
const busy = ref(false)
const message = ref('')
let monitor: ReturnType<typeof watchReleases>
let attempt = 0

function blocker() {
  return draftReason() || pendingWriteReason(pinia)
}

function open() {
  if (!release.value || !dialog.value || dialog.value.open) return
  message.value = blocker() || ''
  dialog.value.showModal()
}

function later() {
  attempt++
  busy.value = false
  deferred = release.value?.id ?? ''
}

async function found(next: Release | null) {
  if (!next) {
    dialog.value?.close()
    release.value = null
    return
  }
  release.value = next
  await nextTick()
  if (dialog.value?.open) {
    message.value = '有更新的版本，请查看最新说明。'
    return
  }
  // 抢焦点会打断中文输入、确认框和游戏，留一个随时可点的导航入口。
  if (document.hidden || next.id === deferred || blocker() || document.fullscreenElement
    || document.activeElement?.matches('input, textarea, select, [contenteditable="true"], [role="textbox"]')
    || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])')) return
  open()
}

async function update() {
  if (busy.value || !release.value || !monitor) return
  message.value = blocker() || ''
  if (message.value) return
  busy.value = true
  const requested = release.value.id
  const mine = ++attempt
  try {
    const latest = await monitor.verify()
    if (mine !== attempt || !dialog.value?.open) return
    if (latest?.id !== requested) return
    // 核对期间可能产生另一笔待确认操作，或用户已经切到了其他标签页。
    message.value = blocker() || (document.hidden ? '回到本页后，请重新点击更新。' : '')
    if (message.value) return
    monitor.activate(requested)
    window.location.reload()
  } catch {
    if (mine === attempt) message.value = '暂时无法确认新版本，请检查网络后重试。'
  } finally {
    if (mine === attempt) busy.value = false
  }
}

onMounted(() => { monitor = watchReleases(found) })
onBeforeUnmount(() => {
  attempt++
  monitor?.stop()
  dialog.value?.close()
})
</script>

<template>
  <template v-if="release">
    <button type="button" class="update-entry" title="查看版本更新" aria-haspopup="dialog" @click="open">
      <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M10 13V3m-4 4 4-4 4 4M3 12v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
      </svg>
      有更新
    </button>
    <Teleport to="body">
      <dialog ref="dialog" class="website-update" :aria-labelledby="title" @close="later">
        <div class="release-heading">
          <img src="/logo.png" alt="" width="48" height="48" />
          <div>
            <h1 :id="title">摸鱼派有新版本了</h1>
            <p>版本 {{ release.version }}</p>
          </div>
        </div>
        <ul>
          <li v-for="(line, index) in release.changes" :key="index">{{ line }}</li>
        </ul>
        <p class="hint" :class="{ warning: message }" role="status">{{ message || '更新会刷新当前页面，其他标签页保持原样。' }}</p>
        <form method="dialog">
          <button type="submit" autofocus>稍后再说</button>
          <button type="button" class="install" :disabled="busy" @click="update">{{ busy ? '正在检查…' : '立即更新' }}</button>
        </form>
      </dialog>
    </Teleport>
  </template>
</template>

<style scoped>
.update-entry {
  flex: none; display: inline-flex; align-items: center; gap: 4px;
  padding: 5px 9px; min-height: 32px; margin-right: 4px; border: 0; border-radius: 8px;
  font: inherit; font-size: 13px; font-weight: 600; color: var(--fp-primary-ink, var(--fp-primary));
  background: var(--fp-primary-soft); cursor: pointer;
}
.update-entry:hover { background: color-mix(in srgb, var(--fp-primary) 20%, transparent); }
.website-update {
  box-sizing: border-box; width: min(430px, 100% - 28px); max-width: none; margin: auto;
  max-height: calc(100dvh - 40px); padding: clamp(20px, 5vw, 28px); border-radius: 18px;
  border: 1px solid var(--fp-border); color: var(--fp-text); background: var(--fp-card);
  box-shadow: var(--fp-dialog-shadow); font: inherit; overflow: auto; overscroll-behavior: contain;
}
.website-update::backdrop { background: var(--fp-mask-bg); overflow: hidden; overscroll-behavior: contain; }
.release-heading { display: flex; align-items: center; gap: 14px; }
.release-heading img { border-radius: 13px; }
h1 { color: var(--fp-title); font-size: 20px; font-weight: 650; line-height: 1.4; margin: 0 0 3px; }
p { color: var(--fp-muted); font-size: 13px; line-height: 1.6; margin: 0; }
ul { margin: 22px 0 16px; padding: 18px 0 0 19px; border-top: 1px solid var(--fp-border); }
li { padding-left: 2px; font-size: 15px; line-height: 1.65; overflow-wrap: anywhere; }
li + li { margin-top: 9px; }
li::marker { color: var(--fp-primary); }
.warning { color: var(--fp-title); font-weight: 600; }
form { display: flex; gap: 12px; margin-top: 21px; }
form button {
  min-height: 44px; flex: 1; padding: 8px; font: inherit; font-size: 15px; font-weight: 500;
  border: 1px solid var(--fp-border-strong); border-radius: 10px; background: transparent;
  color: var(--fp-text); cursor: pointer; transition: background-color 140ms ease;
}
form button:hover { background: var(--fp-hover); }
form .install { background: var(--fp-primary-fill, #36752e); color: white; border-color: transparent; }
form .install:hover { background: var(--fp-primary-fill-hover, #2d6527); }
form .install:disabled { opacity: .72; cursor: wait; }
button:focus-visible { outline: 2px solid var(--fp-primary); outline-offset: 2px; }
@media (prefers-reduced-motion: no-preference) {
  .website-update[open] { animation: appear .16s ease-out; }
  button:active:not(:disabled) { transform: translateY(1px); }
  @keyframes appear { from { opacity: 0; transform: translateY(5px); } }
}
@media (prefers-reduced-motion: reduce) { form button { transition: none; } }
</style>
