<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'

const props = defineProps<{ player: CultivationState; catalog: CultivationCatalog; mode: '大地图' | '宗门'; locked: boolean }>()
const guildPattern = '[\\p{Script=Han}A-Za-z0-9·]{2,12}'
const emit = defineEmits<{ command: [input: CultivationInput] }>()
const world = computed(() => props.player.world)
const region = computed(() => props.catalog.world.regions.find(r => r.id === world.value.region))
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
const guildName = ref(''), themeId = ref(0), joinId = ref(''), destination = ref(0)
watch(() => world.value.region, id => { destination.value = id }, { immediate: true })
const collectionOwned = computed(() => world.value.collection.some(item => item.realm === props.player.realm && item.theme === world.value.guild?.theme))
const materials = computed(() => props.player.materials.find(item => item.realm === props.player.realm))
const guildTheme = computed(() => props.catalog.world.themes.find(t => t.id === world.value.guild?.theme))
function travel(x: number, y: number, region = world.value.region) {
  emit('command', { action: 'travel', x, y, region })
}
function enterRegion() {
  const target = props.catalog.world.regions.find(r => r.id === destination.value)
  if (target) travel(Math.floor(target.width / 2), Math.floor(target.height / 2), target.id)
}
</script>
<template>
  <div v-if="mode === '大地图' && region" class="cult-split">
    <section class="cult-panel">
      <h2>{{ region.name }}</h2>
      <form class="cult-inline" @submit.prevent="enterRegion"><label>历练区域<select v-model="destination">
        <option v-for="r in catalog.world.regions" :key="r.id" :value="r.id" :disabled="r.id > player.realm">{{ r.name }} · {{ catalog.realms.find(realm => realm.id === r.id)?.name }}</option>
      </select></label><button :disabled="locked || destination === region.id">进入区域</button></form>
      <p>点选地块移动。当前位置（{{ world.x + 1 }}，{{ world.y + 1 }}）。</p>
      <div class="cult-map" :style="{ gridTemplateColumns: 'repeat(' + region.width + ', minmax(0, 1fr))' }" role="group" :aria-label="region.name + '地图'">
        <button v-for="tile in tiles" :key="tile.x + '-' + tile.y" :class="{current: tile.here, occupied: tile.monster}"
          :aria-label="[tile.x + 1, tile.y + 1, tile.here ? '我在这里' : '', tile.monster?.name, ...tile.others.map(p => p.name)].filter(Boolean).join('，')"
          :disabled="locked || tile.here" @click="travel(tile.x, tile.y)">
          <span v-if="tile.here">我</span><span v-if="tile.monster">{{ tile.monster.target === 'elite' ? '精英' : '魔兽' }}</span>
          <span v-if="tile.others.length">{{ tile.others.length }} 人</span>
          <span v-if="!tile.here && !tile.monster && !tile.others.length" aria-hidden="true">·</span>
        </button>
      </div>
      <p>{{ region.source }}</p>
      <button class="cult-primary" :disabled="locked || player.serverNow < world.nextExploreAt" @click="emit('command', { action: 'explore' })">探索当前地块</button>
      <small v-if="world.nextExploreAt > player.serverNow">下次探索 {{ new Date(world.nextExploreAt).toLocaleTimeString('zh-CN') }}</small>
      <template v-for="m in activeMonsters" :key="m.target">
        <p>{{ m.name }} · 气血 {{ m.hp }} / {{ m.maxHp }}</p>
        <button :disabled="locked || player.serverNow < world.nextAttackAt || m.hp <= 0" @click="emit('command', { action: 'attack', region: region.id, target: m.target, generation: m.generation })">攻击{{ m.name }}</button>
        <small v-if="!m.hp">再次出现于 {{ new Date(m.respawnAt).toLocaleTimeString('zh-CN') }}</small>
      </template>
    </section>
    <section class="cult-panel">
      <h2>同图道友</h2>
      <p v-if="!world.nearby.length">附近暂时没有其他道友。</p>
      <ul v-else class="cult-list"><li v-for="(p, i) in world.nearby" :key="i">{{ p.name }}（{{ p.x + 1 }}，{{ p.y + 1 }}）</li></ul>
      <details v-if="world.recent.length"><summary>近期历练收获</summary>
        <ul class="cult-list"><li v-for="(event, i) in [...world.recent].reverse()" :key="i">
          <div>{{ event.event }}<small>{{ catalog.realms.find(r => r.id === event.realm)?.name }}阶主材 {{ event.main }} · 灵石 {{ event.stones }}</small>
            <small v-for="(count, grade) in event.catalysts" :key="grade"><template v-if="count">{{ catalog.catalysts[grade] }} × {{ count }}</template></small>
          </div>
        </li></ul>
      </details>
      <h3>游园助力</h3>
      <ul class="cult-list"><li><RouterLink to="/pets">洞府灵宠</RouterLink><span>{{ world.fusion.pet ? '攻击提高 10%' : '尚未助战' }}</span></li>
        <li><RouterLink to="/parking">车库</RouterLink><span>{{ world.fusion.garage ? '探索间隔缩至 15 分钟' : '尚无出行加成' }}</span></li>
        <li><RouterLink to="/partners">经营搭子</RouterLink><span>{{ world.fusion.partners ? '每次探索多得 1 份主材' : '尚无采集加成' }}</span></li></ul>
    </section>
  </div>
  <div v-else-if="mode === '宗门'" class="cult-split">
    <section class="cult-panel">
      <h2>{{ world.guild?.name ?? '加入宗门' }}</h2>
      <template v-if="world.guild && guildTheme">
        <p>宗门号 {{ world.guild.id }} · {{ guildTheme.name }} · {{ world.guild.members }} 名成员</p>
        <h3>{{ guildTheme.recipe }}</h3><p>同阶主材 {{ guildTheme.costMain }} 份，灵石 {{ guildTheme.costStones }}。</p>
        <button class="cult-primary" :disabled="locked || collectionOwned || player.stones < guildTheme.costStones || (materials?.main ?? 0) < guildTheme.costMain" @click="emit('command', { action: 'guild-craft' })">{{ collectionOwned ? '本境已收藏' : '炼制宗门收藏' }}</button>
        <details><summary>退出宗门</summary><button :disabled="locked" @click="emit('command', { action: 'guild-leave' })">确认退出</button></details>
      </template>
      <template v-else>
        <ul class="cult-list"><li v-for="g in world.guilds" :key="g.id"><span>{{ g.name }} · {{ g.members }} 人</span><button :disabled="locked" @click="emit('command', { action: 'guild-join', guildId: g.id })">加入</button></li></ul>
        <form class="cult-inline" @submit.prevent="emit('command', { action: 'guild-join', guildId: joinId.trim() })"><label>宗门号<input v-model="joinId" inputmode="numeric" pattern="[0-9]+" required></label><button :disabled="locked || !joinId.trim()">按号加入</button></form>
        <h3>创建宗门</h3>
        <form @submit.prevent="emit('command', { action: 'guild-create', name: guildName.trim(), theme: themeId })">
          <label>宗门名（2 至 12 个汉字、英文字母、数字或 ·）<input v-model="guildName" required minlength="2" maxlength="24" :pattern="guildPattern"></label>
          <label>丹坊主题<select v-model="themeId"><option v-for="t in catalog.world.themes" :key="t.id" :value="t.id">{{ t.name }} · {{ t.recipe }}</option></select></label>
          <button :disabled="locked || !guildName.trim()">创建</button>
        </form>
      </template>
    </section>
    <section class="cult-panel"><h2>我的宗门收藏</h2>
      <p v-if="!world.collection.length">还没有炼制过宗门收藏。</p>
      <ul v-else class="cult-list"><li v-for="c in world.collection" :key="c.realm + '-' + c.theme">{{ catalog.realms.find(r => r.id === c.realm)?.name }}阶 · {{ c.name }}</li></ul>
    </section>
  </div>
</template>
