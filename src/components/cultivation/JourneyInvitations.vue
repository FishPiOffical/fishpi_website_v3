<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CultivationInput, CultivationState } from '@/api/v3-cultivation'
import { formatDateTime } from '@/utils/time'

const props = defineProps<{ player: CultivationState; locked: boolean; expanded?: boolean; itinerary: (region: number, route: string) => string }>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-invites': [] }>()
type Journey = CultivationState['journey']
type Answer = NonNullable<Journey['outgoingResult']>
const journal = computed(() => props.player.journey)
const incoming = computed(() => props.expanded ? journal.value.incoming : journal.value.incoming.slice(0, 1))
const ended = ref<{ ticket: string; toName: string; newPage: string }>()

function answerText(answer: Answer) {
  return answer.toName + (answer.status === 'accepted' ? '接受了' : '婉拒了') + '你的同行邀请（' + props.itinerary(answer.region, answer.route) + '）。'
}

// A retained reply belongs to its own ticket. A first-visit page proves collection only.
watch(journal, (current, previous) => {
  const invite = previous.outgoing
  if (current.outgoing) {
    ended.value = undefined
  } else if (invite) {
    const answer = current.outgoingResult
    if (answer && answer.ticket !== invite.ticket && answer.ticket !== previous.outgoingResult?.ticket) {
      ended.value = undefined // Another invitation was sent and answered between reads.
      return
    }
    const onRoute = (page: Journey['pages'][number]) => page.region === invite.region && page.route === invite.route
    const collected = current.pages.some(onRoute) && !previous.pages.some(onRoute)
    ended.value = { ticket: invite.ticket, toName: invite.toName, newPage: collected ? props.itinerary(invite.region, invite.route) : '' }
  } else if (current.outgoingResult?.ticket !== previous.outgoingResult?.ticket && current.outgoingResult?.ticket !== ended.value?.ticket) {
    ended.value = undefined
  }
})
const reply = computed(() => {
  const answer = journal.value.outgoingResult
  if (!journal.value.outgoing && answer && (!ended.value || ended.value.ticket === answer.ticket)) return answer
})
const earlierReply = computed(() => props.expanded && !reply.value ? journal.value.outgoingResult : undefined)
const response = computed(() => {
  if (journal.value.outgoing) return ''
  const answer = reply.value
  const end = ended.value
  const text = answer ? answerText(answer) : end ? '与' + end.toName + '的同行邀请已结束。' : ''
  return end?.newPage && answer?.status !== 'declined' ? text + '已收录新画页「' + end.newPage + '」。' : text
})

function accept(ticket: string) {
  const invite = journal.value.incoming.find(row => row.ticket === ticket)
  if (props.locked || !invite || invite.region > props.player.realm) return
  emit('command', { action: 'trip-accept', ticket })
}
function cancel(ticket: string) {
  if (props.locked || (journal.value.outgoing?.ticket !== ticket && !journal.value.incoming.some(row => row.ticket === ticket))) return
  emit('command', { action: 'trip-cancel', ticket })
}
</script>

<template>
  <div class="journey-invitations">
    <div role="status" aria-label="驿站邀请答复">
      <p v-if="response" class="reply-line"><strong>{{ reply ? '最近答复' : '我的邀请' }}</strong><span>{{ response }}</span></p>
    </div>
    <div v-if="journal.outgoing" role="group" aria-label="已发邀请" class="invitation-line outgoing">
      <span role="status">等待<strong>{{ journal.outgoing.toName }}</strong>答复 · {{ itinerary(journal.outgoing.region, journal.outgoing.route) }}</span>
      <button type="button" :disabled="locked" @click="cancel(journal.outgoing.ticket)">撤回邀请</button>
    </div>
    <div :aria-live="expanded ? 'off' : 'polite'">
      <ul v-if="incoming.length" aria-label="收到的同行邀请" class="incoming-list">
        <li v-for="invite in incoming" :key="invite.ticket" class="invitation-line">
          <div><span><strong>{{ invite.fromName }}</strong>邀你同行 · {{ itinerary(invite.region, invite.route) }}</span>
            <small v-if="expanded">有效至 {{ formatDateTime(invite.expiresAt) }}</small>
            <small v-if="invite.region > player.realm">目的地尚未解锁</small>
          </div>
          <div class="invite-actions">
            <button type="button" class="cult-primary" :disabled="locked || invite.region > player.realm" @click="accept(invite.ticket)">接受同行</button>
            <button type="button" :disabled="locked" @click="cancel(invite.ticket)">婉拒邀请</button>
          </div>
        </li>
      </ul>
    </div>
    <button v-if="!expanded && journal.incoming.length > 1" class="all-invites" type="button" @click="emit('show-invites')">查看全部邀请（{{ journal.incoming.length }}）</button>
    <p v-if="earlierReply" class="reply-line"><strong>此前答复</strong><span>{{ answerText(earlierReply) }}</span></p>
    <p v-if="expanded && !incoming.length && !journal.outgoing" class="quiet">暂无待处理的同行邀请。</p>
  </div>
</template>

<style scoped>
.journey-invitations { min-width: 0; }
.reply-line, .invitation-line { display: flex; align-items: center; gap: .35rem .7rem; padding: .38rem .15rem; border-top: 1px solid var(--cult-line); }
.journey-invitations .reply-line { margin: 0; line-height: 1.45; }
.reply-line > strong { flex: none; color: var(--cult-jade); font-size: .84rem; }
.reply-line > span, .invitation-line > :first-child { min-width: 0; overflow-wrap: anywhere; }
.invitation-line { justify-content: space-between; }
.invitation-line strong { color: var(--cult-ink); }
.invitation-line > button, .invite-actions { flex: none; }
.invite-actions { display: flex; gap: .35rem; }
.journey-invitations button { padding: .3rem .5rem; line-height: 1.4; }
.incoming-list { list-style: none; margin: 0; padding: 0; max-height: 38dvh; overflow: auto; }
.incoming-list small { margin: .12rem 0 0; }
.journey-invitations .all-invites { color: var(--cult-jade); background: transparent; border: 0; text-decoration: underline; text-underline-offset: .18em; }
.journey-invitations .quiet { color: var(--cult-reading); }
</style>
