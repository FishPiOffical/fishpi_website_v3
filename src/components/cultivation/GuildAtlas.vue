<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CultivationCatalog, CultivationState, GuildStudyInput } from '@/api/v3-cultivation'
import { cultivationImage } from '@/utils/cultivationImages'
import { formatDateTime } from '@/utils/time'

const props = defineProps<{ player: CultivationState; catalog: CultivationCatalog; locked: boolean }>()
const emit = defineEmits<{
  command: [input: GuildStudyInput]
  recipe: [theme: number, realm: number]
  study: [theme: number, realm: number]
}>()
const publishButton = ref<HTMLButtonElement>()
const guild = computed(() => props.player.world.guild)
const rows = computed(() => props.catalog.world.themes.map(t => {
  const study = guild.value?.study
  const open = study?.projects.some(p => p.theme === t.id && p.unlocked)
  const slots = props.catalog.realms.map(r => {
    const entry = study?.pages.find(page => page.theme === t.id && page.realm === r.id)
    const mine = props.player.world.collection.some(page => page.theme === t.id && page.realm === r.id)
    const reached = r.id <= props.player.realm
    const label = r.name + '阶' + t.recipe
    const status = entry ? (entry.author || '昔日同门') + ' 首录 · ' + formatDateTime(entry.at)
      : !open ? '客方待共建' : !reached ? '尚未收录，达到' + r.name + '后可炼' : mine ? '可从个人藏阁免费补录' : '尚未收录，点此前往丹坊'
    return { id: r.id, label, status, entry, reached, mine, canPublish: !entry && open && reached && mine }
  })
  return { ...t, open, slots, filled: slots.filter(slot => slot.entry).length }
}))
const missing = computed(() => rows.value.reduce((total, row) => total + row.slots.filter(s => s.canPublish).length, 0))
function publish() {
  if (guild.value && !props.locked && missing.value) emit('command', { action: 'guild-publish', guildId: guild.value.id })
}
</script>
<template>
  <section class="register" aria-label="九境宗谱">
    <header>
      <div>
        <h3>九境宗谱</h3>
        <small>同门共填，每页只记首位。点空位去补藏，悬停看首录人。</small>
      </div>
      <button v-if="missing" ref="publishButton" type="button" class="cult-primary" :disabled="locked" @click="publish">免费补录 {{ missing }} 页</button>
      <b v-else-if="rows.every(row => row.filled === row.slots.length)" class="seal">三方九境已集齐</b>
    </header>
    <div class="register-sheet" data-hint-group>
      <div class="folio" aria-hidden="true">
        <span></span><span v-for="tier in catalog.realms" :key="tier.id">{{ tier.name }}</span>
      </div>
      <div v-for="row in rows" :key="row.id" class="folio">
        <button type="button" class="school" @click="row.open ? emit('recipe', row.id, player.realm) : emit('study', row.id, 0)">
          {{ row.name }}<small>{{ row.open ? row.filled + ' / ' + row.slots.length : '待共建' }}</small>
        </button>
        <button v-for="slot in row.slots" :key="slot.id" type="button" class="page"
          :class="{ stamped: slot.entry, ready: slot.canPublish, closed: !row.open || !slot.reached }"
          :data-item-name="slot.label" :aria-label="slot.label + '，' + slot.status" :aria-description="slot.status"
          :aria-disabled="row.open && !slot.reached" data-dismiss-hint
          @click="slot.canPublish ? publishButton?.focus() : !row.open ? emit('study', row.id, 0) : slot.reached && emit('recipe', row.id, slot.id)">
          <img :src="cultivationImage('guild-' + row.id + '.webp')" alt="" width="50" height="50">
          <span v-if="slot.canPublish" class="seal">补</span>
        </button>
      </div>
    </div>
    <small v-if="missing">补录会将已开放丹方的旧藏拓入宗谱，原件留在个人藏阁。</small>
  </section>
</template>
<style scoped>
.register header { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; justify-content: space-between; margin: .85rem 0; }
.register h3 { margin: 0; font: 650 1.2rem var(--cult-display); }
.register-sheet { overflow-x: auto; padding: .1rem .25rem .45rem; }
.folio { display: grid; min-width: 32rem; grid-template-columns: 4.9rem repeat(9, minmax(0,1fr)); align-items: center; gap: clamp(.2rem, .7cqi, .55rem); text-align: center; font-family: var(--cult-display); padding-block: .35rem; border-bottom: 1px solid var(--cult-gilt-soft); }
.folio > span { font-size: .86rem; font-weight: 650; }
.folio .school { background: none; padding: .35rem .1rem; border: 1px solid transparent; font-size: .94rem; }
.school small { margin: .08rem 0 0; font: 400 .78rem system-ui; }
.folio .page { padding: 0; background: var(--cult-paper-deep); border: 1px dashed var(--cult-line); border-radius: 50%; aspect-ratio: 1; width: 100%; max-width: 3.5rem; margin-inline: auto; }
.page img { display: block; width: 100%; height: auto; filter: grayscale(1); opacity: .23; }
.page.closed:not(.stamped) { border-color: transparent; background: transparent; }
.page[aria-disabled=true] { cursor: help; }
.folio .stamped { border: 1px solid var(--cult-gilt); background: var(--cult-paper-elevated); box-shadow: 0 .12rem .3rem var(--cult-gilt-soft); }
.page.stamped img { filter: none; opacity: 1; }
.seal { color: var(--cult-cinnabar); padding: .1rem .35rem; border: 1px solid; border-radius: .2rem; background: var(--cult-paper); font-family: var(--cult-display); }
.page .seal { position: absolute; bottom: 0; right: -.2rem; padding: 0 .08rem; font-size: .76rem; }
.folio .ready { border-color: var(--cult-cinnabar); }
@container (max-width: 34rem) {
  .folio { min-width: 0; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: .15rem; }
  .folio > span:first-child { display: none; }
  .folio > span { font-size: clamp(.69rem, 3.15cqi, .85rem); }
  .folio .school { grid-column: 1 / -1; display: flex; gap: .5rem; padding-block: .15rem; align-items: baseline; }
  .page .seal { font-size: .65rem; }
}
</style>
