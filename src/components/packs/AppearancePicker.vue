<script setup lang="ts">
import ManagedBubbleShape from '@/components/packs/ManagedBubbleShape.vue'
import SakuraDecoration from '@/components/packs/SakuraDecoration.vue'
import { useAppearanceShopStore } from '@/stores/appearanceShop'
import ChatAppearanceRecovery from '@/components/chat/ChatAppearanceRecovery.vue'
import RedPacketCover from '@/components/chat/RedPacketCover.vue'
import SidebarIcon from '@/chat/sidebar/SidebarIcon.vue'
import { computed, onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useV3ChatAppearanceStore } from '@/stores/v3ChatAppearance'
import { storeToRefs } from 'pinia'
import { DEFAULT_BUBBLE, DEFAULT_FRAME, packsOf, type PackKind } from '@/packs'
import { useAppearanceStore } from '@/stores/appearance'
import { useChatBubbleCatalog } from '@/stores/chatBubbleCatalog'
import { bubbleAttributes } from '@/utils/bubbleStyle'
import { isLoopingSakura } from '@/utils/chatAppearance'

defineProps<{ compact?: boolean }>()

const shop = useAppearanceShopStore()
const appearance = useAppearanceStore()
const chatAppearance = useV3ChatAppearanceStore()
const auth = useAuthStore()
const bubbleCatalog = useChatBubbleCatalog()
onMounted(() => { chatAppearance.ensure(); void bubbleCatalog.load() })
const blocked = computed(() => !auth.accessToken || !chatAppearance.current || chatAppearance.loading || chatAppearance.busy || !!chatAppearance.pending)
function choose(kind:PackKind,id:string){ if(kind==='theme')appearance.apply(kind,id);else if(!blocked.value)void chatAppearance.choose(kind,id) }
const { state, notice } = storeToRefs(appearance)

const groupDefinitions: { kind: PackKind; title: string; defaultId?: string }[] = [
  { kind: 'theme', title: '主题' },
  { kind: 'bubble', title: '对话框', defaultId: DEFAULT_BUBBLE },
  { kind: 'frame', title: '头像框', defaultId: DEFAULT_FRAME },
]
const groups = computed(() => groupDefinitions.map(group => ({
  ...group,
  packs: [...packsOf(group.kind).filter(pack => !pack.points).sort((a, b) =>
    Number(b.id === group.defaultId) - Number(a.id === group.defaultId) || Number(a.vip) - Number(b.vip),
  ), ...(group.kind === 'bubble' ? bubbleCatalog.items.map(item => ({
    id: item.id, name: item.name, vip: item.access === 'vip', preview: item.style.light.ownBackground,
  })) : [])],
})))

function selected(kind: PackKind) {
  if (kind === 'theme') return state.value.theme
  if (kind === 'bubble') return chatAppearance.current?.bubbleId
  return chatAppearance.current?.frameId
}
</script>

<template>
  <div class="picker" :class="{ compact }">
    <ChatAppearanceRecovery />
    <button type="button" class="shop-entry" @click="shop.show()">外观商城 <span>座驾 · 气泡 · 头像框 · 红包封面 ↗</span></button>
    <section v-for="group in groups" :key="group.kind">
      <h4>{{ group.title }}</h4>
      <div class="grid">
        <button
          v-for="pack in group.packs"
          :key="pack.id"
          type="button"
          class="appearance-option"
          :class="{ on: selected(group.kind) === pack.id }"
          :aria-pressed="selected(group.kind) === pack.id"
          :title="pack.name"
          :aria-disabled="group.kind !== 'theme' && blocked"
          @click="choose(group.kind, pack.id)"
        >
          <i :style="{ background: pack.preview }" />
          <span>{{ pack.name }}</span>
          <em v-if="pack.vip">VIP</em>
          <em v-else-if="group.defaultId && pack.id !== group.defaultId" class="limited-free">
            <SidebarIcon name="income" />限免
          </em>
        </button>
      </div>
    </section>
    <section v-if="chatAppearance.current" class="packet-setting">
      <h4>红包封面</h4>
      <div class="packet-selection">
        <RedPacketCover class="worn-cover" :skin-id="chatAppearance.current.redPacketSkinId" />
        <div class="packet-buttons">
          <button type="button" @click="shop.show('redPacket')">挑选封面</button>
          <button v-if="chatAppearance.current.redPacketSkinId && chatAppearance.current.redPacketSkinId !== 'classic'" type="button" :disabled="blocked" @click="chatAppearance.choose('redPacket','classic')">恢复默认封面</button>
        </div>
      </div>
    </section>
    <p class="hint">外观用于之后发送的消息和红包，历史消息保留发送时的样子。</p>
    <p v-if="!auth.accessToken" class="hint">登录后设置个人聊天外观。</p>
    <p v-else-if="chatAppearance.loading" class="hint" role="status">正在读取个人外观…</p>
    <p v-if="chatAppearance.error" class="notice" role="alert">{{ chatAppearance.error }} <button type="button" :disabled="chatAppearance.loading" @click="chatAppearance.load">重新读取外观</button></p>
    <p v-if="bubbleCatalog.error" class="notice" role="alert">{{ bubbleCatalog.error }} <button type="button" @click="bubbleCatalog.load(true)">重新读取气泡目录</button></p>
    <p v-if="chatAppearance.writeError" class="notice" role="alert">{{ chatAppearance.writeError }}</p>
    <button v-if="chatAppearance.pending" type="button" :disabled="chatAppearance.busy" @click="chatAppearance.retry">{{ chatAppearance.busy ? '保存中…' : '恢复原外观保存' }}</button>
    <div v-if="chatAppearance.current" class="appearance-preview"><div class="fp-msg is-room" data-appearance-snapshot="v1" :data-bubble="chatAppearance.current.bubbleId" :data-frame="chatAppearance.current.frameId"><span class="fp-avatar-frame"><img class="fp-avatar" src="/logo.png" alt="" /><SakuraDecoration v-if="isLoopingSakura(chatAppearance.current.frameId)" :style-id="chatAppearance.current.frameId" kind="frame" /></span><div class="fp-bubble" v-bind="bubbleAttributes(chatAppearance.current.bubbleStyle)">新消息预览<SakuraDecoration v-if="isLoopingSakura(chatAppearance.current.bubbleId)" :style-id="chatAppearance.current.bubbleId" kind="bubble" /><ManagedBubbleShape v-if="chatAppearance.current.bubbleStyle?.shape" :shape="chatAppearance.current.bubbleStyle.shape" /><img v-if="chatAppearance.current.bubbleStyle?.image" class="managed-bubble-mark" :src="chatAppearance.current.bubbleStyle.image" alt=""></div></div></div>
    <p v-if="notice" class="notice">{{ notice }}</p>
  </div>
</template>

<style scoped>
.shop-entry { display:flex; justify-content:space-between; gap:8px; align-items:center; padding:10px 12px; border:1px solid var(--fp-border); border-radius:10px; background:var(--fp-card); color:var(--fp-text); cursor:pointer; }
.shop-entry span { color:var(--fp-muted); font-size:11px; }
.packet-selection { display:flex; align-items:center; flex-wrap:wrap; gap:10px; }
.worn-cover { width: min(100%, 164px); }
.packet-buttons { display:grid; gap:6px; }
.packet-buttons button { font:inherit; font-size:12px; }
.picker {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.picker:not(.compact) {
  container-type: inline-size;
}
h4 {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--fp-muted);
  font-weight: 600;
}
.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  max-width: 376px;
  gap: 8px;
}
.compact .grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  max-width: none;
}
@container (width < 360px) {
  .picker:not(.compact) .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
button {
  position: relative;
  border: 1px solid var(--fp-border);
  background: var(--fp-bg);
  color: var(--fp-text);
  border-radius: 8px;
  padding: 6px;
  cursor: pointer;
  text-align: left;
}
button.on {
  border-color: var(--fp-primary);
  box-shadow: 0 0 0 1px var(--fp-primary);
}
.picker:not(.compact) .appearance-option {
  box-sizing: border-box;
  display: grid;
  grid-template-rows: 36px 18px;
  gap: 5px;
  min-width: 0;
  margin: 0;
  padding: 8px;
  background: var(--fp-card);
  font: inherit;
  text-align: center;
}
.picker:not(.compact) .appearance-option:hover {
  background: var(--fp-hover);
}
.picker:not(.compact) .appearance-option.on {
  background: var(--fp-primary-soft);
  color: var(--fp-primary);
}
.picker:not(.compact) .appearance-option i {
  margin: 0;
}
.picker:not(.compact) .appearance-option span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 18px;
}
i {
  display: block;
  height: 36px;
  border-radius: 6px;
  margin-bottom: 4px;
}
span {
  font-size: 12px;
}
em {
  position: absolute;
  top: 8px;
  right: 8px;
  font-style: normal;
  font-size: 10px;
  background: #c9a227;
  color: #1e1f22;
  border-radius: 4px;
  padding: 0 4px;
}
.limited-free {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: var(--fp-primary-soft);
  color: var(--fp-primary-ink);
  white-space: nowrap;
}
.limited-free svg { flex: none; width: 11px; height: 11px; }
.hint { margin:0; color:var(--fp-muted); font-size:11px; line-height:1.6; }
button[aria-disabled='true'] { opacity:.5; cursor:default; }
.appearance-preview { padding:10px 5px; }.appearance-preview .fp-msg { display:flex; gap:10px; align-items:center; }.appearance-preview .fp-avatar { display:block; width:28px; height:28px; border-radius:var(--fp-avatar-radius); }.appearance-preview .fp-avatar-frame { flex:none; }.appearance-preview .fp-bubble { position:relative; font-size:11px; padding:8px 12px; background:var(--fp-hover); border-radius:8px; }
.notice {
  margin: 0;
  font-size: 12px;
  color: #e6c07b;
}
</style>
