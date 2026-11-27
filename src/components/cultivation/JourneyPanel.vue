<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDateTime } from '@/utils/time'
import { mountAssets } from '@/utils/mounts'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; garden?: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const region = ref(props.player.world.region), route = ref('foot'), peer = ref('')
const journal = computed(() => props.player.journey), guide = computed(() => props.catalog.journey)
const mapName = (id: number) => props.catalog.world.regions.find(i => i.id === id)?.name
const routeName = (id: string) => guide.value.routes.find(i => i.id === id)?.name
const knownDye = (id: string) => props.player.gear.owned.some(i => i.id === id)
const seedName = (region: number) => guide.value.seeds.find(i => i.region === region)?.name
function available(id: string) {
  return id === 'foot' || (id === 'pet' && props.player.world.fusion.pet) || (id === 'cart' && props.player.world.fusion.garage)
}
</script>
<template>
  <details v-if="garden" class="cult-panel"><summary>洞府灵圃与染坊</summary>
    <p>到种源所在地图采种，带回洞府种下。每次培育一株，{{ guide.growHours }} 小时后可收取永久染方。</p>
    <p v-if="journal.plot">{{ seedName(journal.plot.region) }} · {{ formatDateTime(journal.plot.readyAt) }} 成熟
      <button :disabled="locked || player.serverNow<journal.plot.readyAt" @click="emit('command',{action:'garden-harvest'})">收取染方</button></p>
    <ul class="cult-list"><li v-for="s in guide.seeds" :key="s.region">
      <div>{{ s.name }}<small>{{ mapName(s.region) }} · {{ catalog.gear.items.find(i=>i.id===s.dye)?.name }}</small></div>
      <button v-if="journal.seeds.includes(s.region)" :disabled="locked || !!journal.plot" @click="emit('command',{action:'garden-plant',region:s.region})">种下{{ s.name }}</button>
      <span v-else>{{ knownDye(s.dye) ? '已掌握染方' : journal.plot?.region===s.region ? '培育中' : '在地图采集' }}</span>
    </li></ul>
  </details>
  <div v-else class="cult-split">
    <section class="cult-panel"><h2>山海驿站</h2>
      <form aria-label="选择驿站路线" @submit.prevent="emit('command',{action:'trip-go',region,route})">
        <label>目的地<select v-model="region" name="region"><option v-for="r in catalog.world.regions.filter(r=>r.id<=player.realm)" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
        <fieldset class="cult-choices"><legend>同行路线</legend>
          <label v-for="r in guide.routes" :key="r.id"><input v-model="route" type="radio" name="route" :value="r.id" :disabled="!available(r.id)">{{ r.name }}{{ !available(r.id) ? r.id==='pet'?'（需灵宠）':'（需车库）' : '' }}</label>
        </fieldset><p>{{ guide.routes.find(r=>r.id===route)?.description }}</p>
        <button class="cult-primary" :disabled="locked || !available(route)">独自出游</button>
      </form>
      <h3>邀请搭子</h3>
      <p v-if="journal.outgoing">已邀{{ journal.outgoing.toName }}，{{ mapName(journal.outgoing.region) }} · {{ routeName(journal.outgoing.route) }}。
        <button :disabled="locked" @click="emit('command',{action:'trip-cancel',ticket:journal.outgoing.ticket})">撤回邀请</button></p>
      <form v-else-if="journal.partners.length" @submit.prevent="emit('command',{action:'trip-invite',region,route,peer})">
        <label>同行搭子<select v-model="peer" name="peer" required><option value="">请选择搭子</option><option v-for="p in journal.partners" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
        <button :disabled="locked || !available(route) || !peer">邀请同行</button>
      </form><p v-else>有经营中的搭子时，可邀请对方结伴出游。</p>
      <ul v-if="journal.incoming.length" class="cult-list"><li v-for="invite in journal.incoming" :key="invite.ticket">
        <span>{{ invite.fromName }}邀你前往{{ mapName(invite.region) }} · {{ routeName(invite.route) }}<small>有效至 {{ formatDateTime(invite.expiresAt) }}</small></span>
        <button :disabled="locked || invite.region>player.realm" @click="emit('command',{action:'trip-accept',ticket:invite.ticket})">接受同行</button>
        <button :disabled="locked" @click="emit('command',{action:'trip-cancel',ticket:invite.ticket})">婉拒邀请</button>
      </li></ul>
    </section>
    <section class="cult-panel"><h2>同行手记</h2>
      <p v-if="!journal.pages.length">走完第一条路线，就能将画页挂入洞府。</p>
      <ul v-else class="cult-list"><li v-for="p in journal.pages" :key="p.region+'/'+p.route">
        <div><strong>{{ mapName(p.region) }} · {{ routeName(p.route) }}</strong><small>{{ p.story }}</small>
          <small v-if="p.pet">同行灵宠 · {{ p.pet }}</small><img v-if="p.mount && mountAssets[p.mount]" :src="mountAssets[p.mount]" alt="随行坐骑" width="40" height="40">
        </div>
        <button :disabled="locked" @click="emit('command',{action:'trip-frame',page:journal.framed===p.region+'/'+p.route?'':p.region+'/'+p.route})">{{ journal.framed===p.region+'/'+p.route?'收起画页':'装裱画页' }}</button>
      </li></ul>
    </section>
  </div>
</template>
