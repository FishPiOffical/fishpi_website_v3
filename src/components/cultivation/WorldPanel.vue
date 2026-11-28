<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import type { PetPracticeVisit } from '@/components/pets/petNavigation'
import RegionExplore from './RegionExplore.vue'
import CultivationLook from './CultivationLook.vue'
import MaterialCost from './MaterialCost.vue'
import MaterialIcon from './MaterialIcon.vue'
import RegionLoot from './RegionLoot.vue'
import RegionDrops from './RegionDrops.vue'
import { materialDescription } from './materialDescription'
import PetBattleHelp from './PetBattleHelp.vue'
import PetHomeGrowth from './PetHomeGrowth.vue'
import CultivationTerrain from './CultivationTerrain.vue'
import { faceDescription, outfitDye, playerLookFromGear, wornOutfit } from './paperDoll'
import { dyeColor } from './itemArt'
import { formatDateTime } from '@/utils/time'

const props = defineProps<{
  player: CultivationState; catalog: CultivationCatalog; mode: '大地图' | '宗门'; locked: boolean
  practiceVisit?: PetPracticeVisit
  initialRegion?: number; initialPath?: 'footprints' | 'scent'; initialSection?: 'explore' | 'boss' | 'resources'
}>()
const guildPattern = '[\\p{Script=Han}A-Za-z0-9·]{2,12}'
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-trip': [region: number, route: string] }>()
const world = computed(() => props.player.world)
const playerLook = computed(() => playerLookFromGear(props.player.gear))
const playerDye = computed(() => dyeColor(props.catalog, outfitDye(props.catalog, wornOutfit(playerLook.value), props.player.gear.equipped.dye)))
const region = computed(() => props.catalog.world.regions.find(r => r.id === world.value.region))
const inspecting = ref(false)
const selectedTile = ref<{ x: number; y: number } | null>(null)
const visitorsAtTile = computed(() => {
  const tile = selectedTile.value
  return tile ? world.value.nearby.filter(p => p.x === tile.x && p.y === tile.y) : []
})

function setInspection(active: boolean) {
  if (active) section.value = 'terrain'
  inspecting.value = active
  if (!active) selectedTile.value = null
}
function inspectTile(x: number, y: number) {
  if (inspecting.value) {
    section.value = 'terrain'
    selectedTile.value = { x, y }
  }
}
watch([() => props.mode, () => world.value.region], () => setInspection(false))
const boss = computed(() => world.value.monsters.find(m => m.target === 'elite'))
const resting = computed(() => props.player.hp <= 0 || props.player.serverNow < world.value.nextAttackAt)
const canFeedBoss = computed(() => props.player.expedition?.path === 'scent'
  && !!world.value.companion && props.player.expedition.companion?.id === world.value.companion.id)
const itemName = (id: string) => props.catalog.gear.items.find(i => i.id === id)?.name
const guildName = ref(''), themeId = ref(0), joinId = ref('')
const destination = ref(props.catalog.world.regions.find(r => r.id === props.initialRegion)?.id ?? world.value.region)
const previewRegion = computed(() => props.catalog.world.regions.find(r => r.id === destination.value))
const regionPicker = ref<HTMLSelectElement | null>(null)
const mapTools = [['terrain', '地形'], ['explore', '历练'], ['boss', '首领'], ['resources', '物产'], ['reports', '战报']] as const
type MapSection = typeof mapTools[number][0]
const section = ref<MapSection>('terrain')
const resourcesHeading = ref<HTMLElement | null>(null)
async function showResources() {
  section.value = 'resources'
  await nextTick()
  resourcesHeading.value?.focus()
}
const guildSection = ref<'home' | 'create' | 'collection'>('home')
watch(() => world.value.guild?.id, () => { guildSection.value = 'home' })

async function openInitialSection() {
  if (props.mode !== '大地图' || props.practiceVisit) return
  const area = props.catalog.world.regions.find(r => r.id === props.initialRegion)
  if (area) destination.value = area.id
  const target = props.initialSection ?? (props.initialPath ? 'explore' : 'terrain')
  section.value = target
  await nextTick()
  if (section.value !== target || props.practiceVisit) return
  if (target === 'boss') focusBoss()
  else if (area) regionPicker.value?.focus({ preventScroll: true })
}
onMounted(openInitialSection)
watch([() => props.mode, () => props.initialRegion, () => props.initialPath, () => props.initialSection], openInitialSection)
const exploreForm = ref<InstanceType<typeof RegionExplore> | null>(null)
const bossHeading = ref<HTMLElement | null>(null)
const visitNotice = ref<HTMLElement | null>(null)
const noBossNotice = ref<HTMLElement | null>(null)
const visitMatches = computed(() => !!props.practiceVisit && props.practiceVisit.petId === world.value.companion?.id)
const bossRewardsFull = computed(() => world.value.daily.elite >= props.catalog.world.limits.elite)
const bossNeedsPet = computed(() => visitMatches.value && props.practiceVisit?.source === 'boss' && !boss.value?.hits
  && !bossRewardsFull.value && !!props.player.expedition?.startedAt && !canFeedBoss.value && selectedMode.value === 'reward')
async function focusCompanion() {
  section.value = 'explore'
  await nextTick()
  exploreForm.value?.focusCompanion()
}
async function openBoss() {
  section.value = 'boss'
  await nextTick()
  focusBoss()
}
function focusBoss() {
  const target = bossHeading.value ?? noBossNotice.value
  target?.focus({ preventScroll: true })
  target?.scrollIntoView?.({ block: 'nearest' })
}
let appliedVisit: PetPracticeVisit | undefined
watch([() => props.practiceVisit, () => props.locked, () => props.mode], async ([visit, locked, mode]) => {
  if (!visit || mode !== '大地图') { appliedVisit = undefined; return }
  if (locked || visit === appliedVisit) return
  destination.value = world.value.region
  section.value = visit.source === 'boss' ? 'boss' : 'explore'
  await nextTick()
  if (props.practiceVisit !== visit || props.mode !== '大地图' || props.locked || appliedVisit === visit) return
  appliedVisit = visit
  if (visitMatches.value && visit.source === 'encounter') exploreForm.value?.focusCompanion()
  else if (visitMatches.value && visit.source === 'boss') focusBoss()
  else {
    visitNotice.value?.focus({ preventScroll: true })
    visitNotice.value?.scrollIntoView?.({ block: 'center' })
  }
}, { immediate: true, flush: 'post' })
const previewSeed = computed(() => props.catalog.journey.seeds.find(s => s.region === destination.value))
const gatherStatus = computed(() => {
  const flower = previewSeed.value
  if (!flower) return ''
  if (props.player.gear.owned.some(i => i.id === flower.dye)) return '已掌握染方'
  if (props.player.journey.plot?.region === flower.region) return '已在洞府种下'
  if (props.player.journey.seeds.includes(flower.region)) return '已采种，可回洞府种下'
  return ''
})
const selectedMode = ref<'reward' | 'assist'>('reward'), feed = ref(false), craftRealm = ref(props.player.realm)
watch([() => world.value.region, () => boss.value?.generation], () => {
  selectedMode.value = 'reward'
  feed.value = false
})
watch([() => world.value.companion?.id, () => props.player.expedition?.companion?.id], () => { feed.value = false })
watch(() => world.value.region, id => { destination.value = id })
const collectionOwned = computed(() => world.value.collection.some(item => item.realm === craftRealm.value && item.theme === world.value.guild?.theme))
const guildTheme = computed(() => props.catalog.world.themes.find(t => t.id === world.value.guild?.theme))
const tier = (id: number) => props.catalog.realms.find(r => r.id === id)
function joinBoss() {
  const m = boss.value
  if (props.locked || resting.value || bossNeedsPet.value || !m || m.autoBattle !== false || m.hp <= 0) return
  emit('command', { action: 'boss-join', region: world.value.region, generation: m.generation,
    mode: m.mode ?? selectedMode.value, feed: canFeedBoss.value && feed.value && !m.countered && props.player.food > 0 })
}
function useSeal(seal: 'attack' | 'guard') {
  const m = boss.value
  if (props.locked || !m?.autoBattle || m.charge !== 4) return
  emit('command', { action: 'attack', region: world.value.region, target: 'elite', generation: m.generation, seal })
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
  <div v-if="mode === '大地图' && region" class="world-workspace">
    <form class="cult-inline region-picker" @submit.prevent="enterRegion">
      <label>历练区域
        <select ref="regionPicker" v-model="destination">
          <option v-for="r in catalog.world.regions" :key="r.id" :value="r.id">{{ r.name }} · {{ tier(r.id)?.name }}{{ r.id > player.realm ? '（未解锁）' : '' }}</option>
        </select>
      </label>
      <button :disabled="locked || destination === region.id || destination > player.realm">进入区域</button>
    </form>
    <div class="cult-tools" role="group" aria-label="地图工具">
      <button v-for="[key, label] in mapTools" :key="key" type="button" :aria-pressed="section === key" @click="section = key">{{ label }}</button>
    </div>
    <p v-if="practiceVisit && !visitMatches" ref="visitNotice" tabindex="-1">当前同行灵宠已变更。<RouterLink to="/pets#pet-activities">返回家园查看技能</RouterLink></p>

    <div class="world-columns" :class="{ 'show-terrain': section === 'terrain' }">
      <div class="world-terrain">
        <template v-if="destination === world.region">
          <div class="map-toolbar">
            <span>当前位置（{{ world.x + 1 }}，{{ world.y + 1 }}）</span>
            <div class="map-modes" role="group" aria-label="地图操作">
              <button type="button" :aria-pressed="!inspecting" @click="setInspection(false)">地块移动</button>
              <button type="button" :aria-pressed="inspecting" @click="setInspection(true)">查看道友</button>
            </div>
          </div>
          <p class="map-hint">{{ !inspecting ? '点选地块移动。' : world.nearby.length ? '点有道友的地块查看装扮。' : '附近暂时没有其他道友。' }}</p>
          <CultivationTerrain :key="region.id" :region="region" :world="world" :locked="locked" :catalog="catalog"
            :inspect="inspecting" :selected-tile="selectedTile" :roaming="player.hunting && player.expedition?.region === region.id || boss?.autoBattle" @inspect="inspectTile"
            :look="playerLook" :dye="playerDye" @move="travel" />
        </template>
        <div v-else-if="previewRegion" class="map-preview">
          <img :src="'/images/cultivation/map-' + destination + '.webp'" width="512" height="512" alt="">
          <strong>{{ previewRegion.name }} · 区域预览</strong>
        </div>
      </div>
      <section class="world-tool">
        <template v-if="section === 'terrain'">
          <h2>{{ previewRegion?.name }}</h2>
          <div v-if="tier(destination)" class="local-materials">
            <span><MaterialIcon kind="herb" :realm="destination" /> {{ tier(destination)?.herbName }}</span>
            <span><MaterialIcon kind="beast" :realm="destination" /> {{ tier(destination)?.beastName }}</span>
            <button type="button" @click="showResources">查看掉落</button>
          </div>
          <button type="button" @click="emit('show-trip', destination, 'foot')">查看{{ previewRegion?.name }}驿站路线</button>
          <template v-if="destination === world.region">
            <section v-if="inspecting && selectedTile" class="tile-visitors" aria-label="地块道友">
              <h3 aria-live="polite">地块（{{ selectedTile.x + 1 }}，{{ selectedTile.y + 1 }}） · {{ visitorsAtTile.length }} 位道友</h3>
              <p v-if="!visitorsAtTile.length">这块地上暂时没有其他道友。</p>
              <ul v-else class="visitor-cards">
                <li v-for="(p, i) in visitorsAtTile" :key="i">
                  <strong>{{ p.name }}</strong>
                  <CultivationLook large :catalog="catalog" :outfit="p.outfit" :dye="p.dye" :paper-doll="p.paperDoll" />
                  <small v-if="p.paperDoll?.face">{{ faceDescription(p.paperDoll.face) }}</small>
                </li>
              </ul>
            </section>
            <details><summary>同图道友（{{ world.nearby.length }}）</summary>
              <p v-if="!world.nearby.length">附近暂时没有其他道友。</p>
              <ul v-else class="cult-list"><li v-for="(p, i) in world.nearby" :key="i"><details><summary>{{ p.name }}（{{ p.x + 1 }}，{{ p.y + 1 }}）</summary><CultivationLook :catalog="catalog" :outfit="p.outfit" :dye="p.dye" :paper-doll="p.paperDoll" /></details></li></ul>
            </details>
          </template>
        </template>
        <div v-show="section === 'explore'">
          <RegionExplore ref="exploreForm" v-if="previewRegion" :area="previewRegion" :player="player" :locked="locked" :specialties="catalog.petSpecialties"
            :initial-path="initialRegion === destination ? initialPath : undefined" @command="emit('command', $event)" />
          <template v-if="visitMatches && destination === world.region">
            <p v-if="practiceVisit?.source === 'encounter' && world.daily.explore >= catalog.world.limits.explore">今日奇遇奖励已领满，明天的有奖奇遇可以继续练习。</p>
            <button v-if="practiceVisit?.source === 'boss' && boss" type="button" @click="openBoss">查看{{ boss.name }}</button>
          </template>
          <details><summary>游园助力</summary>
            <ul class="cult-list"><li><RouterLink :to="{ path: '/pets', query: { region: destination } }">洞府灵宠</RouterLink><span>{{ world.companion ? '携宠历练时攻击提高 10%' : '独行也可历练' }}</span></li>
              <li><RouterLink :to="{ path: '/parking', query: { region: destination } }">车库</RouterLink><span>{{ world.fusion.garage ? '探索间隔缩至 15 分钟' : '尚无出行加成' }}</span></li>
              <li><RouterLink :to="{ path: '/partners', query: { region: destination } }">经营搭子</RouterLink><span><MaterialIcon v-if="world.fusion.partners" kind="herb" :realm="destination" />{{ world.fusion.partners ? '每次有奖探索多得 1 份灵植' : '尚无采集加成' }}</span></li></ul>
          </details>
        </div>
        <template v-if="section === 'resources'">
          <h2 ref="resourcesHeading" tabindex="-1">{{ previewRegion?.name }}物产</h2>
          <RegionDrops :catalog="catalog" :region-id="destination" />
          <div v-if="previewSeed" class="seed-gather">
            <div class="seed-info" tabindex="0" :data-item-name="previewSeed.name" :aria-description="(previewRegion ? '在' + previewRegion.name : '到产地') + '采种，回洞府灵圃培育 ' + catalog.journey.growHours + ' 小时可收取染方。'">
              <img v-if="destination >= 0 && destination < 9" :src="'/images/cultivation/seed-' + destination + '.webp'" width="36" height="36" loading="lazy" alt="">
              <div><strong>{{ previewSeed.name }}</strong><small>染方 · {{ itemName(previewSeed.dye) || previewSeed.dye }}</small></div>
            </div>
            <template v-if="destination === world.region">
              <small v-if="gatherStatus">{{ gatherStatus }}</small>
              <button v-else type="button" :disabled="locked" :aria-label="'采集' + previewSeed.name + '染种'"
                @click="emit('command', { action: 'garden-gather', region: destination })">采染种</button>
            </template>
          </div>
        </template>
        <template v-if="section === 'boss'">
          <p v-if="destination !== world.region">进入{{ previewRegion?.name }}后可查看当地首领。</p>
          <section v-else-if="boss" aria-labelledby="cultivation-boss">
            <div class="encounter-enemy">
              <img :src="'/images/cultivation/monster-' + region.id + '-elite.webp'" width="84" height="84" loading="lazy" alt="">
              <div><h3 ref="bossHeading" id="cultivation-boss" tabindex="-1">{{ boss.name }}</h3>
                <small v-if="boss.hp">区域首领 · 地块（{{ boss.x + 1 }}，{{ boss.y + 1 }}） · 气血 {{ boss.hp }} / {{ boss.maxHp }}</small>
                <small v-else>再次现身于 {{ formatDateTime(boss.respawnAt) }}</small>
                <progress :value="boss.hp" :max="boss.maxHp" :aria-label="boss.name + '气血'"></progress></div>
            </div>
            <template v-if="visitMatches && practiceVisit?.source === 'boss' && boss.hp > 0">
              <p v-if="boss.hits">本场按首次出手时的同行灵宠结算。</p>
              <p v-else-if="bossNeedsPet">{{ player.expedition?.path === 'footprints' ? '当前路线是独行。' : '当前路线携带的是另一只灵宠。' }}先确认携宠路线，再按贡献领奖，{{ world.companion?.name }}就能随你练习。
                <button type="button" @click="focusCompanion">设置携宠历练</button></p>
            </template>
            <PetBattleHelp v-if="boss.petReport" :report="boss.petReport" :realm="tier(region.id)" />
            <template v-if="boss.hp > 0 && boss.autoBattle !== undefined">
              <p v-if="boss.mode">本场已选{{ boss.mode === 'reward' ? '领奖' : '帮道友打' }}。</p>
              <fieldset v-else class="cult-choices"><legend>本场首领奖励</legend>
                <label><input v-model="selectedMode" type="radio" name="boss-loot" value="reward">按贡献领奖</label>
                <label><input v-model="selectedMode" type="radio" name="boss-loot" value="assist">帮道友打（放弃本场奖励）</label>
              </fieldset>
              <small v-if="bossRewardsFull">今日首领奖励已领完，仍可参战。<template v-if="visitMatches && practiceVisit?.source === 'boss'">明天可继续练习。</template></small>
              <p v-if="boss.fed"><MaterialIcon kind="food" />灵宠已进食，本场首次反击已减伤。</p>
              <label v-else-if="canFeedBoss && !boss.countered && !boss.autoBattle" class="cult-check"><input v-model="feed" type="checkbox" :disabled="locked || !player.food"><span><MaterialIcon kind="food" />首次被反击时喂一份兽粮，减伤 25%（持有 {{ player.food }} 份）</span></label>
              <template v-if="boss.autoBattle">
                <p>正在自动迎战，已出招 {{ boss.hits }} 次、遭反击 {{ boss.counters }} 次。离开地图后仍会出招。</p>
                <p v-if="boss.technique">本场战技 · {{ itemName(boss.technique) }}<span v-if="boss.technique === 'tide-seal'"> · 蓄力 {{ boss.charge }}/4</span></p>
                <div v-if="boss.technique === 'tide-seal' && boss.charge === 4" class="cult-actions">
                  <button :disabled="locked || !!boss.queuedSeal" @click="useSeal('attack')">放印出击</button>
                  <button :disabled="locked || !!boss.queuedSeal" @click="useSeal('guard')">结印护身</button>
                </div>
                <small v-if="boss.queuedSeal">下一击将{{ boss.queuedSeal === 'attack' ? '放印出击' : '结印护身' }}。</small>
                <button :disabled="locked" @click="emit('command', { action: 'boss-leave' })">撤离首领战</button>
              </template>
              <template v-else>
                <p v-if="resting">正在调息，{{ formatDateTime(world.nextAttackAt) }} 可再次迎战。</p>
                <button type="button" class="cult-primary" :disabled="locked || resting || bossNeedsPet" @click="joinBoss">前往迎战</button>
              </template>
            </template>
          </section>
          <p v-else ref="noBossNotice" tabindex="-1">本图暂无首领可迎战。</p>
        </template>
        <template v-if="section === 'reports'">
          <h2>历练战报</h2>
          <p v-if="player.expedition">有效历练 {{ Math.floor(player.expedition.elapsedMs / 3600000) }} 小时 {{ Math.floor(player.expedition.elapsedMs / 60000) % 60 }} 分钟</p>
          <p>今日领奖（{{ world.daily.date }}，北京时间）<br>
            普通魔兽 {{ world.daily.normal }}/{{ catalog.world.limits.normal }} · 精英 {{ world.daily.elite }}/{{ catalog.world.limits.elite }} · 探索 {{ world.daily.explore }}/{{ catalog.world.limits.explore }}</p>
          <details v-if="player.expedition"><summary>历练见闻（遇怪 {{ player.expedition.battles }} 次，奇遇 {{ player.expedition.encounters }} 次）</summary>
            <p v-if="!player.expedition.recent.length">还没有历练见闻。</p>
            <ol v-else class="cult-list"><li v-for="entry in [...player.expedition.recent].reverse()" :key="entry.at + '/' + entry.kind">
                <div><small>{{ catalog.world.regions.find(r => r.id === entry.region)?.name }} · {{ entry.kind === 'battle' ? '遇怪' : '奇遇' }} · {{ formatDateTime(entry.at) }}</small>
                  {{ entry.message }}<small>{{ entry.rewarded ? '已结算奖励' : '未领取奖励' }}</small>
                  <PetBattleHelp v-if="entry.petReport" :report="entry.petReport" :realm="tier(entry.region)" />
                  <PetHomeGrowth v-if="entry.rewarded && entry.homeGrowth" :receipt="entry.homeGrowth" />
                  <small v-if="entry.reward"><RegionLoot :catalog="catalog" :region-id="entry.region" :source="entry.message" :reward="entry.reward" /></small></div>
              </li></ol>
          </details>
          <details v-if="world.bossReports?.length"><summary>近期首领战报</summary>
            <ol class="cult-list"><li v-for="battle in [...world.bossReports].reverse()" :key="battle.region + '/' + battle.generation">
                <div><strong>{{ catalog.world.regions.find(r => r.id === battle.region)?.eliteName }} · {{ battle.outcome === 'victory' ? '首领已击败' : '力竭退场' }}</strong>
                  <small>{{ formatDateTime(battle.at) }} · {{ battle.rewarded ? '已结算奖励' : '未领取奖励' }}</small>
                  <PetBattleHelp v-if="battle.petReport" :report="battle.petReport" :realm="tier(battle.region)" />
                  <PetHomeGrowth v-if="battle.rewarded && battle.homeGrowth" :receipt="battle.homeGrowth" />
                </div>
              </li></ol>
          </details>
          <details v-if="world.recent.length"><summary>近期历练收获</summary>
            <ul class="cult-list"><li v-for="(event, i) in [...world.recent].reverse()" :key="i">
                <div>{{ event.event }}<small>{{ tier(event.realm)?.name }}阶 · <RegionLoot :catalog="catalog" :region-id="event.realm" :source="event.event" :reward="event" /></small>
                  <PetHomeGrowth v-if="event.homeGrowth" :receipt="event.homeGrowth" />
                  <small v-if="event.legacyMain" tabindex="0" data-item-name="旧主材" :aria-description="materialDescription(catalog, 'legacy', event.realm)"><MaterialIcon kind="legacy" />旧主材 × {{ event.legacyMain }}</small>
                </div>
              </li></ul>
          </details>
        </template>
      </section>
    </div>
  </div>
  <div v-else-if="mode === '宗门'" class="guild-workspace">
    <div class="cult-tools" role="group" aria-label="宗门事务">
      <button type="button" :aria-pressed="guildSection === 'home'" @click="guildSection = 'home'">{{ world.guild ? '宗门丹坊' : '加入宗门' }}</button>
      <button v-if="!world.guild" type="button" :aria-pressed="guildSection === 'create'" @click="guildSection = 'create'">创建宗门</button>
      <button type="button" :aria-pressed="guildSection === 'collection'" @click="guildSection = 'collection'">我的收藏</button>
    </div>
    <section v-if="guildSection === 'home'" class="guild-pane">
      <h2 v-if="world.guild">{{ world.guild.name }}</h2>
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
        <form class="cult-inline" @submit.prevent="emit('command', { action: 'guild-join', guildId: joinId.trim() })"><label>宗门号<input v-model="joinId" inputmode="numeric" pattern="[0-9]+" required></label><button :disabled="locked || !joinId.trim()">按号加入</button></form>
        <ul class="cult-list"><li v-for="g in world.guilds" :key="g.id"><span>{{ g.name }} · {{ g.members }} 人</span><button :disabled="locked" @click="emit('command', { action: 'guild-join', guildId: g.id })">加入</button></li></ul>
      </template>
    </section>
    <section v-else-if="guildSection === 'create'" class="guild-pane">
      <form @submit.prevent="emit('command', { action: 'guild-create', name: guildName.trim(), theme: themeId })">
        <label>宗门名（2 至 12 个汉字、英文字母、数字或 ·）<input v-model="guildName" required minlength="2" maxlength="24" :pattern="guildPattern"></label>
        <label>丹坊主题<select v-model="themeId"><option v-for="t in catalog.world.themes" :key="t.id" :value="t.id">{{ t.name }} · {{ t.recipe }}</option></select></label>
        <div v-if="catalog.world.themes.some(t => t.id === themeId)" class="guild-recipe"><img :src="'/images/cultivation/guild-' + themeId + '.webp'" width="72" height="72" loading="lazy" alt=""><strong>{{ catalog.world.themes.find(t => t.id === themeId)?.recipe }}</strong></div>
        <button :disabled="locked || !guildName.trim()">创建</button>
      </form>
    </section>
    <section v-else class="guild-pane"><h2>我的宗门收藏</h2>
      <p v-if="!world.collection.length">还没有炼制过宗门收藏。</p>
      <ul v-else class="cult-list"><li v-for="c in world.collection" :key="c.realm + '-' + c.theme"><span class="guild-item"><img :src="'/images/cultivation/guild-' + c.theme + '.webp'" width="48" height="48" loading="lazy" alt="">{{ catalog.realms.find(r => r.id === c.realm)?.name }}阶 · {{ c.name }}</span></li></ul>
    </section>
  </div>
</template>
<style scoped>
.world-columns { display: grid; grid-template-columns: minmax(14rem, .95fr) minmax(0, 1fr); gap: clamp(.85rem, 2.4vw, 1.7rem); align-items: start; }
.world-terrain { width: min(100%, 44dvh, 28rem); justify-self: center; }
.world-tool, .guild-pane { min-width: 0; overflow-wrap: anywhere; }
.world-tool h2, .guild-pane h2 { margin-block: .25rem .5rem; }
.world-tool :deep(.cult-choices) { margin-top: 0; }
.world-workspace .region-picker { margin-block: 0 .6rem; }
.world-workspace .region-picker label, .guild-pane .cult-inline label { display: flex; gap: .55rem; align-items: center; margin: 0; }
.world-workspace .region-picker select { min-width: 0; }
.world-workspace .cult-tools, .guild-workspace .cult-tools { margin-block-end: 1rem; }
.guild-pane { max-width: 42rem; }
.guild-pane .cult-inline { justify-content: flex-start; }
.map-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .25rem .65rem; }
.map-toolbar > span { font-size: .87rem; }
.map-modes { display: inline-flex; align-items: stretch; border: 1px solid var(--cult-jade); border-radius: .35rem; overflow: hidden; }
.map-modes button { min-height: 44px; margin: 0; padding: .4rem .75rem; border: 0; border-radius: 0; background: var(--fp-card); color: var(--fp-text); }
.map-modes button[aria-pressed=true] { background: var(--cult-jade); color: var(--cult-paper); font-weight: 700; }
.map-modes button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
.world-terrain .map-hint { margin: .3rem 0 .5rem; font-size: .85rem; }
.tile-visitors { margin-block: .6rem 1rem; padding: .75rem; border: 1px solid var(--fp-border); border-radius: .4rem; background: var(--fp-surface-subtle); }
.tile-visitors h3 { margin: 0; font-size: 1rem; }
.visitor-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr)); align-items: start; gap: .6rem; list-style: none; padding: 0; margin: .65rem 0 0; }
.visitor-cards li { min-width: 0; display: grid; justify-items: center; gap: .2rem; padding: .55rem; border-radius: .3rem; background: var(--fp-card); text-align: center; overflow-wrap: anywhere; }
.visitor-cards :deep(.dress-art), .visitor-cards :deep(.cult-avatar) { width: 96px; }
.visitor-cards :deep(.cult-avatar) { height: 96px; }
.visitor-cards :deep(.dress-name), .visitor-cards small { font-size: .8rem; line-height: 1.45; }
.seed-gather, .guild-recipe, .guild-item, .encounter-enemy, .map-preview { display: flex; gap: .8rem; align-items: center; }
.local-materials { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .8rem; margin: .5rem 0 .8rem; }
.local-materials > span { display: inline-flex; align-items: center; gap: .2rem; }
.local-materials button { color: var(--cult-jade); background: transparent; border: 0; text-decoration: underline; text-underline-offset: .2em; }
.seed-gather { gap: .45rem; padding-block: .6rem; border-block-start: 1px solid var(--cult-line); }
.seed-info { display: flex; align-items: center; gap: .45rem; flex: 1; min-width: 0; }
.seed-gather small { margin: 0; color: var(--cult-reading); }
.seed-gather > small { max-width: 10em; text-align: end; }
.seed-gather button { flex: none; }
@media (pointer: coarse) {
  .seed-gather button, .local-materials button { min-height: 44px; }
}
.guild-recipe, .encounter-enemy { padding-block: .75rem; }
.guild-recipe img, .guild-item img, .encounter-enemy img, .seed-gather img { object-fit: contain; flex: none; }
.map-preview { position: relative; }
.map-preview img { width: 100%; height: auto; border-radius: .45rem; }
.map-preview strong { position: absolute; bottom: .6rem; left: .6rem; background: var(--cult-paper); color: var(--cult-ink); border-radius: .3rem; padding: .25rem .5rem; }
@media (max-width: 700px) {
  .world-columns { display: block; }
  .world-columns:not(.show-terrain) > .world-terrain { display: none; }
  .world-terrain { width: min(100%, max(14rem, 42dvh)); margin-inline: auto; }
  .world-workspace .region-picker { flex-wrap: nowrap; }
  .world-workspace .region-picker label { flex: 1; min-width: 0; font-size: .88rem; }
  .world-workspace .region-picker button { flex: none; }
  .world-workspace .region-picker select { flex: 1; width: 0; min-width: 6.5em; }
  .world-workspace .map-toolbar { gap: .3rem; }
}
</style>
