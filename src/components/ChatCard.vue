<script lang="ts">
import { ref } from 'vue'

let audio: HTMLAudioElement | null = null
const playing = ref('')
const failedSource=ref('')
let playSequence=0,currentSource=''

function toggle(src: string) {
  if (!src) return
  const run=++playSequence
  failedSource.value=''
  if (!audio) {
    audio = new Audio()
    audio.addEventListener('ended', () => (playing.value = ''))
    audio.addEventListener('pause', () => (playing.value = ''))
    audio.addEventListener('error',()=>{playSequence++;playing.value='';failedSource.value=currentSource})
  }
  if (playing.value === src) {
    audio.pause()
    return
  }
  currentSource=src
  audio.src = src
  void audio.play().then(
    () => {if(run===playSequence)playing.value=src},
    () => {if(run===playSequence){playing.value='';failedSource.value=src}},
  )
}
</script>

<script setup lang="ts">
import { imageThumbnail } from '@/utils/avatar'
import { computed } from 'vue'
import {musicDestination} from '@/api/v3-chat-music'
import { SITE_ORIGIN } from '@/seo/site'
import ChatShareCard from './chat/ChatShareCard.vue'
import type { ChatCardData } from '@/utils/chatCard'

const props = defineProps<{ card: ChatCardData }>()

const WEATHER_NAMES: Record<string, string> = {
  CLEAR_DAY: '晴',
  CLEAR_NIGHT: '晴',
  PARTLY_CLOUDY_DAY: '多云',
  PARTLY_CLOUDY_NIGHT: '多云',
  CLOUDY: '阴',
  LIGHT_HAZE: '轻度雾霾',
  MODERATE_HAZE: '中度雾霾',
  HEAVY_HAZE: '重度雾霾',
  LIGHT_RAIN: '小雨',
  MODERATE_RAIN: '中雨',
  HEAVY_RAIN: '大雨',
  STORM_RAIN: '暴雨',
  FOG: '雾',
  LIGHT_SNOW: '小雪',
  MODERATE_SNOW: '中雪',
  HEAVY_SNOW: '大雪',
  STORM_SNOW: '暴雪',
  DUST: '浮尘',
  SAND: '沙尘',
  WIND: '大风',
}

function list(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String)
  return typeof v === 'string' && v ? v.split(',') : []
}

const music = computed(() => (props.card.msgType === 'music' ? props.card : null))
const destination=computed(()=>musicDestination(music.value?.source||''))

const weather = computed(() => {
  if (props.card.msgType !== 'weather') return null
  const c = props.card
  const dates = list(c.date)
  const codes = list(c.weatherCode)
  const max = list(c.max)
  const min = list(c.min)
  return {
    title: c.t || '天气',
    sub: c.st || '',
    days: dates.map((date, i) => {
      const code = codes[i] || ''
      const known = Object.hasOwn(WEATHER_NAMES, code)
      return {
        date,
        icon: known ? `https://fishpi.cn/images/weather/svg/${code}.svg` : '',
        name: known ? WEATHER_NAMES[code] : code,
        max: max[i] ?? '',
        min: min[i] ?? '',
      }
    }),
  }
})
</script>

<template>
  <ChatShareCard v-if="card.msgType === 'share'" :card="card" />
  <div v-else-if="music" class="card music">
    <img class="cover" :src="imageThumbnail(music.coverURL || '', 56, 56) || `${SITE_ORIGIN}/images/music/cat.gif`" alt="" />
    <div class="info">
      <div class="title" :title="music.title">{{ music.title || '未知歌曲' }}</div>
      <div v-if="music.from" class="from">{{ music.from }}</div>
      <a v-if="destination.page" class="play" :href="destination.page" target="_blank" rel="noopener noreferrer">在网易云打开</a>
      <button v-else type="button" class="play" :disabled="!destination.audio" @click="toggle(destination.audio)">
        {{ playing && playing === music.source ? '❚❚ 暂停' : '▶ 播放' }}
      </button>
      <p v-if="failedSource===music.source" role="alert">音频无法播放，请检查地址、来源限制或浏览器支持。</p>
    </div>
  </div>
  <div v-else-if="weather" class="card weather">
    <div class="head">
      <strong>{{ weather.title }}</strong>
      <span v-if="weather.sub">{{ weather.sub }}</span>
    </div>
    <ol class="days">
      <li v-for="d in weather.days" :key="d.date">
        <time class="date" :datetime="d.date" :aria-label="d.date" :title="d.date">
          <template v-if="/^\d{4}-\d{2}-\d{2}$/.test(d.date)">
            <span>{{ d.date.slice(0, 4) }}</span>
            <span>{{ d.date.slice(5) }}</span>
          </template>
          <span v-else>{{ d.date }}</span>
        </time>
        <img v-if="d.icon" :src="d.icon" alt="" />
        <span class="name">{{ d.name }}</span>
        <span class="temp">
          <b>{{ d.max }}°</b><i>{{ d.min }}°</i>
        </span>
      </li>
    </ol>
  </div>
</template>

<style scoped lang="scss">
.card {
  margin: 4px 0;
  border-radius: 8px;
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
  color: var(--fp-text);
}
.music {
  display: flex;
  gap: 10px;
  align-items: center;
  width: 260px;
  max-width: 100%;
  padding: 8px;
}
.cover {
  width: 56px;
  height: 56px;
  flex: none;
  border-radius: 6px;
  object-fit: cover;
}
.info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.title {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.from {
  font-size: 11px;
  color: var(--fp-muted);
}
.play {
  align-self: flex-start;
  margin-top: 2px;
  border: 0;
  border-radius: 999px;
  padding: 2px 10px;
  background: var(--fp-primary);
  color: #fff;
  font-size: 11px;
  cursor: pointer;
}
.play:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.weather {
  width: 300px;
  max-width: 100%;
  padding: 8px 10px;
}
.head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin-bottom: 6px;
}
.head strong {
  font-size: 15px;
}
.head span {
  font-size: 11px;
  color: var(--fp-muted);
  text-align: center;
}
.days {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.days li {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 11px;
}
.days img {
  width: 28px;
  height: 28px;
}
.date,
.name {
  max-width: 100%;
  color: var(--fp-muted);
  overflow-wrap: anywhere;
  text-align: center;
}
.date {
  display: flex;
  flex-direction: column;
}
.temp {
  display: flex;
  flex-direction: column;
  align-items: center;
  white-space: nowrap;
}
.temp b {
  font-weight: 600;
  color: #e07a5f;
}
.temp i {
  font-style: normal;
  color: #4a90d9;
}
</style>
