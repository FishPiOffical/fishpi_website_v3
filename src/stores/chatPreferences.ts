import { defineStore } from 'pinia'
import { useWorkModeStore } from '@/stores/workMode'
import { computed, ref } from 'vue'
import type { ChatSendShortcut } from '@/utils/chatSendShortcut'

const storageKey = 'fp.chat.sendShortcut'
const positionKey = 'fp.chat.inputPosition'
export const chatInputPositions = { auto: '随聊天布局', top: '消息上方', bottom: '消息下方' } as const
export type ChatInputPosition = keyof typeof chatInputPositions

export const useChatPreferencesStore = defineStore('chatPreferences', () => {
  const work = useWorkModeStore()
  const simpleChoice = ref(false)
  // 工作模式只覆盖显示，不改用户原先选择的聊天室外观。
  const simpleMode = computed({
    get: () => simpleChoice.value || work.active,
    set: (value: boolean) => { simpleChoice.value = value },
  })
  const mountEffects = ref(true)
  const sakuraEffects = ref(true)
  const showMountEffects = computed(() => mountEffects.value && !simpleMode.value)
  const showSakuraEffects = computed(() => sakuraEffects.value && !simpleMode.value)
  const sendShortcut = ref<ChatSendShortcut>('mod-enter')
  const inputPosition = ref<ChatInputPosition>('auto')

  function restore() {
    try {
      simpleMode.value = localStorage.getItem('fp.chat.simpleMode') === 'true'
      mountEffects.value = localStorage.getItem('fp.chat.mountEffects') !== 'false'
      sakuraEffects.value = localStorage.getItem('fp.chat.sakuraEffects') !== 'false'
      const saved = localStorage.getItem(storageKey)
      if (saved === 'ctrl-enter') sendShortcut.value = 'mod-enter'
      else if (saved === 'mod-enter' || saved === 'enter') sendShortcut.value = saved
      const position = localStorage.getItem(positionKey)
      if (position === 'top' || position === 'bottom') inputPosition.value = position
    } catch {
      // 存储不可用时继续使用本次页面中的设置。
    }
  }

  function setSendShortcut(shortcut: ChatSendShortcut) {
    sendShortcut.value = shortcut
    try {
      localStorage.setItem(storageKey, shortcut)
    } catch {
      // 无法保存时仍允许立即切换快捷键。
    }
  }

  function setInputPosition(position: ChatInputPosition) {
    inputPosition.value = position
    try { localStorage.setItem(positionKey, position) } catch { /* 存储不可用时仍立即生效。 */ }
  }

  function setSimpleMode(enabled: boolean) {
    simpleMode.value = enabled
    try { localStorage.setItem('fp.chat.simpleMode', String(enabled)) } catch { /* 存储不可用时仍立即生效。 */ }
  }

  function setMountEffects(enabled: boolean) {
    mountEffects.value = enabled
    try { localStorage.setItem('fp.chat.mountEffects', String(enabled)) } catch { /* 本机存储不可用时保留当前选择。 */ }
  }
  function setSakuraEffects(enabled: boolean) {
    sakuraEffects.value = enabled
    try { localStorage.setItem('fp.chat.sakuraEffects', String(enabled)) } catch { /* 存储不可用时保留当前选择。 */ }
  }

  return { simpleChoice, simpleMode, showMountEffects, setSimpleMode, inputPosition, setInputPosition, sendShortcut, mountEffects, restore, setSendShortcut, setMountEffects,
    sakuraEffects, showSakuraEffects, setSakuraEffects }
})
