<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { getPondFriends, wishes, type Pond, type PondFriend, type PondFriends, type Wish } from '@/api/v3-town-pond'
import { useTownPond } from '@/stores/townPond'
import { remaining } from '@/components/farm/farm'
import PetIcon from '@/components/pets/PetIcon.vue'
import { greetings, lamps, type PondTab } from './pond'
import PondArt from './PondArt.vue'

const props = defineProps<{ state: Pond; now: number }>()
const emit = defineEmits<{ visit: [friend?: PondFriend]; open: [page: PondTab, start?: boolean] }>()
const game = useTownPond()
const page = ref(1)
const target = ref('')
const wish = ref<Wish>('wind')
const result = shallowRef<PondFriends>()
const friend = computed(() => target.value ? result.value?.items[0] : undefined)
const invite = computed(() => {
  const card = friend.value?.invite
  return card && props.now < card.expiresAt ? card : null
})
const ready = computed(() => props.state.draft && !props.state.draft.offer && props.state.draft.readyAt <= props.now)
const actionLabel = computed(() => {
  const draft = props.state.draft
  if (!draft) return '先去做一盏灯'
  if (draft.offer) return draft.offer.active && props.now < draft.offer.expiresAt
    ? '灯笺已送出，等好友回信' : '灯笺已失效，取回灯船'
  if (draft.readyAt > props.now) return '晾晒中 · 还需' + remaining(draft.readyAt - props.now)
  return '查看手里的灯'
})
const loading = ref(false)
const problem = ref('')
let serial = 0

function clear() {
  ++serial
  result.value = undefined
  loading.value = false
  problem.value = ''
  emit('visit')
}

// 进入好友池塘时单独重读。列表、好友详情和写后重读都不能把旧许可带到下一个人。
async function load() {
  clear()
  if (!game.identity || !props.state.visits || game.stale || game.loading || game.busy || game.pending) return
  const current = serial
  loading.value = true
  try {
    const next = await getPondFriends(target.value ? 1 : page.value, target.value || undefined)
    if (current !== serial) return
    result.value = next
    emit('visit', friend.value)
  } catch (error) {
    if (current !== serial) return
    problem.value = error instanceof Error ? error.message : '暂时看不到好友池塘，请重试'
  } finally {
    if (current === serial) loading.value = false
  }
}
function visit(id = '') {
  if (game.confirming || game.busy) return
  target.value = id
  wish.value = 'wind'
  void load()
}
function turn(delta: number) {
  page.value += delta
  void load()
}
watch(() => game.identity, () => {
  clear()
  page.value = 1
  target.value = ''
}, { flush: 'sync' })
watch([() => props.state, () => game.loading, () => game.busy, () => game.stale, () => game.pending], () => {
  if (!props.state.visits) {
    target.value = ''
    page.value = 1
  }
  void load()
}, { immediate: true })
onBeforeUnmount(clear)

function visits(allow: boolean) {
  void game.submit('visits', { allow }, allow ? {
    title: '开启池塘来访',
    message: '同样开启来访的互关好友能看到你摆出的灯，放纸船、送灯笺。好友看不到你的仓库和钱包。',
  } : {
    title: '关闭来访',
    message: '关闭后不能互访，双方尚未处理的灯笺失效。手里的灯和已收录的纪念页都会保留。',
  })
}
function send(action: 'wave' | 'invite') {
  const peer = friend.value
  if (!peer || (action === 'invite' ? !peer.canInvite || !ready.value : !peer.canWave)) return
  const lamp = action === 'invite'
  void game.submit(action, { peerId: peer.id, wish: wish.value }, {
    title: lamp ? '送出灯笺' : '放一艘纸船',
    message: '给' + peer.name + '捎去「' + greetings[wish.value] + '」。'
      + (lamp ? '对方同意后会在摊前挂灯，你的灯船会回家。' : '纸船会停留 24 小时。'),
  })
}
function reply(accept: boolean) {
  const peer = friend.value, card = invite.value
  if (!peer || !card) return
  void game.submit(accept ? 'accept' : 'decline', { peerId: peer.id, ticket: card.ticket }, {
    title: accept ? '挂上祝福灯' : '婉拒灯笺',
    message: accept ? '在摊前挂上' + peer.name + '送来的' + lamps[card.color] + '。你们会各得一张纪念页，旧灯保留在收藏。'
      : '灯船会留给' + peer.name + '，你们都不会损失物品。',
  })
}
</script>

<template>
  <div class="town-col pond-heading">
    <span class="town-kicker">溪畔渡口　·　{{ target ? '正在串门' : '来信与好友' }}</span>
    <h2>{{ friend ? friend.name + '的池塘' : '好友来访' }}</h2>
  </div>
  <template v-if="!state.visits">
    <figure class="pond-snapshot"><PondArt name="letter" /></figure>
    <p>让互关的朋友来看看你的灯。可以给彼此放一艘祝福纸船，或送一盏灯，请对方挂在摊前。</p>
    <small>双方都开启才能互访。只展示灯船和祝福灯，不能动摆设、收菜或拿走材料。随时可关。</small>
    <button type="button" class="town-cta pond-foot" :disabled="game.blocked" @click="visits(true)">开启好友来访</button>
    <button type="button" class="town-secondary" @click="emit('open', 'story')">先去自己放灯</button>
  </template>
  <template v-else>
    <div class="town-row mailbox">
      <button v-if="target" type="button" class="town-link" @click="visit()">返回好友列表</button>
      <strong v-else>互关好友</strong>
      <button type="button" class="town-inline town-link" :disabled="loading || game.blocked" @click="game.reload()">
        <PetIcon name="refresh" />查收回信
      </button>
    </div>
    <p v-if="loading" role="status">正在沿岸寻访…</p>
    <div v-else-if="problem" class="town-col" role="alert">
      <p>{{ problem }}</p>
      <button type="button" class="town-secondary" @click="load">重试来访</button>
    </div>
    <template v-else-if="friend">
      <p v-if="friend.wave && friend.wave.expiresAt > now" class="town-inline"><PondArt name="letter" />
        对方的纸船捎来一句「{{ greetings[friend.wave.wish] }}」。
      </p>
      <div v-if="invite" class="town-col town-line">
        <div class="town-inline">
          <PondArt :name="invite.color" />
          <div><b>收到{{ lamps[invite.color] }} · {{ greetings[invite.wish] }}</b><br />
            <small>{{ remaining(invite.expiresAt - now) }}后失效</small>
          </div>
        </div>
        <div class="pond-options">
          <button type="button" class="town-secondary" :disabled="game.blocked" @click="reply(false)">婉拒</button>
          <button type="button" class="town-cta" :disabled="game.blocked" @click="reply(true)">挂到摊前</button>
        </div>
      </div>
      <button v-else-if="state.stall" class="town-inline town-link" type="button" @click="emit('open', 'album')">
        <PetIcon name="course" />查看摊前的{{ lamps[state.stall] }}与纪念页
      </button>
      <div class="town-col town-line">
        <strong>捎一句祝福</strong>
        <div class="town-picks" role="group" aria-label="选择祝福">
          <button v-for="w in wishes" :key="w" type="button" :aria-pressed="wish === w" @click="wish = w">{{ greetings[w] }}</button>
        </div>
        <button v-if="ready && state.draft" class="town-cta" type="button" :disabled="game.blocked || !friend.canInvite" @click="send('invite')">
          {{ friend.canInvite ? '送出' + lamps[state.draft.color] + '的灯笺' : '24 小时内已送过灯笺' }}
        </button>
        <button v-else class="town-secondary" type="button" @click="emit('open', 'story', true)">
          {{ actionLabel }}
        </button>
        <button type="button" class="town-secondary" :disabled="game.blocked || !friend.canWave" @click="send('wave')">
          {{ friend.canWave ? '放一艘祝福纸船' : '24 小时内已放过纸船' }}
        </button>
        <small>给同一位好友，纸船和灯笺每 24 小时各能送一次。</small>
      </div>
    </template>
    <template v-else-if="result">
      <p v-if="!result.items.length">{{ page === 1 ? '还没有互关好友开放池塘。等对方也开启来访，再来看看。' : '这一页的好友已经离开了。' }}</p>
      <div v-else class="friends">
        <button v-for="f in result.items" :key="f.id" type="button" @click="visit(f.id)">
          <PondArt :name="f.placed || 'letter'" />
          <span><b>{{ f.name }}</b>
            <small v-if="f.invite && f.invite.expiresAt > now" class="lamp">收到{{ lamps[f.invite.color] }} · 待回应</small>
            <small v-else-if="f.wave && f.wave.expiresAt > now">纸船 · {{ greetings[f.wave.wish] }}</small>
            <small v-else>{{ f.placed ? lamps[f.placed] + '亮着' : '去串门' }}</small>
          </span>
          <PetIcon name="chevron" />
        </button>
      </div>
      <div v-if="result.more || page > 1" class="town-row">
        <button class="town-secondary" type="button" :disabled="page === 1" @click="turn(-1)">上一页</button>
        <small>第 {{ page }} 页</small>
        <button class="town-secondary" type="button" :disabled="!result.more" @click="turn(1)">下一页</button>
      </div>
    </template>
    <div v-if="!target" class="town-col pond-foot town-line">
      <small>只向同样开启来访的互关好友展示。{{ ready ? '点好友名字，送去一盏灯。' : '点好友名字，查看来信或放纸船。' }}</small>
      <button type="button" class="town-secondary" :disabled="game.blocked" @click="visits(false)">关闭好友来访</button>
    </div>
  </template>
</template>

<style scoped>
.friends button {
  display: grid; grid-template-columns: 46px minmax(0, 1fr) 22px; gap: 10px; text-align: left;
  align-items: center; padding: 7px 0; width: 100%; border-bottom: 1px dashed var(--town-line);
}
.friends button:hover, .friends .lamp { color: var(--town-green); }
.friends b, .friends small { display: block; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.town-link { min-height: 40px; }
.mailbox { margin-block: -6px; font-size: 14px; }
.mailbox svg { width: 16px; height: 16px; }
.town-picks button { min-height: 44px; justify-content: center; }
</style>
