<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import { craftMaterialCost } from './materialDescription'
import MaterialCost from './MaterialCost.vue'
import WorkshopTabs from './WorkshopTabs.vue'

export type GuildRecipe = { theme: number; realm: number; submitted?: boolean }
const props = defineProps<{ catalog: CultivationCatalog; player: CultivationState; locked: boolean; initialRecipe?: GuildRecipe }>()
const emit = defineEmits<{ command: [input: CultivationInput]; 'show-region': [region: number, theme: number] }>()
type Theme = CultivationCatalog['world']['themes'][number]
type Collectible = CultivationState['world']['collection'][number]
const world = computed(() => props.player.world)
const guild = computed(() => world.value.guild)
const themes = computed(() => props.catalog.world.themes)
const findTheme = (id?: number) => themes.value.find(t => t.id === id)
const homeTheme = computed(() => findTheme(guild.value?.theme))
const rooms = ['丹坊', '藏阁', '宗务'] as const
const room = ref<typeof rooms[number]>(guild.value ? '丹坊' : '宗务')
const panel = ref<'home' | 'join' | 'create' | 'leave'>('home')
const inspected = ref<number>()
const selected = computed(() => findTheme(inspected.value) ?? homeTheme.value ?? themes.value[0])
const realms = computed(() => props.catalog.realms.filter(r => r.id <= props.player.realm))
const realmGroup = useId()
const recipeHeading = ref<HTMLElement>()
const collectionHeading = ref<HTMLElement>()
const selectedRealm = ref<number>()
const realm = computed(() => realms.value.find(r => r.id === selectedRealm.value) ?? realms.value.at(-1))
const themeArt = (id: number) => Number.isInteger(id) && id >= 0 && id < 3 ? cultivationImage('guild-' + id + '.webp') : undefined
const realmName = (id: number) => props.catalog.realms.find(r => r.id === id)?.name ?? '境阶 ' + id
const createRealm = computed(() => props.catalog.world.guildCreateRealm ?? 2)
const canCreate = computed(() => props.player.realm >= createRealm.value)
const source = computed(() => props.catalog.world.regions.find(r => r.id === realm.value?.id))
const targets = computed(() => themes.value.map(theme => ({
  theme,
  missing: realms.value.filter(r => !world.value.collection.some(item => item.theme === theme.id && item.realm === r.id)),
})))
async function openRecipe(t: Theme, id: number) {
  inspected.value = t.id
  selectedRealm.value = id
  room.value = '丹坊'
  await nextTick()
  if (room.value === '丹坊' && inspected.value === t.id && realm.value?.id === id) recipeHeading.value?.focus({ preventScroll: true })
}
const collectionPage = ref(0)
const pageSize = 6
const pages = computed(() => Math.ceil(world.value.collection.length / pageSize))
const page = computed(() => Math.min(collectionPage.value, Math.max(0, pages.value - 1)))
// Rhythm appends each confirmed acquisition. Show the newest items on the first shelf.
const collection = computed(() => [...world.value.collection].reverse().slice(page.value * pageSize, (page.value + 1) * pageSize))
watch(() => world.value.collection.length, (size, before) => { if (size > before) collectionPage.value = 0 })

const awaitingCollection = ref<GuildRecipe>()
const highlighted = ref<GuildRecipe>()
const matches = (item: GuildRecipe, target?: GuildRecipe) => item.theme === target?.theme && item.realm === target.realm
async function showCollected(target: GuildRecipe) {
  const index = world.value.collection.findIndex(item => matches(item, target))
  if (index < 0) return
  awaitingCollection.value = undefined
  highlighted.value = target
  collectionPage.value = Math.floor((world.value.collection.length - 1 - index) / pageSize)
  room.value = '藏阁'
  await nextTick()
  if (room.value === '藏阁' && matches(target, highlighted.value)) collectionHeading.value?.focus({ preventScroll: true })
}
onMounted(() => {
  const target = props.initialRecipe
  if (!target || target.theme !== guild.value?.theme || !realms.value.some(r => r.id === target.realm)) return
  const theme = findTheme(target.theme)
  if (!theme) return
  if (world.value.collection.some(item => matches(item, target))) void showCollected(target)
  else {
    if (target.submitted) awaitingCollection.value = target
    void openRecipe(theme, target.realm)
  }
})

const guildName = ref(''), joinId = ref(''), newTheme = ref<number>()
const createTheme = computed(() => findTheme(newTheme.value) ?? themes.value[0])
const nameRule = /^[\p{Script=Han}A-Za-z0-9·]{2,12}$/u
const idRule = /^[1-9][0-9]{0,18}$/
watch(() => guild.value?.id, () => {
  room.value = guild.value ? '丹坊' : '宗务'
  panel.value = 'home'
  inspected.value = undefined
  selectedRealm.value = undefined
  awaitingCollection.value = highlighted.value = undefined
  collectionPage.value = 0
  joinId.value = guildName.value = ''
  newTheme.value = undefined
})
watch(room, () => { panel.value = 'home' }, { flush: 'sync' })
watch(canCreate, allowed => { if (!allowed && panel.value === 'create') panel.value = 'home' }, { flush: 'sync' })
watch(() => guild.value?.members === 1, () => {
  if (panel.value === 'leave') panel.value = 'home'
}, { flush: 'sync' })
const owned = computed(() => world.value.collection.some(item => item.realm === realm.value?.id && item.theme === selected.value?.id))
watch([room, () => selected.value?.id, () => realm.value?.id, owned], ([place, theme, tier, collected]) => {
  const target = awaitingCollection.value
  if (!target) return
  if (place !== '丹坊' || target.theme !== theme || target.realm !== tier) awaitingCollection.value = undefined
  else if (collected) void showCollected(target)
})
function costFor(t: Theme, id: number) {
  return craftMaterialCost(props.catalog, props.player, id, { herb: t.costHerb, beast: t.costBeast, feeUnits: t.feeUnits })
}
const cost = computed(() => selected.value && realm.value ? costFor(selected.value, realm.value.id) : undefined)
function conditions(t: Theme, id: number) {
  const { tier, fee } = costFor(t, id)
  const material = tier ? tier.herbName + ' ×' + t.costHerb + '、' + tier.beastName + ' ×' + t.costBeast + '、灵石 ×' + fee.toLocaleString('zh-CN') + '。' : '当前目录缺少该境阶的用料。'
  return '达到' + realmName(id) + '，在' + t.name + '主题的宗门丹坊炼制。\n用料 · ' + material
}
function recipeDetail(t: Theme) {
  const text = ['制成个人宗门收藏，同一主题每境可收录一次。']
  if (realm.value) {
    const { stock, credit, short, fee } = costFor(t, realm.value.id)
    text.push(conditions(t, realm.value.id))
    if (stock) {
      if (credit) text.push('可用同阶旧主材抵扣 ' + credit + ' 份。')
      const missing = []
      if (short > credit) {
        if (credit) missing.push('灵植或兽材合计 ' + (short - credit) + ' 份')
        else {
          if (stock.herb < t.costHerb) missing.push(realm.value.herbName + ' ' + (t.costHerb - stock.herb) + ' 份')
          if (stock.beast < t.costBeast) missing.push(realm.value.beastName + ' ' + (t.costBeast - stock.beast) + ' 份')
        }
      }
      if (props.player.stones < fee) missing.push('灵石 ' + (fee - props.player.stones).toLocaleString('zh-CN') + ' 枚')
      if (missing.length) text.push('还缺' + missing.join('、') + '。')
    }
  } else text.push('加入' + t.name + '主题的宗门后，选择已达到的境阶炼制。')
  return text.join('\n')
}
function itemDetail(item: Collectible) {
  const t = findTheme(item.theme)
  return realmName(item.realm) + '阶的个人宗门收藏，离开宗门后仍保留。\n' +
    (t ? conditions(t, item.realm) : '当前目录未提供这一主题的丹方。')
}
const craftReason = computed(() => {
  if (!guild.value) return '加入对应宗门后可炼制'
  if (!homeTheme.value) return '目录缺少本门丹方'
  if (selected.value?.id !== guild.value.theme) return '需加入' + selected.value?.name + '主题的宗门'
  if (owned.value) return '本境已收藏'
  if (!cost.value?.tier || !cost.value.stock) return '用料信息缺失'
  if (!cost.value.affordable) return '用料不足'
  return ''
})
function craft() {
  if (room.value !== '丹坊' || props.locked || craftReason.value || !realm.value || !selected.value) return
  awaitingCollection.value = { theme: selected.value.id, realm: realm.value.id }
  emit('command', { action: 'guild-craft', realm: realm.value.id })
}
function join(id: string) {
  if (panel.value === 'join' && !props.locked && !guild.value && idRule.test(id)) emit('command', { action: 'guild-join', guildId: id })
}
function create() {
  const name = guildName.value.trim()
  if (panel.value === 'create' && !props.locked && !guild.value && canCreate.value && createTheme.value && nameRule.test(name)) emit('command', { action: 'guild-create', name, theme: createTheme.value.id })
}
function leave() {
  if (!props.locked && guild.value && panel.value === 'leave') {
    emit('command', { action: 'guild-leave', guildId: guild.value.id, confirmDissolve: guild.value.members === 1 })
  }
}
</script>
<template>
  <div class="guild-workspace">
    <header class="guild-banner">
      <img :src="themeArt(homeTheme?.id ?? -1) ?? 'https://file.fishpi.cn/yui/files/2026/11/30/275068.webp'" alt="" width="96" height="96">
      <div class="guild-identity">
        <small>我的宗门</small>
        <h2>{{ guild?.name ?? '尚未加入宗门' }}</h2>
        <p v-if="guild">{{ homeTheme?.name ?? '主题 ' + guild.theme }} · {{ guild.members }} 名成员 · 宗门号 {{ guild.id }}</p>
      </div>
      <span class="collection-count">个人收藏 <b>{{ world.collection.length }}</b> 件</span>
    </header>
    <WorkshopTabs v-model="room" :options="rooms" label="宗门去处" />
    <div v-if="room === '丹坊'" class="guild-shelves">
      <section aria-label="宗门丹方" class="recipe-shelf">
        <div class="shelf-heading">
          <h3>宗门丹方</h3>
        </div>
        <div class="recipe-icons" data-hint-group>
          <button v-for="t in themes" :key="t.id" type="button" :aria-pressed="selected?.id === t.id"
            :data-item-name="t.recipe" :aria-description="recipeDetail(t)" data-dismiss-hint @click="inspected = t.id">
            <img v-if="themeArt(t.id)" :src="themeArt(t.id)" width="68" height="68" alt="">
            <span v-else class="uncatalogued-art" aria-hidden="true">方</span>
            <strong>{{ t.recipe }}</strong><small>{{ t.id === guild?.theme ? '本门 · ' : '' }}{{ t.name }}</small>
          </button>
        </div>
        <p v-if="!themes.length">当前目录未提供宗门丹方。</p>
      </section>
      <section v-if="selected" class="dispatch-shelf" aria-label="炼制收藏">
        <div class="shelf-heading"><h3 ref="recipeHeading" tabindex="-1">{{ selected.recipe }}</h3><span>{{ selected.name }}</span></div>
        <fieldset v-if="realms.length" class="realm-picker"><legend>炼制境阶</legend>
          <label v-for="r in realms" :key="r.id"><input type="radio" :name="realmGroup" :value="r.id"
            :checked="realm?.id === r.id" @change="selectedRealm = r.id"><span>{{ r.name }}</span></label>
        </fieldset>
        <div v-if="realm" class="guild-recipe-cost">
          <MaterialCost compact :catalog="catalog" :player="player" :realm="realm.id"
            :herb="selected.costHerb" :beast="selected.costBeast" :fee-units="selected.feeUnits" />
        </div>
        <div class="guild-dispatch">
          <button v-if="guild && homeTheme?.id === selected.id" type="button" class="cult-primary"
            :disabled="locked || !!craftReason" @click="craft">{{ owned ? '本境已收藏' : '炼制宗门收藏' }}</button>
          <small v-if="craftReason && craftReason !== '本境已收藏'">{{ craftReason }}</small>
          <button v-if="craftReason === '用料不足' && source" type="button" @click="emit('show-region', source.id, selected.id)">去{{ source.name }}备料</button>
          <button v-if="!guild" type="button" @click="room = '宗务'; panel = 'join'">加入宗门</button>
        </div>
      </section>
    </div>
    <div v-else-if="room === '藏阁'" class="guild-shelves">
      <section aria-label="我的宗门收藏" class="collection-shelf">
        <div class="shelf-heading"><h3 ref="collectionHeading" tabindex="-1">我的宗门收藏</h3><span>{{ world.collection.length }} 件</span></div>
        <ul v-if="collection.length" class="collection-icons" data-hint-group>
          <li v-for="item in collection" :key="item.realm + '/' + item.theme" tabindex="0"
            :class="{ 'collected-target': matches(item, highlighted) }" :data-item-name="item.name" :aria-description="itemDetail(item)">
            <img v-if="themeArt(item.theme)" :src="themeArt(item.theme)" width="42" height="42" alt="">
            <span v-else class="uncatalogued-art" aria-hidden="true">藏</span>
            <span><strong>{{ item.name }}</strong><small>{{ realmName(item.realm) }}阶</small></span>
            <small v-if="matches(item, highlighted)" class="collection-seal">新收录</small>
          </li>
        </ul>
        <p v-else class="empty-shelf">还没有炼制过宗门收藏。</p>
        <nav v-if="pages > 1" aria-label="收藏翻页" class="shelf-pager">
          <button type="button" :disabled="page === 0" @click="collectionPage = page - 1">上一页</button>
          <span>{{ page + 1 }} / {{ pages }}</span>
          <button type="button" :disabled="page + 1 >= pages" @click="collectionPage = page + 1">下一页</button>
        </nav>
      </section>
      <section class="dispatch-shelf" aria-label="各门收录进度">
        <div class="shelf-heading"><h3>各门收录进度</h3></div>
        <details v-for="{ theme, missing } in targets" :key="theme.id" name="guild-collection-theme" class="theme-progress" :open="highlighted?.theme === theme.id">
          <summary><img v-if="themeArt(theme.id)" :src="themeArt(theme.id)" alt="" width="28" height="28">
            {{ theme.name }} <span>{{ realms.length - missing.length }} / {{ realms.length }} 境</span></summary>
          <div v-if="missing.length" class="missing-realms"><small>未收录</small>
            <button v-for="r in missing" :key="r.id" type="button" :aria-label="r.name + '阶' + theme.recipe + '，查看丹方'"
              @click="openRecipe(theme, r.id)">{{ r.name }}</button>
          </div>
          <p v-else>已收齐当前开放境阶的{{ theme.recipe }}。</p>
        </details>
      </section>
    </div>
    <section v-else-if="panel === 'home'" class="guild-business" aria-label="宗门事务">
      <template v-if="guild">
        <h3>成员事务</h3>
        <button type="button" @click="panel = 'leave'">退出宗门</button>
      </template>
      <template v-else>
        <h3>拜入山门</h3>
        <div class="guild-actions">
          <button type="button" class="cult-primary" @click="panel = 'join'">加入宗门</button>
          <button type="button" :disabled="!canCreate" @click="panel = 'create'">创建宗门</button>
          <small>{{ realmName(createRealm) }}境可建宗 · 当前{{ realmName(player.realm) }}</small>
        </div>
      </template>
    </section>
    <section v-else-if="panel === 'join' && !guild" class="guild-business" aria-label="加入宗门">
      <form @submit.prevent="join(joinId.trim())">
        <label>宗门号<input v-model="joinId" name="guildId" inputmode="numeric" required></label>
        <button type="submit" :disabled="locked || !idRule.test(joinId.trim())">按号加入</button>
      </form>
      <ul v-if="world.guilds.length" class="guild-directory">
        <li v-for="g in world.guilds" :key="g.id">
          <span><strong>{{ g.name }}</strong><small>{{ findTheme(g.theme)?.name ?? '主题 ' + g.theme }} · {{ g.members }} 人</small></span>
          <button type="button" :disabled="locked" @click="join(g.id)">加入</button>
        </li>
      </ul>
      <p v-else>暂无可加入的宗门。</p>
    </section>
    <section v-else-if="panel === 'create' && !guild && canCreate" class="guild-business" aria-label="创建宗门">
      <form @submit.prevent="create">
        <label>宗门名<input v-model="guildName" name="guildName" required aria-describedby="guild-name-rule"></label>
        <label>丹坊主题<select name="theme" :value="createTheme?.id" @change="newTheme = Number(($event.target as HTMLSelectElement).value)">
          <option v-for="t in themes" :key="t.id" :value="t.id">{{ t.name }} · {{ t.recipe }}</option>
        </select></label>
        <button type="submit" class="cult-primary" :disabled="locked || !nameRule.test(guildName.trim()) || !createTheme">创建</button>
      </form>
      <small id="guild-name-rule">宗门名可用 2 至 12 个汉字、字母、数字或 ·。</small>
      <p v-if="createTheme" class="theme-preview" tabindex="0" :data-item-name="createTheme.recipe" :aria-description="recipeDetail(createTheme)">
        <img v-if="themeArt(createTheme.id)" :src="themeArt(createTheme.id)" alt="" width="48" height="48">{{ createTheme.recipe }}
      </p>
    </section>
    <section v-else-if="panel === 'leave' && guild" class="guild-business" aria-label="退出宗门">
      <p>退出「{{ guild.name }}」后，已炼成的个人收藏会保留。<template v-if="guild.members === 1">你是最后一位成员，宗门将解散。</template></p>
      <button type="button" :disabled="locked" @click="leave">{{ guild.members === 1 ? '确认解散宗门' : '确认退出' }}</button>
    </section>
    <button v-if="room === '宗务' && panel !== 'home'" class="guild-back" type="button" @click="panel = 'home'">返回宗务</button>
  </div>
</template>
<style scoped>
.guild-workspace { container-type: inline-size; color: var(--cult-reading); }
.guild-banner {
  display: flex;
  align-items: center;
  gap: .95rem;
  padding: .82rem 1.2rem;
  border-radius: .6rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 58%, #27473c);
  background: linear-gradient(135deg, #214035, #2b5043);
  color: #f5f0df;
  box-shadow: inset 0 0 0 2px rgba(215, 190, 132, .2);
}
.guild-recipe-cost { margin-top: .55rem; }
.guild-banner > img { width: clamp(4rem, 9cqi, 6rem); height: auto; flex: none; object-fit: contain; }
.guild-identity { min-width: 0; overflow-wrap: anywhere; }
.guild-identity small { margin: 0; color: #d5dec9; }
.guild-identity h2 { margin: .05rem 0; font: 650 clamp(1.4rem, 3.2cqi, 2rem)/1.35 var(--cult-display); color: inherit; }
.guild-identity p { margin: 0; font-size: .85rem; color: #dfe7d8; }
.guild-banner .collection-count { margin-inline-start: auto; white-space: nowrap; font-size: .85rem; }
.guild-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
.guild-workspace :deep(.cult-tab-strip) { margin-block-start: .45rem; border-bottom: 1px solid var(--cult-line); }
.guild-back { margin-top: .75rem; }
.guild-shelves { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(.85rem, 2.8cqi, 2rem); margin-block-start: 1rem; }
.guild-shelves section { min-width: 0; }
.dispatch-shelf { border-inline-start: 1px solid var(--cult-line); padding-inline-start: clamp(.85rem, 2.8cqi, 2rem); }
.shelf-heading { display: flex; align-items: center; justify-content: space-between; gap: .6rem; min-height: 2.25rem; margin-bottom: .65rem; }
.shelf-heading h3 { margin: 0; color: var(--cult-ink); font: 650 1.16rem/1.4 var(--cult-display); }
.shelf-heading > span, .shelf-pager { font-size: .85rem; font-variant-numeric: tabular-nums; }
.realm-picker { display:flex; flex-wrap:wrap; gap:.25rem; min-width:0; margin:0; padding:0; border:0; }
.realm-picker legend { padding:0; font-size:.8rem; }
.realm-picker label { position:relative; margin:0; }
.realm-picker input { position:absolute; width:1px; height:1px; padding:0; border:0; clip-path:inset(50%); }
.realm-picker label span, .missing-realms button { padding:.25rem .42rem; font-size:.86rem; line-height:1.4; cursor:pointer; border-radius:.25rem; }
.realm-picker input:checked + span { background:var(--fp-primary-soft); box-shadow:inset 0 -2px var(--cult-jade); color:var(--cult-ink); font-weight:650; }
.realm-picker input:focus-visible + span { outline:2px solid var(--cult-jade); outline-offset:1px; }
.theme-progress { border-bottom:1px solid var(--cult-line); }
.theme-progress summary { cursor:pointer; padding-block:.25rem; }
.theme-progress summary img { vertical-align:middle; }
.theme-progress summary span { float:inline-end; font-variant-numeric:tabular-nums; font-size:.85rem; }
.missing-realms { display:flex; flex-wrap:wrap; align-items:center; gap:.35rem; padding-block:.35rem; }
.recipe-icons { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .4rem; }
.recipe-icons button { display: grid; grid-template-rows: auto 1fr auto; justify-items: center; align-items: center; gap: .18rem; padding: .4rem .15rem; border: 1px solid var(--cult-line); background: var(--fp-surface-subtle); }
.recipe-icons [aria-pressed=true] { background: var(--fp-primary-soft); border-color: var(--cult-jade); box-shadow: inset 0 0 0 1px var(--cult-jade); }
.recipe-icons img { width: clamp(3.2rem, 8cqi, 5.25rem); height: auto; }
.recipe-icons strong { font: 650 1rem/1.35 var(--cult-display); color: var(--cult-ink); overflow-wrap: anywhere; }
.recipe-icons small, .collection-icons small { font-size: .78rem; margin: 0; color: var(--cult-reading); }
.guild-dispatch { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin-top: .7rem; }
.collection-icons, .guild-directory { list-style: none; margin: 0; padding: 0; }
.collection-icons { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .35rem .65rem; }
.collection-icons li, .theme-preview { display: flex; align-items: center; gap: .45rem; padding: .3rem; overflow-wrap: anywhere; }
.collection-icons li { border-bottom: 1px solid var(--cult-line); }
.collection-icons .collected-target { border-color: var(--cult-gilt); background: var(--fp-primary-soft); }
.collection-icons .collection-seal { margin-inline-start: auto; padding: .08rem .24rem; border: 1px solid currentColor; border-radius: .2rem; color: var(--cult-cinnabar); white-space: nowrap; }
.collection-icons li img { flex: none; width: 2.45rem; height: auto; }
.uncatalogued-art { display: grid; place-items: center; width: 2.3rem; aspect-ratio: 1; border: 1px solid var(--cult-line); border-radius: 50%; color: var(--cult-jade); font: 1.25rem var(--cult-display); }
.collection-icons li strong { font-size: .93rem; color: var(--cult-ink); }
.collection-shelf .empty-shelf { margin: .25rem 0; padding: 1.25rem .5rem; border-block: 1px solid var(--cult-line); }
.shelf-pager { display: flex; align-items: center; justify-content: flex-end; gap: .55rem; margin-top: .45rem; }
.shelf-pager button { padding: .25rem .45rem; }
.guild-business { margin-top: .95rem; }
.guild-business form { display: flex; align-items: end; flex-wrap: wrap; gap: .65rem; }
.guild-business label { margin: 0; }
.guild-business .theme-preview { width: fit-content; }
.guild-directory { margin-top: .75rem; max-height: min(18rem, 40dvh); overflow: auto; overscroll-behavior: contain; }
.guild-directory li { display: flex; align-items: center; justify-content: space-between; gap: .7rem; padding: .4rem .2rem; border-top: 1px solid var(--cult-line); }
.guild-directory small { margin: 0; }
@container (max-width: 46rem) {
  .guild-shelves { grid-template-columns: 1.08fr 1fr; }
  .collection-icons { gap: .2rem; }
  .collection-icons li { gap: .2rem; }
}
@container (max-width: 34rem) {
  .guild-shelves { grid-template-columns: minmax(0, 1fr); }
  .dispatch-shelf { border: 0; padding: 0; }
  .guild-banner { gap: .55rem; padding: .6rem; flex-wrap: wrap; }
}
</style>
