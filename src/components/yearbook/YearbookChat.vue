<script setup lang="ts">
import { computed, ref } from 'vue'
import type { YearbookReport } from '@/api/v3-yearbook'
import { scheduleTime, type Chapter } from './story'

const props = defineProps<{ report: YearbookReport; page: Chapter }>()
const favorite = computed(() => props.report.chatPhrases?.[0])
const broken = ref(false)
const asset = computed(() => {
  const alias = props.report.chatEmoji?.text.match(/^:([a-zA-Z0-9_+-]{1,60}):$/)?.[1]
  return alias
    ? 'https://file.fishpi.cn/vditor/latest/dist/images/emoji/' + alias + (alias === 'huaji' ? '.gif' : '.png')
    : ''
})
</script>

<template>
  <div class="talk">
    <p class="summary">
      <span>{{ page.facts[0] }}</span
      ><span>{{ page.title }}</span
      ><span>{{ page.line }}</span>
    </p>
    <div v-if="favorite" class="bubble">
      <header>
        <strong>年度口头禅</strong>
        <span
          >说了 <b>{{ favorite.count.toLocaleString('zh-CN') }}</b> 次</span
        >
      </header>
      <h1>「{{ favorite.text }}」</h1>
      <details v-if="report.chatPhrases && report.chatPhrases.length > 1">
        <summary>{{ report.chatPhrases.length === 3 ? '复读前三' : '还常说什么' }}</summary>
        <ol start="2">
          <li v-for="(hit, i) in report.chatPhrases.slice(1)" :key="i">
            <span>{{ i + 2 }}.</span><span>{{ hit.text }}</span
            ><span>{{ hit.count.toLocaleString('zh-CN') }} 次</span>
          </li>
        </ol>
      </details>
    </div>
    <h1 v-else>这一年的聊天记忆</h1>
    <div class="moments">
      <div v-if="report.chatEmoji">
        <img
          v-if="asset && !broken"
          :src="asset"
          :alt="report.chatEmoji.text"
          referrerpolicy="no-referrer"
          @error="broken = true"
        />
        <span v-else class="symbol" :class="{ alias: !!asset }">{{ report.chatEmoji.text }}</span>
        <span
          >年度表情<b>用了 {{ report.chatEmoji.count.toLocaleString('zh-CN') }} 次</b></span
        >
      </div>
      <div v-if="report.chatLateAt">
        <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M23 25A13 13 0 0 1 9 4a13 13 0 1 0 18 18Z" fill="#ffc655" stroke="#8b5413" stroke-width="1.3" />
          <path d="m22 3 2 6 5 2-5 2-2 6-2-6-5-2 5-2Z" fill="#ef8850" />
        </svg>
        <span
          >最晚发言 · 北京时间<b>{{ scheduleTime(report.chatLateAt) }}</b></span
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
.talk {
  max-width: 490px;
  margin-inline: auto;
  overflow-wrap: anywhere;
}
.summary,
.moments {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}
.summary {
  gap: 3px 0;
  margin: 8px 0 16px;
}
.summary span + span::before {
  content: '·';
  margin: 0 8px;
}
.bubble {
  position: relative;
  width: fit-content;
  min-width: min(100%, 290px);
  max-width: 100%;
  margin: auto;
  background: #fffdf3;
  border-radius: 22px;
  padding: 13px 24px;
  box-sizing: border-box;
  box-shadow: 0 4px 0 #a9382321;
}
.bubble::before {
  content: '';
  position: absolute;
  top: 100%;
  left: 24%;
  border: 10px solid transparent;
  border-left-width: 0;
  border-top-color: #fffdf3;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  color: var(--yb-rust);
}
header b {
  color: #af421e;
  font-size: 16px;
}
h1 {
  font:
    700 clamp(23px, 3vw, 32px) / 1.4 'Songti SC',
    STSong,
    serif;
  margin: 8px 0;
  text-wrap: balance;
}
details {
  font-size: 13px;
}
summary {
  cursor: pointer;
  width: fit-content;
  margin: auto;
  color: var(--yb-red);
  padding: 4px 8px;
}
ol {
  margin: 8px 0 0;
  padding: 0;
  font-size: 14px;
  text-align: left;
}
li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  padding: 7px 0;
  border-top: 1px dashed var(--yb-rule);
}
li span:last-child {
  color: #a34022;
}
.moments {
  margin-top: 20px;
  gap: 10px 28px;
}
.moments > div {
  display: flex;
  align-items: center;
  text-align: left;
  gap: 8px;
  font-size: 12px;
}
.moments b {
  display: block;
  font-size: 14px;
}
.moments img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}
.symbol {
  font-size: 30px;
}
.alias {
  font-size: 14px;
  max-width: 90px;
}
@media (max-width: 480px) {
  .summary {
    font-size: 13px;
  }
  .summary span:last-child {
    width: 100%;
  }
  .summary span:last-child::before {
    content: none;
  }
  .bubble {
    padding: 12px 16px;
  }
  .moments {
    gap: 10px 14px;
  }
  .moments b {
    font-size: 13px;
  }
  .moments > div {
    gap: 5px;
  }
}
</style>
