<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { YearbookReport } from '@/api/v3-yearbook'
import { useV3ChatPublicationStore } from '@/stores/v3ChatPublication'
import ChatPublicationRecovery from '@/components/chat/ChatPublicationRecovery.vue'
const props = defineProps<{ words: string[]; initial: string; report: YearbookReport }>()
const emit = defineEmits<{ close: [] }>()
const publication = useV3ChatPublicationStore()
const dialog = ref<HTMLDialogElement>()
const includePhrase = ref(false)
const phrase = computed(() => {
  const first = props.report.chatPhrases?.[0]
  return first ? '我的年度口头禅「' + first.text + '」，说了 ' + first.count.toLocaleString('zh-CN') + ' 次。' : ''
})
const chosen = ref([props.initial]),
  disclosed = ref<string[]>([])
const choices = computed(() => {
  const r = props.report
  return [
    r.activeDays && '活跃 ' + r.activeDays + ' 天',
    r.articles && '发帖 ' + r.articles + ' 篇',
    r.checkins && '签到领奖 ' + r.checkins + ' 天',
  ].filter((v): v is string => !!v)
})
const tags = computed(() => chosen.value.map((word) => '#' + word).join(' '))
const message = computed(() =>
  [
    '我的 2026 摸鱼关键词 ' + tags.value,
    disclosed.value.join(' · '),
    includePhrase.value && phrase.value,
    '[翻开你的摸鱼年报](https://new.fishpi.cn/yearbook/2026)',
  ]
    .filter(Boolean)
    .join('\n\n'),
)
const sent = ref(false)
const attempted = ref(false)
const locked = computed(() => publication.busy || !!publication.pending)
async function publish() {
  if (locked.value || sent.value || !chosen.value.length || chosen.value.length > 3) return
  attempted.value = true
  if (await publication.send(message.value)) sent.value = true
}
onMounted(() => dialog.value?.showModal())
</script>
<template>
  <dialog ref="dialog" aria-labelledby="share-title" @close="emit('close')">
    <h2 id="share-title">{{ sent ? '已分享到聊天室' : '分享我的年度名片' }}</h2>
    <template v-if="!sent">
      <p>选 1 至 3 个关键词。只有预览里的内容会公开。</p>
      <fieldset :disabled="locked">
        <legend>年度关键词</legend>
        <label v-for="word in words" :key="word"
          ><input
            type="checkbox"
            v-model="chosen"
            :value="word"
            :disabled="chosen.length >= 3 && !chosen.includes(word)"
          />{{ word }}</label
        >
      </fieldset>
      <fieldset v-if="choices.length" :disabled="locked">
        <legend>附上数字（可选）</legend>
        <label v-for="fact in choices" :key="fact"
          ><input type="checkbox" v-model="disclosed" :value="fact" />{{ fact }}</label
        >
      </fieldset>
      <label v-if="phrase" class="phrase">
        <input type="checkbox" v-model="includePhrase" :disabled="locked" />附上年度口头禅（公开原话和次数）
      </label>
      <div class="preview">
        我的 2026 摸鱼关键词 {{ tags }}<span v-if="disclosed.length">{{ disclosed.join(' · ') }}</span
        ><span v-if="includePhrase">{{ phrase }}</span
        ><u>翻开你的摸鱼年报</u>
      </div>
      <p>别人打开链接，看到的是自己的年报。</p>
      <ChatPublicationRecovery
        v-if="publication.pending?.content === message || (attempted && !publication.pending && publication.error)"
        @confirmed="
          (text) => {
            if (text === message) sent = true
          }
        "
      />
      <p v-else-if="publication.pending" role="alert">还有一条消息没有确认，请先回聊天室处理。</p>
    </template>
    <p v-else>年报仍然只有你自己可以查看。</p>
    <footer>
      <button type="button" @click="dialog?.close()">{{ sent ? '完成' : '返回' }}</button>
      <button v-if="!sent" type="button" :disabled="locked || !chosen.length" @click="publish">确认发送</button>
      <RouterLink v-else to="/cr">去聊天室</RouterLink>
    </footer>
  </dialog>
</template>
<style scoped>
dialog {
  box-sizing: border-box;
  max-width: min(440px, 94vw);
  padding: 24px;
  border: 0;
  border-radius: 18px;
  background: #fffaf0;
  color: #164a4d;
  font-size: 14px;
  margin: auto;
}
dialog::backdrop {
  background: #082032a8;
}
h2 {
  font:
    700 22px/1.4 'Songti SC',
    serif;
  margin: 0;
}
p {
  font-size: 13px;
  margin: 12px 0;
}
fieldset {
  border: 0;
  padding: 0;
  margin: 14px 0;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
legend {
  font-weight: 650;
  padding: 0;
  margin-bottom: 8px;
}
label {
  display: flex;
  align-items: center;
  gap: 4px;
}
input {
  accent-color: #105557;
}
.phrase {
  margin: 0 0 14px;
}
.preview {
  overflow-wrap: anywhere;
  background: #14385b;
  color: #fff0d2;
  border-radius: 12px;
  display: grid;
  gap: 10px;
  line-height: 1.6;
  padding: 18px;
}
u {
  font-size: 13px;
  color: #afe4de;
}
footer {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-top: 18px;
}
footer button,
footer a {
  font: inherit;
  cursor: pointer;
  background: none;
  color: inherit;
  padding: 10px 16px;
  border: 0;
  border-radius: 24px;
}
footer :last-child {
  background: #135d59;
  color: white;
}
footer button:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
