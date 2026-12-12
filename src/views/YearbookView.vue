<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePageSeo } from '@/composables/usePageSeo'
import { useAuthStore } from '@/stores/auth'
import { scheduleTime } from '@/components/yearbook/story'
import { useYearbook } from '@/components/yearbook/useYearbook'
import YearbookScene from '@/components/yearbook/YearbookScene.vue'
import YearbookStory from '@/components/yearbook/YearbookStory.vue'

usePageSeo(() => ({ title: '2026 摸鱼年报', path: '/yearbook/2026', robots: 'noindex' }))
const auth = useAuthStore()
const { status, busy, error, unknown, load, signedIn } = useYearbook()
const name = computed(() => auth.account?.userNickname || auth.account?.userName || '派友')
const opened = ref('')
const released = computed(() => status.value && status.value.serverTime >= status.value.opensAt)
const ticket = computed(() => {
  const s = status.value
  if (error.value) return ['再试一次', error.value, unknown.value ? '核对进度' : '重新读取']
  if (!s) return ['正在查收', '请稍候，正在读取你的预约状态。', '']
  switch (s.state) {
    case 'upcoming':
      return ['即将开放', scheduleTime(s.bookingAt) + ' 起可以预约。届时再来，给自己留一张船票。', '']
    case 'reserved':
      return ['已预约', '船票已为你留好。到时用同一个账号从这里打开年报。', '']
    case 'queued':
      return ['正在排队', '空闲时会自动生成。可以先去逛逛，离开页面也会保留排队进度。', '刷新进度']
    case 'ready':
      return [
        '年报已送达',
        s.asOf === s.endAt
          ? '这一年的足迹已收齐，快拆开看看吧。'
          : '统计至 ' + scheduleTime(s.asOf) + '，元旦后会自动补齐。',
        '翻开我的年报',
      ]
    case 'available':
      return released.value
        ? ['现在可以申请', '申请后会排队生成。离开页面也没关系，稍后回来就能查看进度。', '生成我的年报']
        : ['预约年报', '提前预约，我们会在开放前为你整理这一年留下的足迹。', '预约我的年报']
  }
})
function act() {
  if (!signedIn.value || busy.value) return
  if (!error.value && status.value?.state === 'ready') opened.value = auth.account!.oId
  else void load(!error.value && status.value?.state === 'available')
}
</script>
<template>
  <div class="yearbook">
    <YearbookStory
      v-if="signedIn && status?.state === 'ready' && opened === auth.account?.oId"
      :key="opened"
      :book="status"
      :name="name"
    />
    <section v-else class="boarding" aria-label="2026 摸鱼年报">
      <div class="landscape">
        <YearbookScene scene="welcome" />
        <div class="letter">
          <div class="mast">摸鱼派 <span>/</span> 2026 年度回顾</div>
          <h1>我的摸鱼年报</h1>
          <p>这一年，我们在同一片海里相遇。</p>
        </div>
      </div>
      <div class="ticket" aria-live="polite">
        <div class="route">
          <span>年度船票</span>
          <svg
            viewBox="0 0 62 23"
            width="62"
            height="23"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            aria-hidden="true"
          >
            <path d="M1 11h18m24 0h18" stroke-dasharray="3 3" />
            <path d="m23 12 3 6h11l3-6H23Zm8-10v8h7l-7-8Zm-2 3-4 5h4V5ZM22 21q3-2 6 0t6 0t6 0" />
          </svg>
          <span>2026</span>
        </div>
        <div class="ticket-heading">
          <div class="owner" v-if="signedIn">{{ name }}</div>
          <h2 :class="{ stamped: !error && status?.state === 'reserved' }">{{ ticket[0] }}</h2>
        </div>
        <p :role="error ? 'alert' : undefined">{{ ticket[1] }}</p>
        <div v-if="status && !released" class="time">
          <span>开放查看 · 北京时间</span>
          <strong>{{ scheduleTime(status.opensAt) }}</strong>
        </div>
        <button v-if="ticket[2]" type="button" class="action" :disabled="busy" @click="act">
          {{ busy ? '请稍候…' : ticket[2] }} <span aria-hidden="true">→</span>
        </button>
        <small>年报仅自己可见，分享前可选择公开内容。</small>
      </div>
    </section>
  </div>
</template>
<style scoped>
.yearbook {
  margin: clamp(16px, 6vh, 60px) auto;
  width: min(944px, 96%);
  color: #134750;
}
.boarding {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 314px;
  overflow: hidden;
  border-radius: 21px;
  box-shadow: 0 15px 42px #133f4514;
  border: 1px solid #cbdad0;
  background: #fffaf0;
}
.landscape {
  position: relative;
  min-height: 510px;
  background: #d8f2ed;
}
.letter {
  position: relative;
  pointer-events: none;
  text-align: center;
  padding: 26px 34px 0;
}
.mast {
  text-align: left;
  letter-spacing: 0.13em;
  font-size: 14px;
  font-weight: 650;
}
.mast span {
  opacity: 0.43;
  margin: 0 6px;
}
h1 {
  font:
    700 clamp(33px, 5vw, 57px) / 1.26 'Songti SC',
    STSong,
    serif;
  margin: 56px 0 13px;
  letter-spacing: 0.06em;
  color: #124c50;
}
.letter p {
  font-size: 17px;
  letter-spacing: 0.07em;
  margin: 0;
}
.ticket {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  min-width: 0;
  padding: 30px 32px;
  gap: 14px;
  border-left: 2px dashed #b5bead;
}
.ticket:before,
.ticket:after {
  content: '';
  position: absolute;
  left: -14px;
  top: -13px;
  width: 26px;
  height: 26px;
  background: var(--fp-bg, #f3f6f5);
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px #cbdad0;
}
.ticket:after {
  top: auto;
  bottom: -13px;
}
.route {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #af4e30;
  font:
    700 14px/1.4 'Songti SC',
    serif;
  letter-spacing: 0.17em;
  margin-bottom: auto;
  padding-bottom: 15px;
}
.ticket-heading {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.owner {
  font-size: 15px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ticket h2 {
  font:
    700 32px/1.3 'Songti SC',
    STSong,
    serif;
  margin: 0;
}
.ticket .stamped {
  align-self: flex-start;
  color: #b53b28;
  transform: rotate(-5deg);
  padding: 6px 16px;
  border: 3px double;
  border-radius: 7px;
  letter-spacing: 0.13em;
}
.ticket p {
  font-size: 15px;
  line-height: 1.85;
  margin: 0;
  min-height: 56px;
}
.time {
  display: grid;
  gap: 4px;
  padding: 15px 0 10px;
  border-top: 1px dashed #bbc7b9;
  font-size: 13px;
  color: #5f7168;
}
.time strong {
  font:
    700 24px/1.4 'Songti SC',
    serif;
  color: #144c4f;
}
.action {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: #fff;
  background: #11645c;
  padding: 14px 18px;
  border: 0;
  border-radius: 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
}
.action:hover {
  background: #0a4943;
}
.action:disabled {
  opacity: 0.65;
  cursor: wait;
}
.ticket small {
  font-size: 12px;
  color: #62736e;
  line-height: 1.6;
  margin-top: auto;
  padding-top: 12px;
}
@media (max-width: 740px) {
  .yearbook {
    margin: 12px auto;
    width: min(100%, 520px);
  }
  .boarding {
    grid-template-columns: 1fr;
  }
  .landscape {
    min-height: clamp(310px, 70vw, 390px);
  }
  .letter {
    padding: 20px 14px 0;
  }
  .mast {
    font-size: 12px;
  }
  h1 {
    margin: 26px 0 6px;
  }
  .letter p {
    font-size: 13px;
    letter-spacing: 0;
  }
  .ticket {
    border: 0;
    border-top: 2px dashed #b5bead;
    padding: 18px 24px;
    gap: 8px;
  }
  .ticket:before {
    left: -13px;
  }
  .ticket:after {
    top: -13px;
    left: auto;
    right: -13px;
  }
  .route {
    margin: 0;
    padding-bottom: 4px;
  }
  .ticket-heading {
    flex-direction: row-reverse;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
  }
  .ticket h2 {
    flex-shrink: 0;
    font-size: 26px;
  }
  .ticket p {
    font-size: 14px;
    min-height: 0;
  }
  .time {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    padding: 9px 0;
    font-size: 11px;
  }
  .time strong {
    font-size: 17px;
  }
  .action {
    padding: 11px 18px;
  }
  .ticket small {
    padding: 0;
  }
}
</style>
