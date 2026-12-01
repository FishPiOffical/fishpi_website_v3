<script lang="ts">
const visibleAuthors = new Map<Element, (visible: boolean) => void>()
let observer: IntersectionObserver | undefined

function observeAuthor(element: HTMLElement, update: (visible: boolean) => void) {
  if (typeof IntersectionObserver === 'undefined') {
    update(true)
    return
  }
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) visibleAuthors.get(entry.target)?.(entry.isIntersecting)
  }, { rootMargin: '100px' })
  visibleAuthors.set(element, update)
  observer.observe(element)
  return () => {
    observer?.unobserve(element)
    visibleAuthors.delete(element)
    if (!visibleAuthors.size) {
      observer?.disconnect()
      observer = undefined
    }
  }
}
</script>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onScopeDispose, ref, useId, watch } from 'vue'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import { chatPetStatusLabels, type ChatPetStatus } from '@/api/v3-chat-messages'
import { formatPartnerValue } from '@/api/v3-partners'
import PetIcon from '@/components/pets/PetIcon.vue'
import { petPortrait } from '@/components/pets/animations'
import { useChatGameStatus } from '@/stores/chatGameStatus'
import { chatGameUserId, resolveChatGameDisplay, type ChatGameStatus } from '@/api/v3-chat-game-status'

const ChatCultivationScene = defineAsyncComponent(() => import('./ChatCultivationScene.vue'))

const props = defineProps<{
  authorLine?: HTMLElement | null
  userId: string
  name: string
  own: boolean
  pet?: ChatPetStatus
  petTo?: RouteLocationRaw
  preview?: ChatGameStatus | null
}>()
const visible = ref(false)
watch([() => props.authorLine, () => props.userId], ([element, id], _, cleanup) => {
  visible.value = false
  if (element && chatGameUserId.test(id)) {
    const stop = observeAuthor(element, value => { visible.value = value })
    if (stop) cleanup(stop)
  }
}, { immediate: true, flush: 'post' })
const { status } = useChatGameStatus(() => visible.value && props.preview === undefined ? props.userId : undefined)
const badge = computed(() => props.preview === undefined
  ? resolveChatGameDisplay(status.value, props.pet)
  : resolveChatGameDisplay(props.preview, props.preview?.petStatus))
const cultivation = computed(() => badge.value?.kind === 'cultivation' ? badge.value.card : undefined)
const pet = computed(() => badge.value?.kind === 'pet' ? badge.value.pet : undefined)
const petLink = computed(() => {
  if (props.own) return { name: 'pets' }
  const petId = badge.value?.kind === 'pet' && badge.value.petId
  return petId ? { name: 'ranked-pet-profile', params: { petId } } : props.petTo
})
const titles = { cultivation: '修仙名片', pet: '宠物家园', parking: '车位', partner: '搭子名片' }
const title = computed(() => badge.value ? props.name + '的' + titles[badge.value.kind] : '')
const route = useRoute()
const panelId = useId()
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const position = ref<{ left: string; top: string; maxHeight: string } | null>(null)
let scrollSpace: HTMLElement | undefined
function close(restoreFocus = false) {
  position.value = null
  scrollSpace?.remove()
  scrollSpace = undefined
  if (restoreFocus) trigger.value?.focus({ preventScroll: true })
}
onScopeDispose(() => scrollSpace?.remove())

function roomBelow(button: HTMLElement, desired: number) {
  if (window.innerHeight - button.getBoundingClientRect().bottom >= desired) return
  button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
  const missing = desired - (window.innerHeight - button.getBoundingClientRect().bottom)
  if (missing <= 0) return
  // 最后一条消息可能已到滚动底端；只在展开时留出卡片占用的高度。
  let host = button.parentElement
  while (host && !['auto', 'scroll'].includes(getComputedStyle(host).overflowY)) host = host.parentElement
  scrollSpace = document.createElement('div')
  scrollSpace.setAttribute('aria-hidden', 'true')
  scrollSpace.style.cssText = 'flex:none;pointer-events:none;height:' + Math.ceil(missing) + 'px'
  const content = host ?? document.body
  const scrollable = host ?? window
  content.append(scrollSpace)
  scrollable.scrollBy({ top: missing, behavior: 'instant' })
}
async function toggle() {
  if (position.value) return close()
  if (!trigger.value || !badge.value) return
  const gutter = 8
  roomBelow(trigger.value, Math.min(cultivation.value ? 245 : 115, Math.floor(window.innerHeight * 0.55)))
  const rect = trigger.value.getBoundingClientRect()
  const width = Math.min(cultivation.value ? 348 : 276, window.innerWidth - 2 * gutter)
  const below = window.innerHeight - rect.bottom
  position.value = {
    left: Math.max(gutter, Math.min(rect.left, window.innerWidth - width - gutter)) + 'px',
    top: rect.bottom + 4 + 'px',
    maxHeight: Math.max(0, below - gutter - 4) + 'px',
  }
  await nextTick()
  closeButton.value?.focus({ preventScroll: true })
}

watch(position, (open, _, cleanup) => {
  if (!open) return
  const anchorBottom = parseFloat(open.top) - 4
  function dismissOutside(event: Event) {
    const target = event.target
    if (target instanceof Node && !panel.value?.contains(target) && !trigger.value?.contains(target)) close()
  }
  function dismissOnScroll(event: Event) {
    if (event.target instanceof Node && panel.value?.contains(event.target)) return
    if (trigger.value && Math.abs(trigger.value.getBoundingClientRect().bottom - anchorBottom) > 1) close()
  }
  function dismissOnResize() { close() }
  document.addEventListener('pointerdown', dismissOutside, true)
  document.addEventListener('focusin', dismissOutside)
  window.addEventListener('scroll', dismissOnScroll, true)
  window.addEventListener('resize', dismissOnResize)
  cleanup(() => {
    document.removeEventListener('pointerdown', dismissOutside, true)
    document.removeEventListener('focusin', dismissOutside)
    window.removeEventListener('scroll', dismissOnScroll, true)
    window.removeEventListener('resize', dismissOnResize)
  })
})
watch([() => badge.value?.kind, () => props.userId, () => route.fullPath], () => close())
</script>

<template>
  <button v-if="badge" ref="trigger" type="button" class="park-trigger" :class="{ 'realm-seal': cultivation }" :data-game="badge.kind" :data-species="pet?.speciesId" aria-haspopup="dialog"
    :data-variant="cultivation?.ascended ? 'ascended' : cultivation?.realm"
    :aria-label="'查看' + title + '，' + badge.label" :aria-expanded="!!position" :aria-controls="position ? panelId : undefined"
    @click="toggle" @keydown.esc.stop="close(true)">
    <img v-if="cultivation" src="https://file.fishpi.cn/yui/files/2026/11/30/275073.webp" alt="" width="16" height="16">
    <img v-else-if="pet?.speciesId" :src="petPortrait(pet.speciesId)" alt="" width="16" height="16">
    <span v-else-if="badge.kind === 'parking'" aria-hidden="true">P</span>
    <PetIcon v-else :name="badge.kind === 'pet' ? 'pet' : 'work'" />
    <span class="badge-label">{{ pet ? pet.name : badge.label }}</span>
    <span v-if="pet?.level" class="pet-level" :data-tier="Math.floor(pet.level / 10)">· Lv.{{ pet.level }}</span>
    <PetIcon class="caret" name="chevron" />
  </button>
  <Teleport v-if="position && badge" to="body">
    <section :id="panelId" ref="panel" class="park-popover" :class="{ 'cultivation-card': cultivation }" :style="position" role="dialog" :aria-label="title"
      @keydown.esc.stop.prevent="close(true)">
      <header><strong>{{ title }}</strong><button ref="closeButton" type="button" :aria-label="'收起' + titles[badge.kind]" @click="close(true)"><PetIcon name="close" /></button></header>
      <ChatCultivationScene v-if="cultivation" :card="cultivation" />
      <div v-else class="park-links">
        <RouterLink v-if="pet && petLink" :to="petLink" @click="close()">
          <span class="tile pet"><PetIcon name="pet" /></span><span>宠物家园</span>
          <span class="value">{{ pet.name }} · {{ chatPetStatusLabels[pet.state] }}<template v-if="pet.level"> · Lv.{{ pet.level }}</template></span>
        </RouterLink>
        <RouterLink v-if="badge.kind === 'parking'" :to="own ? '/parking' : { path: '/parking', query: { host: userId } }" @click="close()">
          <span class="tile parking" aria-hidden="true">P</span><span>抢车位</span>
          <span class="value">{{ badge.free ? '车位空闲' : '车位已占用' }}</span>
        </RouterLink>
        <RouterLink v-if="badge.kind === 'partner'" :to="own ? '/partners' : { path: '/partners', query: { peer: userId } }" @click="close()">
          <span class="tile partner"><PetIcon name="work" /></span><span>抢搭子</span>
          <span class="value">{{ badge.partner.full ? '已满价' : '名片已开放' }}<small v-if="badge.partner.displayValue">身价 {{ formatPartnerValue(badge.partner.displayValue) }}</small></span>
        </RouterLink>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.park-trigger {
  display:inline-flex; flex:none; align-items:center; gap:3px; padding:1px 5px;
  border:1px solid var(--fp-border); border-radius:5px; background:var(--fp-card); color:var(--fp-muted);
  font:inherit; font-size:11px; line-height:17px; white-space:nowrap; cursor:pointer;
}
.park-trigger[aria-expanded=true],.park-trigger:hover { background:var(--fp-primary-soft); color:var(--fp-primary-ink); }
.park-trigger svg { width:13px; height:13px; }
.park-trigger[data-game=pet] { --pet-ink:var(--fp-primary-ink); max-width:15em; color:var(--pet-ink); background:color-mix(in srgb,var(--pet-ink) 12%,var(--fp-card)); }
.park-trigger[data-species=momota] { --pet-ink:#855337; }
.park-trigger[data-species=hexiaotun] { --pet-ink:#517433; }
.park-trigger[data-species=yubingmiao] { --pet-ink:#9c5925; }
.park-trigger[data-species=paixiaoyu] { --pet-ink:#33718d; }
.park-trigger[data-game=parking] { color:#355f88; background:#e4eff9; }
.park-trigger[data-game=partner] { color:#77532e; background:#f7ebdb; }
.badge-label { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.pet-level { flex:none; font-weight:650; }
.pet-level[data-tier="1"] { color:#3468a5; }
.pet-level[data-tier="2"] { color:#754c98; }
.pet-level:is([data-tier="3"],[data-tier="4"]) { color:#82581d; }
.park-trigger .caret { width:9px; transform:rotate(90deg); }
.park-trigger.realm-seal {
  --realm-ink:#455449; --realm-wash:#edf1ec;
  color:var(--realm-ink); background:var(--realm-wash); font-weight:650;
  border-color:color-mix(in srgb,var(--realm-ink) 65%,var(--realm-wash));
}
.realm-seal[data-variant="1"] { --realm-ink:#196043; --realm-wash:#e3f4e9; }
.realm-seal[data-variant="2"] { --realm-ink:#7e4c12; --realm-wash:#fbeccd; }
.realm-seal[data-variant="3"] { --realm-ink:#195e71; --realm-wash:#dcf3f5; }
.realm-seal[data-variant="4"] { --realm-ink:#384e89; --realm-wash:#e5ecfb; }
.realm-seal[data-variant="5"] { --realm-ink:#62428c; --realm-wash:#f0e8fc; }
.realm-seal[data-variant="6"] { --realm-ink:#823958; --realm-wash:#f9e6ef; }
.realm-seal[data-variant="7"] { --realm-ink:#913d30; --realm-wash:#fde7dc; }
.realm-seal[data-variant="8"] { --realm-ink:#efdeff; --realm-wash:#483259; }
.realm-seal[data-variant="ascended"] { --realm-ink:#ffe8a8; --realm-wash:#604922; }
.realm-seal:is(:hover,[aria-expanded=true]) { border-color:currentColor; }
.realm-seal:focus-visible { outline:2px solid var(--fp-text); outline-offset:2px; }
.realm-seal img { object-fit:contain; }
.realm-seal[aria-expanded=true] .caret { transform:rotate(-90deg); }
.park-popover {
  position:fixed; z-index:1460; width:min(276px,calc(100vw - 16px)); box-sizing:border-box; overflow:auto;
  padding:9px 12px; border:1px solid var(--fp-border); border-radius:12px; background:var(--fp-card);
  color:var(--fp-text); box-shadow:0 6px 24px #18281e24; font-size:13px; line-height:1.5;
}
.park-popover header { display:flex; align-items:center; justify-content:space-between; }
.park-popover.cultivation-card { width:min(348px,calc(100vw - 16px)); }
.cultivation-card header { padding-bottom:7px; gap:8px; }
.cultivation-card header strong { min-width:0; overflow-wrap:anywhere; }
.park-popover header button { border:0; background:transparent; color:var(--fp-muted); padding:4px; display:grid; cursor:pointer; }
.park-popover header svg { width:14px; height:14px; }
.park-popover a { display:grid; grid-template-columns:24px auto minmax(0,1fr); align-items:center; gap:6px; color:inherit; padding:8px 0; text-decoration:none; }
.park-popover a + a { border-top:1px solid var(--fp-border); }
.park-popover a:hover .value { color:var(--fp-primary-ink); }
.tile { width:24px; height:24px; display:grid; place-items:center; border-radius:6px; }
.tile svg { width:15px; height:15px; }
.pet { color:var(--fp-primary-ink); background:var(--fp-primary-soft); }
.parking { color:#355f88; background:#e4eff9; font-weight:700; }
.partner { color:#77532e; background:#f7ebdb; }
.value { color:var(--fp-muted); overflow-wrap:anywhere; text-align:end; }
.value small { display:block; font-size:11px; }
</style>
