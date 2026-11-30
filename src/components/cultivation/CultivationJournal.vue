<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import { formatDate, formatDateTime, timeISO } from '@/utils/time'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; records?: boolean }>()
const references = ['九境见闻', '图录拓印', '境界总览'] as const
defineEmits<{ open: [section: '修行记录' | '九境历程' | typeof references[number]] }>()
const realm = computed(() => props.catalog.realms.find(r => r.id === props.player.realm))
const realmName = computed(() => props.player.ascended ? '飞升' : props.player.realmName || realm.value?.name || '')
const stage = computed(() => {
  if (props.player.ascended) return '飞升'
  const name = props.player.stageName
  return name.startsWith(realmName.value) ? name : [realmName.value, name].filter(Boolean).join(' · ')
})
const reachedAt = computed(() => props.player.realmHistory?.find(r => r.realm === (props.player.ascended ? 9 : props.player.realm))?.reachedAt)
const entries = computed(() => {
  const sorted = [...props.player.recent].sort((a, b) => b.at - a.at)
  return (props.records ? sorted : sorted.slice(0, 3)).map(entry => {
    const message = entry.result.message
    const date = formatDateTime(entry.at)
    const iso = timeISO(entry.at)
    return { message: typeof message === 'string' && message.trim() ? message : entry.action,
      at: entry.at, date, iso, shortDate: iso ? date.slice(5, 16) : date }
  })
})
</script>

<template>
  <div class="cult-journal" :class="{ 'journal-records': records }">
    <div class="journal-spread">
      <section v-if="!records" class="journal-realm" aria-label="当前境界">
        <img v-if="realm && realm.id >= 0 && realm.id < 9" :src="cultivationImage('map-' + realm.id + '.webp')" width="480" height="240" alt="">
        <div class="realm-caption"><span>当前境界</span>
          <button id="journal-link-九境历程" type="button" @click="$emit('open', '九境历程')">九境历程</button>
        </div>
        <h3>{{ stage }}</h3>
        <div class="journal-milestone">
          <span>{{ player.ascended ? '飞升时间' : '踏入本境' }}</span>
          <time v-if="reachedAt != null" :datetime="timeISO(reachedAt)" :title="formatDateTime(reachedAt)">{{ formatDate(reachedAt) }}</time>
          <span v-else>时间未记录</span>
        </div>
        <div v-if="!player.ascended && player.threshold > 0" class="cult-xp journal-xp">
          <label for="journal-realm-progress">本境修为 <span>{{ player.xp.toLocaleString('zh-CN') }} / {{ player.threshold.toLocaleString('zh-CN') }}</span></label>
          <progress id="journal-realm-progress" :value="player.xp" :max="player.threshold"></progress>
        </div>
      </section>

      <section class="journal-activity" aria-label="最近修行">
        <header><h3>{{ records ? '近期修行记录' : '最近修行' }}</h3>
          <button v-if="!records" id="journal-link-修行记录" type="button" @click="$emit('open', '修行记录')">全部记录</button>
        </header>
        <p v-if="!entries.length">还没有修行记录。</p>
        <ol v-else>
          <li v-for="(entry, index) in entries" :key="entry.at + '/' + index" :tabindex="records ? undefined : 0"
            :data-item-name="records ? undefined : entry.date" :aria-description="records ? undefined : entry.message">
            <time :datetime="entry.iso">{{ records ? entry.date : entry.shortDate }}</time>
            <span>{{ entry.message }}</span>
          </li>
        </ol>
      </section>
    </div>
    <template v-if="!records">
      <slot />
      <nav class="journal-references" aria-label="手记查阅">
        <button v-for="section in references" :id="'journal-link-' + section" :key="section" type="button" @click="$emit('open', section)">{{ section }}</button>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.cult-journal { container: journal / inline-size; display: grid; gap: .7rem; }
.journal-spread { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); gap: .7rem; }
.journal-realm, .journal-activity {
  min-width: 0;
  border-radius: .55rem;
  padding: .9rem 1.05rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 45%, var(--cult-line));
}
.journal-realm { position: relative; isolation: isolate; overflow: hidden; align-content: center; color: #fff9e9; background: #26473c; }
.journal-realm img, .journal-realm::after { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; }
.journal-realm img { object-fit: cover; object-position: center 40%; }
.journal-realm::after { content: ''; background: linear-gradient(100deg,#16352ee8,#16352e7a), linear-gradient(0deg,#16352ead,transparent 70%); }
.realm-caption, .journal-activity header { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.realm-caption > span, .journal-milestone, .journal-xp { font-size: .83rem; }
.realm-caption > span { color: #f9e4b4; }
.journal-realm .realm-caption button { background: #17382fc2; color: #fbf2d9; border-color: #d5dec377; }
.journal-realm h3 { color: inherit; margin: .35rem 0; font: 650 clamp(1.4rem, 2.6vw, 2.1rem)/1.16 var(--cult-display); }
.journal-milestone { display: flex; flex-wrap: wrap; gap: .35rem; }
.journal-realm time { color: inherit; font: inherit; }
.journal-xp { margin-top: .65rem; }
.journal-xp label { font-variant-numeric: tabular-nums; }
.journal-activity { border: 1px solid var(--cult-line); }
.journal-activity h3 { margin: 0; font-size: 1.15rem; }
.cult-journal button { padding: .26rem .55rem; font-size: .86rem; color: var(--cult-jade); }
.journal-activity ol { list-style: none; padding: 0; margin: .4rem 0 0; }
.journal-activity li { display: grid; grid-template-columns: auto minmax(0,1fr); align-items: baseline; gap: .75rem; padding: .36rem 0; border-bottom: 1px solid var(--cult-line); }
.journal-activity li:last-child { border: 0; }
.journal-activity time { color: var(--cult-reading); font-size: .78rem; font-variant-numeric: tabular-nums; }
.journal-activity li > span { font-size: .9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.journal-activity p { margin: .7rem 0 .25rem; color: var(--cult-reading); }
.journal-records .journal-spread { grid-template-columns: minmax(0, 1fr); }
.journal-records li > span { white-space: normal; overflow-wrap: anywhere; }
.journal-references { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .4rem; }
.cult-journal:has(.encounter-folio) > .journal-spread,
.cult-journal:has(.encounter-folio) > .journal-references { display: none; }
@container journal (max-width: 43rem) {
  .journal-spread { gap: .45rem; }
  .journal-realm, .journal-activity { padding: .65rem .75rem; }
  .journal-activity li { gap: .45rem; }
}
@container journal (max-width: 31rem) {
  .journal-spread { grid-template-columns: minmax(0,1fr); }
}
</style>
