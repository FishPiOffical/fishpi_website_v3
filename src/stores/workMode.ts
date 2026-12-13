import { defineStore } from 'pinia'
import { ref } from 'vue'

export const siteShortcuts = [
  { code: 'KeyW', key: 'W', label: '切换工作模式', path: '' },
  { code: 'Digit1', key: '1', label: '聊天室', path: '/cr' },
  { code: 'Digit2', key: '2', label: '最新帖子', path: '/recent' },
  { code: 'Digit3', key: '3', label: '关注动态', path: '/watch' },
] as const

export function siteShortcut(event: KeyboardEvent) {
  if (!event.altKey || event.shiftKey || event.metaKey || event.ctrlKey || event.repeat ||
    event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.getModifierState?.('AltGraph')) return
  const shortcut = siteShortcuts.find(item => item.code === event.code)
  if (!shortcut) return
  if (event.composedPath().some(node => node instanceof HTMLElement && (
    node.isContentEditable || node.matches('input, textarea, select, [role="textbox"], [role="combobox"], [role="dialog"], .vditor')
  ))) return
  return shortcut
}

export const useWorkModeStore = defineStore('workMode', () => {
  const active = ref(false)
  const shortcuts = ref(true)

  function restore() {
    try {
      active.value = localStorage.getItem('fp.workMode') === 'true'
      shortcuts.value = localStorage.getItem('fp.siteShortcuts') !== 'false'
    } catch { /* 本机设置不可用时仍可在当前页面切换。 */ }
  }
  function setActive(value: boolean) {
    active.value = value
    try { localStorage.setItem('fp.workMode', String(value)) } catch { /* 仅内存 */ }
  }
  function setShortcuts(value: boolean) {
    shortcuts.value = value
    try { localStorage.setItem('fp.siteShortcuts', String(value)) } catch { /* 仅内存 */ }
  }
  return { active, shortcuts, restore, setActive, setShortcuts }
})
