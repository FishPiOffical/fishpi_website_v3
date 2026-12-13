<script setup lang="ts">
import { computed, ref } from 'vue'
import type { YearbookReport } from '@/api/v3-yearbook'
import ChatShareDialog from '@/components/chat/ChatShareDialog.vue'
import { yearbookCard } from '@/utils/chatShare'

const props = defineProps<{ words: string[]; initial: string; report: YearbookReport }>()
const emit = defineEmits<{ close: [] }>()
const includePhrase = ref(false)
const phrase = computed(() => {
  const first = props.report.chatPhrases?.[0]
  return first
    ? '我的年度口头禅「' + first.text + '」，说了 ' + first.count.toLocaleString('zh-CN') + ' 次。'
    : ''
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
const card = computed(() =>
  yearbookCard(
    chosen.value.map((word) => '#' + word).join(' '),
    disclosed.value.join(' · '),
    includePhrase.value ? phrase.value : '',
  ),
)
</script>

<template>
  <ChatShareDialog
    :card="card"
    :disabled="!chosen.length || chosen.length > 3"
    hint="只有卡片中的内容会公开。派友点开后看到的是自己的年报。"
    @close="emit('close')"
    v-slot="{ locked }"
  >
    <fieldset :disabled="locked">
      <legend>年度关键词（选 1 至 3 个）</legend>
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
  </ChatShareDialog>
</template>

<style scoped>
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
  --fp-primary: #af2921;
}
.phrase {
  margin: 0 0 14px;
}
</style>
