<script setup lang="ts">
import TownReturn from '@/components/town/TownReturn.vue'
import StationReturn from '@/components/cultivation/StationReturn.vue'
import PetIcon from '@/components/pets/PetIcon.vue'

defineProps<{ inTown?: boolean; game: 'parking' | 'partners'; balance?: number; loading: boolean; disabled: boolean }>()
defineEmits<{ refresh: [] }>()
</script>

<template>
  <header class="garden-head" :class="game === 'parking' ? 'coast' : 'food-street'">
    <div class="head-info">
      <div class="head-actions">
        <template v-if="!inTown">
          <RouterLink to="/games">鱼游</RouterLink>
          <span aria-hidden="true">/</span>
          <TownReturn :page="game === 'parking' ? 'delivery' : 'market'" />
          <span aria-hidden="true">/</span>
        </template>
        <RouterLink to="/garden">游园中心</RouterLink>
        <button type="button" :aria-busy="loading" aria-label="刷新" :disabled="disabled" @click="$emit('refresh')">
          <PetIcon name="refresh" />{{ loading ? '刷新中' : '刷新' }}
        </button>
      </div>
      <div class="head-main">
        <h1>{{ game === 'parking' ? '抢车位' : '抢搭子' }}</h1>
        <RouterLink v-if="balance !== undefined" class="head-balance" to="/garden" aria-label="查看游园币收支">
          <PetIcon name="coin" /><strong>{{ balance.toLocaleString('zh-CN') }}</strong> 游园币
          <PetIcon name="chevron" />
        </RouterLink>
      </div>
      <div class="head-links">
        <template v-if="game === 'parking'">
          <RouterLink to="/top/parking"><PetIcon name="collection" />停车周榜</RouterLink>
          <StationReturn route="cart">山海驿站 · 驿车巡游</StationReturn>
        </template>
        <StationReturn v-else route="foot">山海驿站 · 邀请搭子</StationReturn>
      </div>
    </div>
    <svg class="head-art" viewBox="0 0 490 180" aria-hidden="true" fill="none">
      <circle cx="358" cy="70" r="55" fill="#ffcb6c" />
      <path d="M60 62h126q-1-12-21-10c-8-20-37-21-48-4q-17-7-29 7H69q-9 0-9 7m260-29h143q-1-9-19-8-14-18-31-6-19-29-47 6-29-3-46 8" fill="#fffbed" />
      <path d="M0 142Q75 88 140 104T262 91Q319 61 397 99Q458 66 490 64V180H0Z" fill="var(--hills)" />
      <path d="M28 152Q116 116 160 127T278 119Q378 94 490 115V180H28Z" fill="var(--hill)" />
      <g v-if="game === 'parking'">
        <path d="M0 132H490V180H0Z" fill="#509c94" />
        <path d="M0 134H490M0 173H490" stroke="#a8dbbf" stroke-width="5" />
        <path d="M56 157H460" stroke="#f8f2d8" stroke-width="3" stroke-dasharray="36 42" />
        <path d="M138 138V60" stroke="#30685c" stroke-width="6" />
        <rect x="112" y="48" width="52" height="52" rx="11" fill="#237879" stroke="#fffdf0" stroke-width="4" />
        <path d="M132 87V62h9a8 8 0 0 1 0 16h-9" stroke="#fffdf0" stroke-width="6" stroke-linecap="round" />
        <path d="M451 139V63" stroke="#995f3c" stroke-width="7"/>
        <path d="M450 105Q394 102 444 37Q452 24 463 41Q502 101 450 105" fill="#368865" />
        <path d="M412 140Q389 100 425 116Q443 84 459 117Q490 92 502 127V140" fill="#18695b"/>
        <ellipse cx="286" cy="150" rx="117" ry="7" fill="#184c49" opacity=".42" />
        <path d="M219 96L247 60Q255 51 269 51H307Q321 51 329 64L351 99" fill="#ffd776" stroke="#a85226" stroke-width="3"/>
        <path d="M230 95L253 64Q257 60 263 60H289V95ZM298 60H307Q316 60 320 68L338 95H298Z" fill="#28636c"/>
        <g transform="translate(240 65)">
          <path d="M4 30C4-7 47-7 47 30" fill="#f7954c" stroke="#92491f" stroke-width="2"/>
          <circle cx="16" cy="15" r="2.2" fill="#542f22"/><circle cx="33" cy="15" r="2.2" fill="#542f22"/>
          <path d="M20 19q4 6 8 0" stroke="#542f22" stroke-width="2" stroke-linecap="round"/>
        </g>
        <path d="M181 135V116Q181 100 215 94H353Q383 94 386 119V135H181Z" fill="#ffb542" stroke="#a85226" stroke-width="3"/>
        <path d="M181 130H386" stroke="#e97b37" stroke-width="12"/>
        <rect x="178" y="130" width="214" height="8" rx="4" fill="#ffedbb"/>
        <path d="M195 111H207M300 103H311" stroke="#fffbdc" stroke-width="7" stroke-linecap="round"/>
        <path d="M379 108V117" stroke="#c3442a" stroke-width="8" stroke-linecap="round"/>
        <g v-for="x in [228,345]" :key="x">
          <circle :cx="x" cy="134" r="20" fill="#20464b"/><circle :cx="x" cy="134" r="10" fill="#ffedc5"/>
          <circle :cx="x" cy="134" r="5" fill="#db9f4a"/>
        </g>
      </g>
      <g v-else>
        <path d="M0 146Q112 130 231 138T490 128V180H0Z" fill="#df9a57"/>
        <path d="M116 44Q294 108 490 31" stroke="#985228" stroke-width="3"/>
        <g v-for="(y,i) in [51,64,69,69,64,51,32]" :key="i" :transform="'translate(' + (136+i*58) + ' ' + y + ')'">
          <path d="M0 0V10" stroke="#96502b" stroke-width="3"/>
          <circle cy="14" r="8" fill="#fff2be"/>
        </g>
        <ellipse cx="292" cy="163" rx="146" ry="8" fill="#a45a38" opacity=".45"/>
        <path d="M198 139V54M380 139V54" stroke="#9c572d" stroke-width="8" />
        <path d="M171 52L202 15H377L407 52V64H171Z" fill="#ffedbf"/>
        <path d="M171 52L202 15H227L210 52ZM250 52L260 15H284L289 52ZM329 52L320 15H344L368 52Z" fill="#ed7038"/>
        <path d="M171 52H407" stroke="#ea6834" stroke-width="4"/>
        <path v-for="i in 6" :key="i" :transform="'translate(' + (171 + (i-1)*39.4) + ' 53)'" d="M0 0H39.4V6a19.7 16 0 0 1-39.4 0Z" :fill="i%2 ? '#cb512f' : '#ffd791'" />
        <g v-for="(x,i) in [224,291]" :key="x" :transform="'translate(' + x + ' 76)'">
          <path d="M54 25Q78 9 72 28L77 40H52" :fill="i ? '#62b9ae' : '#ff9946'" stroke="#85482b" stroke-width="2.4"/>
          <path d="M0 43C0-12 60-12 60 43Z" :fill="i ? '#7fcab8' : '#ffad50'" stroke="#804127" stroke-width="2.6"/>
          <circle cx="17" cy="24" r="2.5" fill="#573322"/><circle cx="40" cy="24" r="2.5" fill="#573322"/>
          <path d="M24 28q5 7 10 0" stroke="#573322" stroke-width="2.3" stroke-linecap="round"/>
        </g>
        <rect x="193" y="120" width="192" height="42" rx="4" fill="#ac6136"/>
        <rect x="184" y="115" width="210" height="11" rx="4" fill="#ffce7c"/>
        <path d="M199 137H380M199 150H380" stroke="#ca7842" stroke-width="3"/>
        <rect x="255" y="125" width="69" height="29" rx="5" fill="#f6ad4e" stroke="#894827" stroke-width="2"/>
        <path d="M276 146L305 132" stroke="#894827" stroke-width="3" stroke-linecap="round"/>
        <circle v-for="i in 3" :key="i" :cx="272+i*9" :cy="148-i*4.3" r="5" fill="#fff3c4" stroke="#97502d" stroke-width="1.5"/>
      </g>
    </svg>
  </header>
</template>

<style>
.garden-game {
  --game-accent: #106e62;
  --game-ink: #126454;
  --game-soft: #eaf6f1;
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.garden-game.partners { --game-accent: #a44218; --game-ink: #983f16; --game-soft: #fff4e5; }
[data-theme='classic-dark'] .garden-game { --game-ink: #8dddc3; --game-soft: #223d37; }
[data-theme='classic-dark'] .garden-game.partners { --game-ink: #ffc584; --game-soft: #44342a; }
.garden-game .game-panel {
  min-width: 0;
  padding: clamp(16px, 2vw, 24px);
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  border-radius: 14px;
}
</style>
<style scoped>
.garden-head {
  --hills: #a4d2b5; --hill: #72b69e; --sky: #d9f0e7;
  border-radius: 14px;
  isolation: isolate;
  background: var(--sky);
  color: #193e37;
  position: relative;
  overflow: hidden;
}
.food-street { --hills: #f4cb88; --hill: #edaf6e; --sky: #ffeccc; color: #613419; }
.head-art {
  position: absolute; z-index: -1; right: 0; bottom: 0; height: 100%; max-width: 56%;
  mask-image: linear-gradient(to right, transparent, black 25%);
}
.head-info { padding: 12px clamp(18px, 2.5vw, 32px) 10px; }
.head-main,.head-links,.head-actions,.garden-head a,.garden-head button {
  display: flex; align-items: center; gap: 6px; color: inherit;
}
.head-main { min-height: 60px; gap: 20px; flex-wrap: wrap; }
.head-main h1 { margin: 0; font-size: clamp(28px, 3vw, 38px); line-height: 1.25; font-weight: 700; }
.head-actions,.head-links { font-size: 14px; }
.head-actions { gap: 10px; }
.head-links { gap: 20px; }
.head-actions span { opacity: .6; }
.garden-head a { min-height: 44px; text-decoration: none; }
.garden-head svg:not(.head-art) { width: 17px; height: 17px; }
.garden-head .head-balance { font-size: 13px; gap: 5px; }
.head-balance strong { font-size: 21px; font-weight: 700; line-height: 1.25; }
.head-balance svg:first-child { color: #99520b; width: 21px; height: 21px; }
.garden-head button {
  background: transparent; border: 1px solid currentColor; border-color: color-mix(in srgb, currentColor 30%, transparent);
  height: 36px; padding: 0 12px; font: inherit; border-radius: 9px; cursor: pointer; margin-left: 6px;
}
.garden-head button:disabled { opacity: .58; cursor: default; }
.garden-head :is(a,button):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 5px; }
.garden-head a:hover { text-decoration: underline; text-underline-offset: 4px; }
.garden-head button:enabled:hover { background: #ffffff70; }
@media (prefers-reduced-motion:no-preference) {
  .head-art { animation: garden-arrive .42s ease-out; }
  .garden-head :is(button,.head-balance) { transition: transform .16s, background .16s; }
  .garden-head :is(button:enabled,.head-balance):hover { transform: translateY(-2px); }
  .garden-head button:enabled:active { transform: translateY(1px); }
  @keyframes garden-arrive { from { transform: translateX(16px); opacity: .4; } }
}
@media (max-width: 780px) {
  .head-info { padding: 8px 16px 4px; }
  .head-actions,.head-links { font-size: 13px; }
  .head-actions { gap: 6px; }
  .garden-head button { height: 44px; margin-left: 4px; }
  .head-art { height: auto; width: 52%; }
  .head-links { gap: 12px; }
}
@media (max-width: 620px) {
  .head-main { align-items: flex-start; flex-direction: column; gap: 0; margin-top: 5px; }
  .head-art { width: min(68%, 300px); bottom: 44px; right: -6%; }
  .head-links { flex-wrap: wrap; }
  .garden-head .head-balance { gap: 3px; max-width: 54%; }
  .head-balance strong { font-size: 18px; }
  .head-balance svg { flex: none; }
  .garden-head .head-actions { justify-content: flex-start; }
  .head-actions button { margin-left: auto; }
}
@media (max-width: 370px) {
  .head-info { padding-inline: 12px; }
  .head-art { width: 53%; right: -4%; }
  .garden-head .head-balance { max-width: 60%; }
  .head-balance strong { font-size: 16px; }
  .head-links { gap: 9px; }
}
</style>
