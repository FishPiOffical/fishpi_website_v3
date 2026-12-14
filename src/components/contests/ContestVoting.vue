<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import type { ContestCommand, ContestDetail } from '@/api/v3-contests'
import FpDialog from '@/components/FpDialog.vue'
import ContestWork from './ContestWork.vue'
import { formatArt } from './presentation'

const props = defineProps<{ detail: ContestDetail; disabled: boolean }>()
const emit = defineEmits<{ submit: [command: ContestCommand]; refresh: [] }>()
// 父页面每次读到新的活动快照时重建选票，位置只在本次固定分组内有效。
const { ballot, contest: event, eligible } = props.detail
const selected = ref(ballot?.choices?.slice() ?? [])
const single = event.maxChoices === 1
const options = event.format === 'OPTION'
const uid = useId()
const confirmAbstain = ref(false)
const reason = ref('')
const unchanged = computed(() => selected.value.length === ballot?.choices?.length &&
  selected.value.every(item => ballot?.choices?.includes(item)))
const status = { DRAWN: '已领票', VOTED: '已投票', ABSTAIN: '已弃权', VOID: '已作废' }

function full(index: number) {
  return !single && selected.value.length >= event.maxChoices && !selected.value.includes(index)
}
function choose(index: number) {
  if (props.disabled || full(index)) return
  if (single) selected.value = [index]
  else if (selected.value.includes(index)) selected.value = selected.value.filter(i => i !== index)
  else selected.value.push(index)
}
function vote(abstain = false) {
  if (!ballot?.items || props.disabled || (!abstain && (!selected.value.length || unchanged.value))) return
  if (abstain && !confirmAbstain.value) return
  confirmAbstain.value = false
  const choices = abstain ? [] : [...selected.value].sort((a, b) => a - b)
  emit('submit', { kind: 'ballot', choices, version: ballot.version })
}
function appeal() {
  if (reason.value.trim() && !props.disabled) emit('submit', { kind: 'appeal', reason: reason.value.trim() })
}
</script>

<template>
  <section v-if="ballot?.status === 'VOID'" class="contest-panel">
    <h2>选票已作废</h2>
    <p v-if="ballot.reason" class="ct-prose">{{ ballot.reason }}</p>
    <template v-if="ballot.appeal">
      <h3>我的申诉 · {{ ballot.appealResolved ? '已处理，维持作废' : '等待复核' }}</h3>
      <p class="ct-prose">{{ ballot.appeal }}</p>
      <button v-if="event.phase !== 'PUBLISHED'" class="ct-link" type="button" :disabled="disabled" @click="emit('refresh')">刷新状态</button>
    </template>
    <form v-else-if="event.phase === 'VOTING' || event.phase === 'VERIFY'" class="appeal" method="post" aria-label="选票申诉" @submit.prevent="appeal">
      <label :for="uid + '-reason'">申诉理由</label>
      <p :id="uid + '-hint'">揭榜前可申诉一次。请说明需要复核的情况，最多 300 字。</p>
      <textarea :id="uid + '-reason'" v-model="reason" :aria-describedby="uid + '-hint'" :disabled="disabled"
        required maxlength="300" name="reason" rows="4"></textarea>
      <button type="submit" class="ct-button primary" :disabled="disabled || !reason.trim()">提交申诉</button>
    </form>
  </section>
  <template v-else>
    <p v-if="ballot?.appealResolved" class="contest-panel ct-prose">申诉已处理，选票已恢复。{{ ballot.reason }}</p>
    <div v-if="event.phase === 'VERIFY'" class="contest-panel ct-line">
      <p class="ct-prose">投票已截止，正在复核选票。{{ ballot ? '我的选票 · ' + status[ballot.status] : '' }}</p>
      <button class="ct-link" type="button" :disabled="disabled" @click="emit('refresh')">刷新状态</button>
    </div>
    <template v-if="event.phase === 'VOTING'">
      <section v-if="!eligible" class="contest-panel">
        <h2>本次没有投票资格</h2>
        <p class="ct-prose">活动公告时你的账号未满足参评条件。揭榜后可回到这里查看结果。</p>
      </section>
      <section v-else-if="!ballot" class="contest-panel draw">
        <img :src="formatArt[event.format]" width="84" height="84" alt="" />
        <div>
          <h2>{{ options ? '选出你的答案' : '领取匿名选票' }}</h2>
          <p>共 {{ event.groupSize }} 项，最多选 {{ event.maxChoices }} 项。{{ options ? '' : '领票后分组固定，' }}截止前可改票或弃权。</p>
        </div>
        <button class="ct-button primary" type="button" :disabled="disabled" @click="emit('submit', { kind: 'draw' })">领取选票</button>
      </section>
      <form v-else-if="ballot.items" aria-label="我的选票" method="post" @submit.prevent="vote()">
        <fieldset>
          <legend class="ct-inset">我的选票 <small>{{ status[ballot.status] }}</small></legend>
          <p class="instructions ct-inset">{{ single ? '单选' : '最多选 ' + event.maxChoices + ' 项' }}，截止前可改票或弃权。{{ options ? '' : '每次查看的作品与顺序相同。' }}</p>
          <div :class="options ? 'option-list' : 'ct-works'">
            <div v-for="(work, index) in ballot.items" :key="index" class="candidate"
              :class="{ chosen: selected.includes(index), full: full(index) }">
              <ContestWork v-if="!options" :work="work" />
              <label class="ballot-choice" :for="uid + '-' + index">
                <input :id="uid + '-' + index" :type="single ? 'radio' : 'checkbox'" :class="{ 'fp-checkbox': !single }" name="choice" :value="index"
                  :checked="selected.includes(index)" :disabled="disabled || full(index)" @change="choose(index)" />
                <span v-if="options">{{ work.title }}</span>
                <span v-else>{{ selected.includes(index) ? '已选中' : '选择此作品' }}<span class="sr-only">，{{ work.title }}</span></span>
                <small>第 {{ index + 1 }} 项</small>
              </label>
            </div>
          </div>
        </fieldset>
        <div class="ballot-actions">
          <span role="status">已选 <b>{{ selected.length }}</b> / {{ event.maxChoices }} 项</span>
          <button v-if="ballot.status !== 'ABSTAIN'" type="button" class="ct-button" :disabled="disabled" @click="confirmAbstain = true">弃权</button>
          <button type="submit" class="ct-button primary" :disabled="disabled || !selected.length || unchanged">
            {{ ballot.status === 'DRAWN' ? '提交选票' : '更新选票' }}
          </button>
        </div>
        <FpDialog v-model:open="confirmAbstain" title="确认弃权？">
          本次选择会清空，选票不计入结果。投票截止前仍可重新选择。
          <template #footer>
            <button class="ct-button" type="button" @click="confirmAbstain = false">取消</button>
            <button class="ct-button primary" type="button" :disabled="disabled" @click="vote(true)">确认弃权</button>
          </template>
        </FpDialog>
      </form>
    </template>
  </template>
</template>

<style scoped>
.draw { display: flex; align-items: center; gap: 20px; }
.draw div { flex: 1; }
.draw p, .instructions, .appeal p { margin: 6px 0 0; font-size: 14px; color: var(--fp-muted); line-height: 1.75; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
legend { padding: 0; font-weight: 650; font-size: 19px; color: var(--fp-title); }
legend small { margin-left: 8px; color: var(--contest-ink); font-size: 14px; }
.instructions { margin-bottom: 16px; }
.option-list { display: grid; gap: 10px; }
.candidate {
  display: flex; flex-direction: column; min-width: 0; overflow: hidden; border-radius: 14px;
  border: 1px solid var(--fp-border-strong); background: var(--fp-card); scroll-margin: 80px 0 108px;
}
.candidate.chosen { border-color: var(--contest-accent); box-shadow: 0 0 0 1px var(--contest-accent); }
.ballot-choice {
  padding: 12px 18px; min-height: 50px; display: flex; align-items: center; gap: 10px;
  border-top: 1px solid var(--fp-border); color: var(--fp-head); cursor: pointer; font-weight: 600; font-size: 15px;
}
.option-list .ballot-choice { border: 0; min-height: 60px; }
.ballot-choice input { --fp-primary: var(--contest-accent); flex: none; accent-color: var(--contest-accent); cursor: inherit; }
.ballot-choice small { margin-left: auto; flex: none; font-weight: 400; color: var(--fp-muted); }
.ballot-choice:has(:disabled) { cursor: default; }
.full .ballot-choice { color: var(--fp-muted); background: var(--fp-elevated); }
.chosen .ballot-choice, .ballot-choice:has(:enabled):hover { color: var(--contest-ink); background: var(--contest-tint); }
.ballot-actions {
  display: flex; align-items: center; gap: 12px; padding: 12px 14px; position: sticky;
  bottom: max(10px, env(safe-area-inset-bottom)); z-index: 3; background: var(--fp-card);
  margin-top: 18px; border-radius: 14px; border: 1px solid var(--fp-border); box-shadow: 0 4px 24px #0f384717;
}
.ballot-actions span { margin-right: auto; font-size: 14px; }
.ballot-actions b { font-size: 18px; color: var(--contest-ink); }
.sr-only { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
.appeal { display: grid; gap: 8px; margin-top: 20px; }
.appeal label { font-size: 16px; font-weight: 600; }
.appeal p { margin-top: 0; }
.appeal textarea {
  box-sizing: border-box; resize: vertical; width: 100%; padding: 12px; font: inherit;
  font-size: 16px; color: var(--fp-text); background: var(--fp-elevated); border: 1px solid var(--fp-border-strong); border-radius: 10px;
}
.appeal button { justify-self: start; }
@media (max-width: 600px) {
  .draw { display: grid; gap: 12px; }
  .draw img { display: none; }
  .ballot-actions { gap: 6px; padding: 8px; }
  .ballot-actions span { font-size: 13px; }
  .ballot-actions .ct-button { padding-inline: 11px; }
}
@media (max-height: 470px) { .ballot-actions { position: static; } }
</style>
