<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { ReadyYearbook } from '@/api/v3-yearbook'
import { keywords, scheduleTime, story } from './story'
import YearbookScene from './YearbookScene.vue'
import YearbookShare from './YearbookShare.vue'
import YearbookChat from './YearbookChat.vue'

const props = defineProps<{ book: ReadyYearbook; name: string }>()
const pages = computed(() => story(props.book))
const words = computed(() => keywords(props.book.report, props.book.asOf))
const index = ref(0),
  choice = ref(0),
  sharing = ref(false)
const page = computed(() => pages.value[index.value]!)
const keyword = computed(() => words.value[choice.value]!)
const final = computed(() => page.value.scene === 'portrait')
const chat = computed(() => {
  const r = props.book.report
  return page.value.scene === 'talk' && !!(r.chatPhrases || r.chatEmoji || r.chatLateAt)
})
const bookEl = ref<HTMLElement>()
const nav = ref<HTMLElement>()
const direction = ref(1)
const ordinal = (i: number) => String(i).padStart(2, '0')

function go(i: number) {
  if (sharing.value || i < 0 || i >= pages.value.length || i === index.value) return
  direction.value = i > index.value ? 1 : -1
  index.value = i
  void nextTick(() => {
    // 仅滚动窄屏目录，避免把整页卷到下方。
    if (document.activeElement === document.body) bookEl.value?.focus({ preventScroll: true })
    const rail = nav.value
    const active = rail?.querySelector<HTMLElement>('[aria-current]')
    if (!rail || !active || rail.scrollWidth <= rail.clientWidth) return
    const visible = Math.round(rail.clientWidth / active.offsetWidth)
    rail.scrollTo({ left: active.offsetLeft - Math.floor((visible - 1) / 2) * active.offsetWidth })
  })
}

function onKey(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || sharing.value) return
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault()
    go(index.value + (event.key === 'ArrowRight' ? 1 : -1))
  }
}

let drag: { x: number; y: number; id: number } | undefined
function start(event: PointerEvent) {
  if (
    !event.isPrimary ||
    event.pointerType === 'mouse' ||
    (event.target as Element).closest('button,summary,a')
  )
    return
  drag = { x: event.clientX, y: event.clientY, id: event.pointerId }
  const stage = event.currentTarget as HTMLElement
  stage.setPointerCapture(event.pointerId)
}
function finish(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return
  const dx = event.clientX - drag.x,
    dy = event.clientY - drag.y
  drag = undefined
  if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index.value + (dx < 0 ? 1 : -1))
}
function retire(el: Element) {
  el.setAttribute('inert', '')
  if (el.contains(document.activeElement)) bookEl.value?.focus({ preventScroll: true })
}
onMounted(() => bookEl.value?.focus({ preventScroll: true }))
</script>

<template>
  <article ref="bookEl" class="book" tabindex="-1" aria-label="我的年度回顾" @keydown="onKey">
    <div class="spread">
      <div
        class="stage"
        :style="{ '--direction': direction }"
        @pointerdown="start"
        @pointerup="finish"
        @pointercancel="drag = undefined"
      >
        <Transition name="turn" @before-leave="retire">
          <section :key="page.scene" class="scene" :class="page.scene" :aria-label="page.label">
            <YearbookScene :scene="page.scene" :detail="page.detail" />
            <div class="copy" :class="{ highlights: chat }">
              <div class="mast">摸鱼派 <span>/</span> 2026 年度回顾</div>
              <div class="byline">{{ name }} · {{ final ? '年度关键词' : page.label }}</div>
              <YearbookChat v-if="chat" :report="book.report" :page="page" />
              <template v-else>
                <h1 :key="final ? keyword.term : page.scene">{{ final ? keyword.term : page.title }}</h1>
                <p :key="final ? keyword.reason : page.line">{{ final ? keyword.reason : page.line }}</p>
              </template>
              <div v-if="final" class="tags" aria-label="我的年度关键词">
                <button
                  v-for="(hit, i) in words"
                  :key="hit.term"
                  type="button"
                  :aria-pressed="choice === i"
                  @click="choice = i"
                >
                  # {{ hit.term }}
                </button>
              </div>
              <div v-if="!chat && page.facts.length" class="facts">
                <span v-for="fact in page.facts" :key="fact">{{ fact }}</span>
              </div>
            </div>
          </section>
        </Transition>
      </div>
      <aside>
        <h2>年度目录</h2>
        <nav ref="nav" aria-label="年报章节">
          <button
            v-for="(part, i) in pages"
            :key="part.scene"
            :aria-label="part.label"
            type="button"
            :aria-current="index === i ? 'step' : undefined"
            @click="go(i)"
          >
            <small>{{ ordinal(i + 1) }}</small
            ><span>{{ part.label }}</span>
          </button>
        </nav>
        <button class="again" type="button" aria-label="从头再看" title="从头再看" @click="go(0)">
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 10a8.5 8.5 0 1 1 1.6 7M4 4v6h6" />
          </svg>
          <span>从头再看</span>
        </button>
      </aside>
    </div>
    <div class="caption">
      <span>{{
        book.asOf === book.endAt ? '2026 全年记录' : '统计至 ' + scheduleTime(book.asOf) + ' · 元旦后补齐'
      }}</span>
      <span>仅自己可见</span>
    </div>
    <footer>
      <button type="button" :disabled="index === 0" @click="go(index - 1)">上一页</button>
      <span aria-live="polite" aria-atomic="true">
        {{ page.label }} · {{ ordinal(index + 1) }} / {{ ordinal(pages.length) }}
      </span>
      <button v-if="!final" type="button" class="next" @click="go(index + 1)">下一页 →</button>
      <button v-else type="button" class="next" aria-haspopup="dialog" @click="sharing = true">
        分享到聊天室
      </button>
    </footer>
    <YearbookShare
      v-if="sharing"
      :words="words.map((hit) => hit.term)"
      :initial="keyword.term"
      :report="book.report"
      @close="sharing = false"
    />
  </article>
</template>

<style scoped>
.book {
  width: 100%;
  color: var(--yb-ink);
  outline: none;
  font-size: 15px;
}
.spread {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 176px;
  background: var(--yb-paper);
  border-radius: 22px 22px 0 0;
  overflow: hidden;
  border: 1px solid var(--yb-rule);
  border-bottom: none;
}
.scene {
  position: relative;
  min-height: 540px;
  height: 100%;
  text-align: center;
  display: grid;
  align-items: start;
}
.copy {
  position: relative;
  padding: 24px 32px 248px;
  min-width: 0;
}
.copy > * {
  margin-block: 0;
}
.mast {
  text-align: left;
  letter-spacing: 0.12em;
  font-weight: 650;
  font-size: 13px;
  margin-bottom: 46px;
}
.mast span {
  opacity: 0.58;
  padding: 0 6px;
}
.highlights .mast {
  margin-bottom: 14px;
}
.highlights {
  padding-bottom: min(250px, 42vw);
}
.byline {
  letter-spacing: 0.1em;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.welcome .byline {
  margin-inline: auto;
  max-width: 58%;
}
.copy h1 {
  font:
    700 clamp(30px, 4.2vw, 50px) / 1.3 'Songti SC',
    STSong,
    serif;
  margin: 12px 0;
  color: var(--yb-red);
  text-wrap: balance;
  overflow-wrap: anywhere;
}
.copy p {
  font-size: 16px;
  line-height: 1.75;
  text-wrap: balance;
}
.facts,
.tags {
  display: flex;
  gap: 8px 15px;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  margin-top: 18px;
  font-size: 14px;
}
.facts span {
  font-weight: 600;
  color: var(--yb-red);
}
.facts span + span::before {
  content: '✦';
  margin-right: 15px;
  font-size: 10px;
  color: #b56a2f;
}
.portrait {
  background: #751729;
  color: #ffe9bc;
}
.portrait h1 {
  color: var(--yb-gold);
  letter-spacing: 0.08em;
  text-shadow: 0 2px 12px #45061066;
}
.portrait p {
  color: #fffcf0;
}
button {
  border: 0;
  padding: 0;
  font: inherit;
  color: inherit;
  background: none;
  cursor: pointer;
}
button:hover:not(:disabled) {
  text-decoration: underline;
  text-underline-offset: 4px;
}
button:disabled {
  opacity: 0.48;
  cursor: default;
}
.tags {
  gap: 7px;
}
.tags button {
  border: 1px solid #ffeac073;
  color: #fff5de;
  border-radius: 24px;
  padding: 6px 12px;
}
.tags [aria-pressed='true'] {
  background: #ffe0a1;
  color: #533018;
}
aside {
  display: flex;
  flex-direction: column;
  padding: 22px 14px;
  background: #fff8e9;
  gap: 14px;
  border-left: 1px solid var(--yb-rule);
}
aside h2 {
  margin: 0 8px;
  font: 700 19px/1.5 var(--yb-display);
  color: var(--yb-wine);
  text-align: center;
  letter-spacing: 0.14em;
  border-bottom: 3px double var(--yb-rule);
  padding-bottom: 12px;
}
nav {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
  justify-content: center;
}
nav button {
  display: flex;
  align-items: center;
  text-align: left;
  padding: 10px 11px;
  min-height: 44px;
  gap: 12px;
  border-radius: 8px;
  font-size: 15px;
}
nav small {
  font: 12px/1.5 monospace;
  opacity: 0.7;
}
nav [aria-current] {
  background: var(--yb-red);
  color: #fff7e3;
  font-weight: 700;
}
.again {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  font-size: 13px;
}
.caption,
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.caption {
  border-radius: 0 0 20px 20px;
  background: var(--yb-wine);
  color: #ffe6b3;
  border-top: 2px solid var(--yb-gold);
  padding: 11px 24px;
  font-size: 13px;
}
footer {
  margin-top: 15px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: 8px;
  color: var(--fp-text);
}
footer span {
  font-size: 13px;
  color: var(--fp-muted);
}
footer button {
  justify-self: start;
  font-weight: 600;
  padding: 10px 12px;
}
footer .next {
  justify-self: end;
  border-radius: 12px;
  background: var(--yb-red);
  color: #fff;
  padding: 11px 22px;
}
@media (max-width: 740px) {
  .spread {
    display: flex;
    flex-direction: column;
  }
  .scene {
    min-height: clamp(440px, 58svh, 540px);
  }
  .copy {
    padding: 22px 16px clamp(142px, 45vw, 250px);
  }
  .welcome .copy {
    padding-bottom: clamp(215px, 51vw, 310px);
  }
  .mast {
    font-size: 12px;
    margin-bottom: 34px;
  }
  .copy p {
    font-size: 14px;
  }
  .tags button {
    padding: 6px 9px;
    font-size: 13px;
  }
  aside {
    padding: 6px 12px;
    flex-direction: row;
    gap: 6px;
    border: 0;
  }
  aside h2,
  nav small,
  .again span {
    display: none;
  }
  nav {
    position: relative;
    flex-direction: row;
    gap: 0;
    scroll-snap-type: x mandatory;
    overflow-x: auto;
    justify-content: flex-start;
    min-width: 0;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
  }
  nav button {
    justify-content: center;
    flex: 1 0 25%;
    scroll-snap-align: start;
    padding: 8px 0;
    font-size: 13px;
  }
  .again {
    flex: 0 0 40px;
    color: var(--yb-red);
  }
  .caption {
    padding: 10px 12px;
    font-size: 11px;
    gap: 8px;
  }
  .caption span:last-child {
    flex-shrink: 0;
  }
  footer {
    font-size: 13px;
    grid-template-columns: auto 1fr auto;
    gap: 5px;
    text-align: center;
  }
  footer span {
    font-size: 12px;
  }
  footer button,
  footer .next {
    padding: 10px 8px;
  }
}
@media (max-width: 352px) {
  nav button {
    flex-basis: calc(100% / 3);
  }
}
.stage {
  position: relative;
  min-width: 0;
  overflow: hidden;
  touch-action: pan-y pinch-zoom;
  isolation: isolate;
}
.turn-leave-active {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  nav {
    scroll-behavior: smooth;
  }
  nav button {
    transition:
      color 180ms,
      background-color 180ms;
  }
  .book {
    animation: open-book 420ms cubic-bezier(0.2, 0.7, 0.22, 1);
  }
  /* 旧画面保持不透明，等上层新插画完全盖住后再移除，避免翻页闪白。 */
  .turn-leave-active {
    transition: opacity 100ms linear 320ms;
  }
  .turn-leave-to,
  .turn-enter-from {
    opacity: 0;
  }
  .turn-enter-active {
    z-index: 1;
    transition: opacity 320ms ease;
  }
  .turn-enter-active :deep(canvas) {
    transition: transform 320ms cubic-bezier(0.22, 0.7, 0.25, 1);
  }
  .turn-enter-from :deep(canvas) {
    transform: translateX(calc(2.5% * var(--direction))) scale(1.055);
  }
  /* 页眉和重播按钮原位不动，两页的正文错开出现，防止重影。 */
  .scene.turn-leave-active .copy > :not(.mast) {
    animation: depart 105ms ease-out both;
  }
  .scene .copy > :not(.mast) {
    animation: rise 360ms 90ms cubic-bezier(0.22, 0.7, 0.25, 1) both;
  }
  .scene .copy > h1 {
    animation-delay: 130ms;
  }
  .scene .copy > p {
    animation-delay: 175ms;
  }
  .scene .copy > :is(.tags, .facts) {
    animation-delay: 220ms;
  }
}
@keyframes depart {
  to {
    opacity: 0;
    transform: translateY(-6px);
  }
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
@keyframes open-book {
  from {
    transform: translateY(10px) scale(0.985);
  }
}
</style>
