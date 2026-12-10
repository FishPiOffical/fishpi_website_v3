<script setup lang="ts">
import { computed } from 'vue'
import SakuraDecoration from '@/components/packs/SakuraDecoration.vue'
import { isLoopingSakura, redPacketSkin } from '@/utils/chatAppearance'
import './redPacketSkins.css'

const props = withDefaults(defineProps<{
  skinId?: string
  message?: string
  typeLabel?: string
  footerLabel?: string
  status?: string
  exhausted?: boolean
  animated?: boolean
}>(), {
  message: '摸鱼者，事竟成！',
  typeLabel: '拼手气红包',
  footerLabel: '摸鱼派红包',
  status: '领红包',
})
const skin = computed(() => redPacketSkin(props.skinId))
</script>

<template>
  <div class="red-packet-cover" :data-packet-skin="skin" :class="{ 'is-exhausted': exhausted }">
    <div class="packet-cover-copy">
      <small>{{ typeLabel }}</small><strong>{{ message }}</strong>
    </div>
    <div class="packet-cover-footer"><span>{{ footerLabel }}</span><b>{{ status }}</b></div>
    <SakuraDecoration v-if="animated && skin && isLoopingSakura(skin)" :style-id="skin" kind="packet" enabled />
  </div>
</template>

<style scoped>
.red-packet-cover {
  position: relative;
  isolation: isolate;
  width: min(100%, 238px);
  aspect-ratio: 238 / 147;
  color: var(--packet-ink, var(--fp-text));
  text-align: left;
  user-select: none;
  container-type: inline-size;
}
.red-packet-cover::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  background: var(--packet-cover-art) center / 100% 100% no-repeat;
}
.red-packet-cover.is-exhausted::before { filter: saturate(.32); }
.packet-cover-copy {
  position: absolute;
  inset: 20% 34% 29% 10%;
  overflow: hidden;
  color: inherit;
  font-family: 'Songti SC',STSong,'Noto Serif CJK SC',serif;
}
.packet-cover-copy small {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font: 500 clamp(11px, 4.7cqw, 12px)/1.3 system-ui,sans-serif;
}
.packet-cover-copy strong {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  margin-top: 4px;
  color: inherit;
  font-size: clamp(13px, 6.65cqw, 16px);
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.packet-cover-footer {
  position: absolute;
  inset: 74% var(--packet-foot-end, 12%) auto var(--packet-foot-start, 10%);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
  font: 500 clamp(10px, 4.65cqw, 11px)/1.3 system-ui,sans-serif;
  white-space: nowrap;
}
.packet-cover-footer span { overflow: hidden; text-overflow: ellipsis; }
.packet-cover-footer b { flex-shrink: 0; font-weight: 600; }
.red-packet-cover:not([data-packet-skin]) {
  box-sizing: border-box;
  border: 1px solid var(--fp-border);
  border-radius: 12px;
  background: color-mix(in srgb, #e59230 8%, var(--fp-card));
}
.red-packet-cover:not([data-packet-skin])::before {
  inset: 18% auto auto 10%; width: 14%; height: 38%; border-radius: 4px;
  background: radial-gradient(circle at 50% 42%, #ffe199 0 16%, transparent 17%),
    linear-gradient(155deg, #e64e43 0 45%, #bf3e37 46% 50%, #e95a45 51%);
}
.red-packet-cover:not([data-packet-skin]) .packet-cover-copy { inset-inline: 29% 8%; }

@container (width < 170px) {
  .packet-cover-copy { inset-block-start: 15%; }
  .packet-cover-copy small { font-size: 10px; }
  .packet-cover-copy strong { margin-top: 2px; font-size: 12px; line-height: 1.15; }
}

@container (width < 124px) {
  .packet-cover-copy strong { -webkit-line-clamp: 1; }
}
</style>
