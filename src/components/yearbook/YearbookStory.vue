<script setup lang="ts">
import { computed, ref } from 'vue'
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
function go(i: number) {
  index.value = Math.max(0, Math.min(pages.value.length - 1, i))
  sharing.value = false
}
const ordinal = (i: number) => String(i).padStart(2, '0')
</script>

<template>
  <article class="book" aria-label="我的年度回顾">
    <div class="spread">
      <section class="scene" :class="page.scene">
        <YearbookScene :scene="page.scene" :detail="page.detail" />
        <div class="copy" :class="{ highlights: chat }" :key="page.scene" aria-live="polite">
          <div class="mast">摸鱼派 <span>/</span> 2026 年度回顾</div>
          <div class="byline">{{ name }} · {{ final ? '年度关键词' : page.label }}</div>
          <YearbookChat v-if="chat" :report="book.report" :page="page" />
          <template v-else>
            <h1>{{ final ? keyword.term : page.title }}</h1>
            <p>{{ final ? keyword.reason : page.line }}</p>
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
      <aside>
        <h2>我的这一年</h2>
        <nav aria-label="年报章节">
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
        <button class="again" type="button" @click="go(0)">从头再看</button>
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
      <span>{{ ordinal(index + 1) }} / {{ ordinal(pages.length) }}</span>
      <button v-if="!final" type="button" class="next" @click="go(index + 1)">下一页 →</button>
      <button v-else type="button" class="next" @click="sharing = true">分享到聊天室</button>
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
  color: #134750;
  font-size: 15px;
}
.spread {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 176px;
  background: #fffcf5;
  border-radius: 22px 22px 0 0;
  overflow: hidden;
  border: 1px solid #bdd3ca;
  border-bottom: none;
}
.scene {
  position: relative;
  min-height: 510px;
  text-align: center;
  display: grid;
  align-items: start;
}
.copy {
  position: relative;
  padding: 22px 32px 260px;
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
  margin-bottom: 37px;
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
.copy h1 {
  font:
    700 clamp(30px, 4.2vw, 50px) / 1.3 'Songti SC',
    STSong,
    serif;
  margin: 12px 0;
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
.days,
.posts,
.read,
.luck {
  color: #783919;
}
.echoes {
  color: #783040;
}
.portrait {
  color: #ffe1a0;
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
  gap: 14px;
  border-left: 1px solid #d7ded4;
}
aside h2 {
  font-size: 15px;
  margin: 0 12px;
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
  padding: 11px;
  gap: 12px;
  border-radius: 8px;
  font-size: 15px;
}
nav small {
  font: 12px/1.5 monospace;
  opacity: 0.7;
}
nav [aria-current] {
  background: #dcefe7;
  color: #046559;
  font-weight: 700;
}
.again {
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
  background: #123f49;
  color: #f4f3d8;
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
  border-radius: 20px;
  background: #116460;
  color: #fff;
  padding: 11px 22px;
}
@media (max-width: 740px) {
  .spread {
    display: flex;
    flex-direction: column;
  }
  .scene {
    min-height: 420px;
  }
  .copy {
    padding: 22px 16px clamp(142px, 45vw, 250px);
  }
  .welcome .copy {
    padding-bottom: 215px;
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
  nav span {
    display: none;
  }
  nav {
    flex-direction: row;
    gap: 0;
  }
  nav button {
    justify-content: center;
    flex: 1;
    padding: 9px 0;
  }
  .again {
    font-size: 12px;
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
    font-size: 14px;
  }
  footer .next {
    padding: 10px 12px;
  }
}
</style>
