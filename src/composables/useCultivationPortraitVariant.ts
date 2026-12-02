import { computed, inject, provide, type InjectionKey, onMounted, onUnmounted, readonly, ref, shallowReactive, watch } from 'vue'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { profileOperationKey } from '@/api/v3-profile'
import { readCultivationPortraitVariant, saveCultivationPortraitVariant, type CultivationPortraitVariant } from '@/api/v3-cultivation'

export type { CultivationPortraitVariant } from '@/api/v3-cultivation'
export type PortraitSync = 'loading' | 'saving' | 'error' | 'ready'
const previewKey = 'fishpi.cultivation.portrait.v1.preview'
const changeEvent = 'fishpi:cultivation-portrait-style'
const previewChoice = ref<CultivationPortraitVariant>('male')
const unsupportedServerChoices = shallowReactive(new Map<string, CultivationPortraitVariant>())

export function useCultivationPortraitVariant(accountId: () => string | undefined, guestPreview = false) {
  const mounted = ref(false)
  const owner = computed(() => mounted.value ? accountId() : undefined)
  const sessionKey = () => getAuthContextVersion() + ':' + owner.value
  const variant = ref<CultivationPortraitVariant>('male')
  const sync = ref<PortraitSync>('loading')
  const error = ref('')
  const temporary = ref(false)
  const preview = computed(() => guestPreview && !owner.value && mounted.value)
  let flight: AbortController | undefined
  let revision = 0

  function restorePreview() {
    if (temporary.value) return
    try {
      const saved = window.localStorage.getItem(previewKey)
      previewChoice.value = saved === 'female' ? 'female' : 'male'
    } catch { /* Anonymous fitting remains available in memory. */ }
  }

  async function refresh() {
    if (!owner.value || sync.value === 'saving') return
    const current = ++revision, context = getAuthContextVersion()
    flight?.abort()
    const controller = new AbortController()
    flight = controller
    sync.value = 'loading'
    error.value = ''
    try {
      const actual = await readCultivationPortraitVariant(controller.signal)
      if (current !== revision || context !== getAuthContextVersion()) return
      variant.value = actual
      unsupportedServerChoices.delete(sessionKey())
      temporary.value = false
      sync.value = 'ready'
    } catch (cause) {
      if (current !== revision || context !== getAuthContextVersion()) return
      if (cause instanceof ApiError && cause.status === 404) {
        temporary.value = true
        sync.value = 'ready'
        return
      }
      sync.value = 'error'
      error.value = '未能读取账号的立绘款式。'
    }
  }

  async function selectVariant(value: CultivationPortraitVariant) {
    if (!mounted.value || sync.value !== 'ready' || (value !== 'male' && value !== 'female')) return
    if (preview.value) {
      previewChoice.value = value
      try { window.localStorage.setItem(previewKey, value); temporary.value = false }
      catch { temporary.value = true }
      return
    }
    if (!owner.value) return
    if (temporary.value) {
      unsupportedServerChoices.set(sessionKey(), value)
      return
    }
    if (variant.value === value) return
    const id = owner.value, current = ++revision, context = getAuthContextVersion()
    sync.value = 'saving'
    error.value = ''
    let failed = false
    try { await saveCultivationPortraitVariant(value, profileOperationKey()) }
    catch { failed = true }
    // A different view might have opened while the write was in flight.
    window.dispatchEvent(new window.CustomEvent(changeEvent, { detail: id }))
    if (current !== revision || context !== getAuthContextVersion()) return
    sync.value = 'ready'
    await refresh()
    if (failed && owner.value === id && context === getAuthContextVersion() && !error.value && variant.value !== value) {
      error.value = '这次切换未生效，可重新选择。'
    }
  }

  function changed(event: Event) {
    if (owner.value && (event as CustomEvent).detail === owner.value) void refresh()
  }
  function visible() { if (!document.hidden && owner.value) void refresh() }
  function storageChanged(event: StorageEvent) {
    if (preview.value && (event.key === previewKey || event.key === null)) restorePreview()
  }

  watch([mounted, owner], () => {
    revision++
    flight?.abort()
    variant.value = 'male'
    error.value = ''
    temporary.value = false
    sync.value = owner.value ? 'loading' : 'ready'
    if (owner.value) void refresh()
    else if (preview.value) restorePreview()
  }, { flush: 'sync' })
  onMounted(() => {
    mounted.value = true
    window.addEventListener(changeEvent, changed)
    window.addEventListener('storage', storageChanged)
    window.addEventListener('focus', visible)
  })
  onUnmounted(() => {
    revision++
    flight?.abort()
    window.removeEventListener(changeEvent, changed)
    window.removeEventListener('storage', storageChanged)
    window.removeEventListener('focus', visible)
  })
  return { variant: computed(() => preview.value ? previewChoice.value
    : temporary.value && owner.value ? unsupportedServerChoices.get(sessionKey()) ?? 'male' : variant.value),
    selectVariant, sync: readonly(sync), error: readonly(error), temporary: readonly(temporary), refresh }
}

const portraitPreferenceKey: InjectionKey<ReturnType<typeof useCultivationPortraitVariant>> = Symbol('cultivation-portrait-preference')

export function provideCultivationPortraitVariant(accountId: () => string | undefined) {
  const preference = useCultivationPortraitVariant(accountId)
  provide(portraitPreferenceKey, preference)
  return preference
}

export function useWardrobePortraitVariant(accountId: () => string | undefined) {
  return inject(portraitPreferenceKey, null) ?? useCultivationPortraitVariant(accountId)
}
