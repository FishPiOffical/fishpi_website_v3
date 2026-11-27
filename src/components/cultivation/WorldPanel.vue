<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import RegionExplore from './RegionExplore.vue'
import CultivationLook from './CultivationLook.vue'
import MaterialCost from './MaterialCost.vue'
import RegionDrops from './RegionDrops.vue'

const props = defineProps<{
  player: CultivationState; catalog: CultivationCatalog; mode: '大地图' | '宗门'; locked: boolean
  initialRegion?: number; initialPath?: 'footprints' | 'scent'
}>()
const guildPattern = '[\\p{Script=Han}A-Za-z0-9·]{2,12}'
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-trip': [region: number, route: string] }>()
const world = computed(() => props.player.world)
const region = computed(() => props.catalog.world.regions.find(r => r.id === world.value.region))
const regionalEncounters = computed(() => world.value.encounterJournal !== undefined && region.value?.encounter !== undefined)
const localPages = computed(() => {
  if (regionalEncounters.value) return world.value.encounterJournal?.filter(page => page.region === world.value.region)
  if (world.value.region === 0) return world.value.groveJournal
})
const exploreLocked = computed(() => props.locked || world.value.daily.explore >= props.catalog.world.limits.explore
  || props.player.serverNow < world.value.nextExploreAt)
const tiles = computed(() => {
  const area = region.value
  if (!area) return []
  return Array.from({ length: area.width * area.height }, (_, i) => {
    const x = i % area.width, y = Math.floor(i / area.width)
    const here = x === world.value.x && y === world.value.y
    const monster = world.value.monsters.find(m => m.x === x && m.y === y)
    const others = world.value.nearby.filter(p => p.x === x && p.y === y)
    return { x, y, here, monster, others }
  })
})
const activeMonsters = computed(() => world.value.monsters.filter(m => m.x === world.value.x && m.y === world.value.y))
const seed = computed(() => props.catalog.journey.seeds.find(s => s.region === world.value.region))
const itemName = (id: string) => props.catalog.gear.items.find(i => i.id === id)?.name
const guildName = ref(''), themeId = ref(0), joinId = ref('')
const destination = ref(props.catalog.world.regions.find(r => r.id === props.initialRegion)?.id ?? world.value.region)
const previewRegion = computed(() => props.catalog.world.regions.find(r => r.id === destination.value))
const regionPicker = ref<HTMLSelectElement | null>(null)
onMounted(() => {
  if (props.mode === '大地图' && props.initialRegion === destination.value) {
    regionPicker.value?.focus({ preventScroll: true })
    regionPicker.value?.scrollIntoView({ block: 'center' })
  }
})
const previewSeed = computed(() => props.catalog.journey.seeds.find(s => s.region === destination.value))
const gatherStatus = computed(() => {
  const flower = seed.value
  if (!flower) return ''
  if (props.player.gear.owned.some(i => i.id === flower.dye)) return '已掌握染方'
  if (props.player.journey.plot?.region === flower.region) return '已在洞府种下'
  if (props.player.journey.seeds.includes(flower.region)) return '已采种，可回洞府种下'
  return ''
})
const selectedMode = ref<'reward' | 'assist'>('reward'), feed = ref(false), craftRealm = ref(props.player.realm)
watch(() => [world.value.region, ...activeMonsters.value.map(m => m.target + m.generation)].join('/'), () => {
  selectedMode.value = 'reward'
  feed.value = false
})
watch(() => world.value.region, id => { destination.value = id })
const collectionOwned = computed(() => world.value.collection.some(item => item.realm === craftRealm.value && item.theme === world.value.guild?.theme))
const guildTheme = computed(() => props.catalog.world.themes.find(t => t.id === world.value.guild?.theme))
const tier = (id: number) => props.catalog.realms.find(r => r.id === id)
function attack(m: CultivationState['world']['monsters'][number], seal?: 'attack' | 'guard') {
  emit('command', { action: 'attack', region: world.value.region, target: m.target, generation: m.generation,
    ...(seal ? {seal} : {}), mode: m.mode ?? selectedMode.value, feed: feed.value && !m.countered && world.value.fusion.pet && props.player.food > 0 })
}
function travel(x: number, y: number, region = world.value.region) {
  emit('command', { action: 'travel', x, y, region })
}
function enterRegion() {
  const target = props.catalog.world.regions.find(r => r.id === destination.value)
  if (props.locked || !target || target.id > props.player.realm || target.id === world.value.region) return
  travel(Math.floor(target.width / 2), Math.floor(target.height / 2), target.id)
}
</script>
<template>
  <div v-if="mode === '大地图' && region" class="cult-split">
    <section class="cult-panel">
      <h2>{{ region.name }}</h2>
      <form class="cult-inline" @submit.prevent="enterRegion"><label>历练区域<select ref="regionPicker" v-model="destination">
        <option v-for="r in catalog.world.regions" :key="r.id" :value="r.id">{{ r.name }} · {{ tier(r.id)?.name }}{{ r.id > player.realm ? '（未解锁）' : '' }}</option>
      </select></label><button :disabled="locked || destination === region.id || destination > player.realm">进入区域</button></form>
      <div v-if="previewRegion && destination !== world.region" class="map-preview">
        <img :src="'/images/cultivation/map-' + destination + '.webp'" width="256" height="256" alt="">
        <div><strong>{{ previewRegion.name }}</strong><small>{{ tier(destination)?.name }}解锁 · 区域预览</small></div>
      </div>
      <RegionDrops :catalog="catalog" :region-id="destination" />
      <button type="button" @click="emit('show-trip', destination, 'foot')">查看{{ previewRegion?.name }}驿站路线</button>
      <p v-if="previewSeed && destination !== world.region">{{ catalog.world.regions.find(r => r.id === destination)?.name }}染种 · {{ previewSeed.name }}可培育「{{ itemName(previewSeed.dye) || previewSeed.dye }}」。</p>
      <p><strong>{{ region.name }}</strong> · 当前位置（{{ world.x + 1 }}，{{ world.y + 1 }}），点选地块移动。</p>
      <div class="terrain">
      <img class="terrain-ground" :src="'/images/cultivation/map-' + region.id + '.webp'" width="640" height="640" alt="">
      <div class="cult-map" :style="{ gridTemplateColumns: 'repeat(' + region.width + ', minmax(0, 1fr))', gridTemplateRows: 'repeat(' + region.height + ', minmax(0, 1fr))' }" role="group" :aria-label="region.name + '地图'">
        <button v-for="tile in tiles" :key="tile.x + '-' + tile.y" :class="{current: tile.here, occupied: tile.monster}"
          :aria-label="[tile.x + 1, tile.y + 1, tile.here ? '我在这里' : '', tile.monster?.name, ...tile.others.map(p => p.name)].filter(Boolean).join('，')"
          :disabled="locked || tile.here" @click="travel(tile.x, tile.y)">
          <img v-if="tile.monster && ['normal','elite'].includes(tile.monster.target)" class="terrain-marker"
            :src="'/images/cultivation/monster-' + region.id + '-' + tile.monster.target + '.webp'" width="52" height="52" alt="">
          <span v-if="tile.monster" class="beast-label">{{ tile.monster.target === 'elite' ? '精英' : '魔兽' }}</span>
          <span v-if="tile.here" class="here-label">我</span>
          <span v-if="tile.others.length" class="visitor-label">{{ tile.others.length }} 人</span>
        </button>
      </div>
      </div>
      <p>{{ region.source }}</p>
      <div v-if="seed" class="seed-gather"><img :src="'/images/cultivation/seed-' + seed.region + '.webp'" width="56" height="56" loading="lazy" alt=""><p>{{ seed.name }} · 染方「{{ itemName(seed.dye) || seed.dye }}」<span v-if="gatherStatus"> · {{ gatherStatus }}</span></p>
        <button :disabled="locked || !!gatherStatus" @click="emit('command',{action:'garden-gather',region:seed.region})">采集{{ seed.name }}染种</button>
      </div>
      <p>今日领奖（{{ world.daily.date }}，北京时间）<br>
        普通魔兽 {{ world.daily.normal }}/{{ catalog.world.limits.normal }} · 精英 {{ world.daily.elite }}/{{ catalog.world.limits.elite }} · 探索 {{ world.daily.explore }}/{{ catalog.world.limits.explore }}</p>
      <template v-if="destination !== world.region">
        <p v-if="world.encounterJournal !== undefined && previewRegion?.encounter">进入{{ previewRegion.name }}后可探索「{{ previewRegion.encounter.footprints }}」或携宠走「{{ previewRegion.encounter.scent }}」。</p>
      </template>
      <RegionExplore v-else-if="localPages !== undefined"
        :key="world.region + '/' + (world.companion?.id ?? '')" :pet="world.companion ?? null"
        :initial-path="initialRegion === world.region ? initialPath : undefined"
        :area="region" :pages="localPages" :regional="regionalEncounters" :locked="exploreLocked"
        @command="emit('command', $event)" />
      <button v-else class="cult-primary" :disabled="exploreLocked" @click="emit('command', { action: 'explore' })">探索当前地块</button>
      <small v-if="world.nextExploreAt > player.serverNow">下次探索 {{ new Date(world.nextExploreAt).toLocaleTimeString('zh-CN') }}</small>
      <template v-for="m in activeMonsters" :key="m.target">
        <div class="encounter-enemy">
          <img v-if="['normal','elite'].includes(m.target)" :src="'/images/cultivation/monster-' + region.id + '-' + m.target + '.webp'" width="84" height="84" loading="lazy" alt="">
          <div><strong>{{ m.name }}</strong><small>{{ m.target === 'elite' ? '区域精英' : '普通魔兽' }} · 气血 {{ m.hp }} / {{ m.maxHp }}</small>
            <progress :value="m.hp" :max="m.maxHp" :aria-label="m.name + '气血'"></progress></div>
        </div>
        <template v-if="m.hp > 0">
          <p v-if="m.mode">本场已选{{ m.mode === 'reward' ? '领奖' : '助战' }}。</p>
          <fieldset v-else class="cult-choices"><legend>首次出手后锁定本场选择</legend>
            <label><input v-model="selectedMode" type="radio" :name="'loot-' + m.target" value="reward">领奖</label>
            <label><input v-model="selectedMode" type="radio" :name="'loot-' + m.target" value="assist">助战（放弃本场奖励）</label>
          </fieldset>
          <small v-if="world.daily[m.target === 'elite' ? 'elite' : 'normal'] >= catalog.world.limits[m.target === 'elite' ? 'elite' : 'normal']">此类魔兽的今日领奖次数已用完，仍可助战。</small>
          <p v-if="m.fed">灵宠已进食，本场首次反击已减伤。</p>
          <label v-else-if="world.fusion.pet && !m.countered" class="cult-check"><input v-model="feed" type="checkbox" :disabled="locked || !player.food">首次被反击时喂一份兽粮，减伤 25%（持有 {{ player.food }} 份）</label>
        </template>
        <p v-if="m.mode && m.technique">本场战技 · {{ itemName(m.technique) }}（已出招 {{ m.hits }} 次、遭反击 {{ m.counters }} 次）<span v-if="m.technique==='tide-seal'"> · 蓄力 {{ m.charge }}/4</span></p>
        <div v-if="m.technique==='tide-seal' && m.charge===4 && m.hp>0" class="cult-actions">
          <button :disabled="locked || player.serverNow < world.nextAttackAt" @click="attack(m,'attack')">放印出击</button>
          <button :disabled="locked || player.serverNow < world.nextAttackAt" @click="attack(m,'guard')">结印护身</button>
        </div>
        <button :disabled="locked || player.serverNow < world.nextAttackAt || m.hp <= 0" @click="attack(m)">攻击{{ m.name }}</button>
        <small v-if="!m.hp">再次出现于 {{ new Date(m.respawnAt).toLocaleTimeString('zh-CN') }}</small>
      </template>
    </section>
    <section class="cult-panel">
      <h2>同图道友</h2>
      <p v-if="!world.nearby.length">附近暂时没有其他道友。</p>
      <ul v-else class="cult-list"><li v-for="(p, i) in world.nearby" :key="i"><details><summary>{{ p.name }}（{{ p.x + 1 }}，{{ p.y + 1 }}）</summary><CultivationLook :catalog="catalog" :outfit="p.outfit" :dye="p.dye" :paper-doll="p.paperDoll" /></details></li></ul>
      <details v-if="world.recent.length"><summary>近期历练收获</summary>
        <ul class="cult-list"><li v-for="(event, i) in [...world.recent].reverse()" :key="i">
          <div>{{ event.event }}<small>{{ tier(event.realm)?.name }}阶 · 灵石 {{ event.stones }}</small>
            <small v-if="event.herb">{{ tier(event.realm)?.herbName }} × {{ event.herb }}</small>
            <small v-if="event.beast">{{ tier(event.realm)?.beastName }} × {{ event.beast }}</small>
            <small v-if="event.legacyMain">旧主材 × {{ event.legacyMain }}</small><small v-if="event.food">灵宠兽粮 × {{ event.food }}</small>
            <small v-for="(count, grade) in event.catalysts" :key="grade"><template v-if="count">{{ catalog.catalysts[grade] }} × {{ count }}</template></small>
          </div>
        </li></ul>
      </details>
      <h3>游园助力</h3>
      <ul class="cult-list"><li><RouterLink :to="{ path: '/pets', query: { region: destination } }">洞府灵宠</RouterLink><span>{{ world.fusion.pet ? '攻击提高 10%' : '尚未助战' }}</span></li>
        <li><RouterLink :to="{ path: '/parking', query: { region: destination } }">车库</RouterLink><span>{{ world.fusion.garage ? '探索间隔缩至 15 分钟' : '尚无出行加成' }}</span></li>
        <li><RouterLink :to="{ path: '/partners', query: { region: destination } }">经营搭子</RouterLink><span>{{ world.fusion.partners ? '每次有奖探索多得 1 份灵植' : '尚无采集加成' }}</span></li></ul>
    </section>
  </div>
  <div v-else-if="mode === '宗门'" class="cult-split">
    <section class="cult-panel">
      <h2>{{ world.guild?.name ?? '加入宗门' }}</h2>
      <template v-if="world.guild && guildTheme">
        <p>宗门号 {{ world.guild.id }} · {{ guildTheme.name }} · {{ world.guild.members }} 名成员</p>
        <div class="guild-recipe"><img :src="'/images/cultivation/guild-' + guildTheme.id + '.webp'" width="88" height="88" alt=""><h3>{{ guildTheme.recipe }}</h3></div>
        <label>收藏境阶<select v-model="craftRealm"><option v-for="r in catalog.realms.filter(r => r.id <= player.realm)" :key="r.id" :value="r.id">{{ r.name }}</option></select></label>
        <MaterialCost :player="player" :catalog="catalog" :realm="craftRealm" :herb="guildTheme.costHerb" :beast="guildTheme.costBeast" :fee-units="guildTheme.feeUnits" v-slot="{ affordable }">
          <button class="cult-primary" :disabled="locked || collectionOwned || !affordable" @click="emit('command', { action: 'guild-craft', realm: craftRealm })">{{ collectionOwned ? '本境已收藏' : '炼制宗门收藏' }}</button>
        </MaterialCost>
        <details><summary>退出宗门</summary><button :disabled="locked" @click="emit('command', { action: 'guild-leave' })">确认退出</button></details>
      </template>
      <template v-else>
        <ul class="cult-list"><li v-for="g in world.guilds" :key="g.id"><span>{{ g.name }} · {{ g.members }} 人</span><button :disabled="locked" @click="emit('command', { action: 'guild-join', guildId: g.id })">加入</button></li></ul>
        <form class="cult-inline" @submit.prevent="emit('command', { action: 'guild-join', guildId: joinId.trim() })"><label>宗门号<input v-model="joinId" inputmode="numeric" pattern="[0-9]+" required></label><button :disabled="locked || !joinId.trim()">按号加入</button></form>
        <h3>创建宗门</h3>
        <form @submit.prevent="emit('command', { action: 'guild-create', name: guildName.trim(), theme: themeId })">
          <label>宗门名（2 至 12 个汉字、英文字母、数字或 ·）<input v-model="guildName" required minlength="2" maxlength="24" :pattern="guildPattern"></label>
          <label>丹坊主题<select v-model="themeId"><option v-for="t in catalog.world.themes" :key="t.id" :value="t.id">{{ t.name }} · {{ t.recipe }}</option></select></label>
          <div v-if="catalog.world.themes.some(t => t.id === themeId)" class="guild-recipe"><img :src="'/images/cultivation/guild-' + themeId + '.webp'" width="72" height="72" loading="lazy" alt=""><strong>{{ catalog.world.themes.find(t => t.id === themeId)?.recipe }}</strong></div>
          <button :disabled="locked || !guildName.trim()">创建</button>
        </form>
      </template>
    </section>
    <section class="cult-panel"><h2>我的宗门收藏</h2>
      <p v-if="!world.collection.length">还没有炼制过宗门收藏。</p>
      <ul v-else class="cult-list"><li v-for="c in world.collection" :key="c.realm + '-' + c.theme"><span class="guild-item"><img :src="'/images/cultivation/guild-' + c.theme + '.webp'" width="48" height="48" loading="lazy" alt="">{{ catalog.realms.find(r => r.id === c.realm)?.name }}阶 · {{ c.name }}</span></li></ul>
    </section>
  </div>
</template>
<style scoped>
.terrain { position: relative; isolation: isolate; border: 1px solid #647a68; border-radius: .65rem; overflow: hidden; background: #bacbb4; }
.terrain-ground { width: 100%; height: auto; aspect-ratio: 1; display: block; object-fit: cover; }
.terrain .cult-map { position: absolute; inset: 0; gap: 0; }
.terrain .cult-map button { position: relative; display: block; padding: 0; border-radius: 0; min-height: 0; border: 1px solid rgb(247 247 223 / 39%); background: transparent; }
.terrain .cult-map button.current { box-shadow: inset 0 0 0 2px #204d43; background: rgb(255 255 255 / 10%); }
.terrain .cult-map button:focus-visible { outline: 3px solid #102c23; outline-offset: -4px; z-index: 1; }
.terrain .cult-map button:enabled:hover { background: rgb(255 249 219 / 23%); }
.terrain-marker { position: absolute; inset: 3% 12% 15%; width: 76%; height: 82%; object-fit: contain; filter: drop-shadow(0 1px 2px #eff4df); }
.terrain .cult-map button span { position: absolute; font: 650 clamp(.62rem, 2vw, .78rem)/1.3 system-ui, sans-serif; padding: 0 .25em; border-radius: .18em; }
.here-label { inset: 3% auto auto 3%; background: #28594c; color: white; }
.visitor-label { inset: 3% 3% auto auto; background: #fffcdd; color: #28392f; }
.beast-label { inset: auto 50% 3% auto; transform: translateX(50%); white-space: nowrap; color: #fff9e5; background: #614d3e; }
.seed-gather, .guild-recipe, .guild-item, .encounter-enemy, .map-preview { display: flex; gap: .8rem; align-items: center; }
.seed-gather { flex-wrap: wrap; margin-block: .75rem; }
.seed-gather p { flex: 1 1 11rem; margin: 0; }
.guild-recipe, .encounter-enemy { padding-block: .75rem; }
.guild-recipe img, .guild-item img, .encounter-enemy img, .seed-gather img { object-fit: contain; flex: none; }
.map-preview { margin: .6rem 0; border-block: 1px solid var(--fp-border); padding-block: .55rem; }
.map-preview img { width: 5rem; height: 4rem; object-fit: cover; border-radius: .25rem; }
</style>
