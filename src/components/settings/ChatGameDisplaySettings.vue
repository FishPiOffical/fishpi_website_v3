<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { resolveChatGameDisplay, type ChatGameDisplay, type ChatGameStatus } from '@/api/v3-chat-game-status'
import ChatGameStatusBadge from '@/components/chat/ChatGameStatus.vue'
import PetIcon from '@/components/pets/PetIcon.vue'
import { petPortrait } from '@/components/pets/animations'
import { useAuthStore } from '@/stores/auth'
import { useChatGameDisplaySetting } from '@/stores/chatGameDisplaySetting'
import { useChatGameStatus } from '@/stores/chatGameStatus'
import { useSettingsDrawerStore } from '@/stores/settingsDrawer'
import { avatarUrl } from '@/utils/avatar'
import { parkingCarArt } from '@/utils/parkingPaint'
import { cultivationImage } from '@/utils/cultivationImages'

const names = { pet: '宠物', cultivation: '修仙', parking: '抢车位', partner: '搭子' } as const
const auth = useAuthStore(), setting = useChatGameDisplaySetting()
const route = useRoute(), drawer = useSettingsDrawerStore()
const userId = computed(() => auth.account?.oId)
const name = computed(() => auth.account?.userNickname || auth.account?.userName || '')
const { status, loading: statusLoading, error: statusError, retry } = useChatGameStatus(userId)
const draft = ref<ChatGameDisplay>()
const automatic = computed(() => status.value !== undefined && setting.current
  ? resolveChatGameDisplay({ ...status.value, gameDisplay: undefined }, setting.current.petStatus)?.kind : undefined)
const selected = computed(() => setting.pending?.gameDisplay ?? draft.value ?? setting.current?.gameDisplay ?? automatic.value)
const changed = computed(() => !!selected.value && !!setting.current && selected.value !== setting.current.gameDisplay)
const images = computed(() => ({
  pet: petPortrait(setting.current?.petStatus?.speciesId || 'hexiaotun'),
  cultivation: cultivationImage('gear-bamboo-sword.webp'),
  parking: parkingCarArt('punch'),
  partner: undefined,
}))
function previewFor(kind: ChatGameDisplay): ChatGameStatus | null {
  if (!setting.current || (kind !== 'pet' && status.value === undefined)) return null
  return { ...status.value, gameDisplay: kind, petStatus: setting.current.petStatus }
}
const preview = computed(() => selected.value ? previewFor(selected.value) : null)
function summary(kind: ChatGameDisplay) {
  const source = previewFor(kind)
  if (!source) return statusError.value ? '状态读取失败' : '正在读取…'
  return resolveChatGameDisplay(source)?.label ?? '暂无可展示状态'
}
onMounted(setting.load)
watch(() => setting.confirmation, () => { draft.value = undefined })
watch(() => route.fullPath, () => drawer.hide())
</script>

<template>
  <div class="game-settings">
    <section class="preview" aria-label="发言预览">
      <h3>发言预览</h3>
      <div class="message">
        <img :src="avatarUrl(auth.account)" alt="" width="40" height="40">
        <div class="message-body">
          <div class="author"><b>{{ name }}</b>
            <ChatGameStatusBadge v-if="userId" :preview="preview" :user-id="userId" :name="name" own />
          </div>
          <div class="bubble">晚饭后见，我先去摸会儿鱼。</div>
        </div>
      </div>
    </section>
    <p v-if="setting.loading" role="status">正在读取昵称展示设置…</p>
    <p v-if="setting.error" class="error" role="alert">{{ setting.error }}
      <button v-if="!setting.pending" type="button" :disabled="setting.saving || setting.loading" @click="setting.load()">重新读取</button>
    </p>
    <template v-if="setting.current || setting.pending">
      <fieldset :disabled="setting.saving || !!setting.pending">
        <legend>选择展示的玩法</legend>
        <div class="choices">
          <label v-for="(label, kind) in names" :key="kind" class="choice" :class="{ chosen: selected === kind }">
            <span class="art" :class="kind">
              <img v-if="images[kind]" :src="images[kind]" alt="" width="40" height="40">
              <PetIcon v-else name="work" />
            </span>
            <span class="choice-copy"><b>{{ label }}</b><small>{{ summary(kind) }}</small></span>
            <input type="radio" name="chat-game-display" :value="kind" :checked="selected === kind" @change="draft = kind">
          </label>
        </div>
      </fieldset>
      <p v-if="statusError" class="error" role="alert">{{ statusError }} <button type="button" @click="retry">刷新游戏状态</button></p>
      <footer>
        <span role="status">
          <template v-if="setting.saving">正在保存选择…</template>
          <template v-else-if="setting.pending">上次保存结果待确认</template>
          <template v-else-if="selected && draft && changed">预览中 · 尚未保存</template>
          <template v-else-if="setting.current?.gameDisplay">已选择{{ names[setting.current.gameDisplay] }}</template>
          <template v-else-if="!statusLoading">当前按修仙优先展示</template>
        </span>
        <button type="button" class="save" :disabled="setting.saving || setting.loading || (!changed && !setting.pending)"
          @click="selected && setting.save(selected)">
          {{ setting.saving ? '保存中…' : setting.pending ? '重试上次保存' : '保存选择' }}
        </button>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.game-settings { display:grid; gap:16px; color:var(--fp-text); font-size:14px; }
.game-settings h3,.game-settings p { margin:0; }
.preview { padding:11px 14px 16px; background:var(--fp-bg); border:1px solid var(--fp-border); border-radius:10px; }
.preview h3 { padding-bottom:8px; margin-bottom:12px; border-bottom:1px solid var(--fp-border); color:var(--fp-muted); font-size:12px; }
.message,.author,.choice,footer { display:flex; align-items:center; }
.message { align-items:flex-start; gap:10px; }
.message > img { flex:none; object-fit:cover; border-radius:10px; }
.author { flex-wrap:wrap; gap:6px; }
.message-body,.choice-copy { min-width:0; overflow-wrap:anywhere; }
.bubble { display:inline-block; margin-top:6px; padding:7px 10px; background:var(--fp-card); border:1px solid var(--fp-border); border-radius:2px 10px 10px; }
fieldset { margin:0; padding:0; border:0; min-width:0; }
legend { margin-bottom:8px; padding:0; font-size:13px; font-weight:600; }
.choices { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,max(158px,calc(50% - 4px))),1fr)); gap:8px; }
.choice { gap:8px; padding:8px; border-radius:8px; border:1px solid var(--fp-border); cursor:pointer; }
.choice.chosen { border-color:var(--fp-primary); background:var(--fp-primary-soft); }
.choice:focus-within { outline:2px solid var(--fp-primary); }
.choice input { flex:none; margin:0 0 0 auto; accent-color:var(--fp-primary); }
.art { width:40px; height:40px; display:grid; place-items:center; flex:none; border-radius:8px; overflow:hidden; }
.art img { width:100%; height:100%; object-fit:contain; }
.art.pet { background:#e6efdf; } .art.cultivation { background:#f4eddc; }
.art.parking { background:#faeada; } .art.partner { background:#f2e6f0; color:#804c71; }
.choice-copy { display:grid; } .choice-copy small,footer span { font-size:12px; color:var(--fp-muted); }
footer { gap:8px; justify-content:space-between; padding-top:9px; border-top:1px solid var(--fp-border); }
.game-settings button { color:var(--fp-primary-ink); cursor:pointer; font:inherit; }
.game-settings .save { border:0; background:var(--fp-primary); color:#fff; border-radius:7px; padding:8px 14px; }
.save:disabled { opacity:.55; cursor:default; }
.error { color:var(--fp-danger); }
</style>
