<script setup lang="ts">
import { petPortrait } from '@/components/pets/animations'
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import { petSpeciesChoices } from '@/components/pets/species'
import { encounterPageArt, encounterPagesForRegion, type EncounterPath } from '@/components/cultivation/encounterPages'
import { formatDateTime, timeISO } from '@/utils/time'
import { journeyPageArt, journeyPageDisplay, journeyPageRoutes } from './journeyPageDisplay'
import StationRouteIcon from './StationRouteIcon.vue'

type Folio = { region: number; path: EncounterPath }
const props = defineProps<{
  catalog: CultivationCatalog; player: CultivationState; current?: boolean
  directPage?: Folio & { backLabel: string }
}>()
const emit = defineEmits<{
  'show-region': [region: number, path?: EncounterPath]
  'show-trip': [region: number, route: string, collected?: boolean]
  'show-garden': [region: number]
  back: []
}>()
const selected = ref(props.player.world.region)
const mapId = computed(() => props.directPage?.region ?? (props.current ? props.player.world.region : selected.value))
const region = computed(() => props.catalog.world.regions.find(r => r.id === mapId.value))
const hasMapArt = computed(() => !!region.value && Number.isInteger(mapId.value) && mapId.value >= 0 && mapId.value < 9)
const realm = computed(() => props.catalog.realms.find(r => r.id === mapId.value)?.name)
const unlock = computed(() => mapId.value > props.player.realm ? (realm.value ? '达到' + realm.value + '后解锁。' : '目的地尚未解锁。') : '')
type CollectionItem = {
  key: string; name: string; collected: boolean; status: string; detail: string; action: string; visit?: () => void
  art?: string; icon?: string
}
const paths = ['footprints', 'scent'] as const
const groveTitles = { footprints: '竹泥里的足印', scent: '竹风捎来的气味' }
const artDescriptions: Record<EncounterPath, string>[] = [
  { footprints: '修士俯身查看竹林湿泥里的足印。', scent: '灵宠循着竹风中的气味引路，修士跟在后面。' },
  { footprints: '半月形鹿蹄印沿着石梯拐进山雾。', scent: '灵宠领路来到歪松旁，树后是角挂草绳的云纹鹿。' },
  { footprints: '热风吹开浮灰，灰坡上显出赤羽鸮两翼扫过的浅沟。', scent: '灵宠循着焦花香找到背阴岩，岩下是赤羽鸮的歇脚处。' },
  { footprints: '浅泽退水，鳞鳄留下的两排爪沟贴着泥堤。', scent: '灵宠在芦苇间辨出莲香，水湾里的鳞鳄逐渐游远。' },
  { footprints: '晨光斜照草坡，带露的草籽间留下逐光豹的足踪。', scent: '逐光豹穿过葵田扬起一线金色花粉，灵宠迎风引路。' },
  { footprints: '浮石底面留着虚空蝠的爪痕，镜雾里映出峡口。', scent: '灵宠循藤香穿过镜雾，一群虚空蝠飞过峡谷。' },
  { footprints: '退潮的沙面有一道星沙鳐留下的宽弧，通往前方暗礁。', scent: '灵宠找到挂藻的浮标，星沙鳐贴着水下的绳影游过。' },
  { footprints: '霜翎鹤的三趾印穿过雪阶，阶上的铜钉仍闪着电光。', scent: '灵宠沿雨后的石栏找到铜柱，霜翎鹤正甩去翅上的冰珠。' },
  { footprints: '古阙门前，两道石兽磨出的深辙绕过翻起的地砖。', scent: '石隙里探出金穗，灵宠跟随低头的守阙石兽走过半扇门。' },
]
const encounterPages = computed(() => encounterPagesForRegion(props.player.world, mapId.value))
const reading = ref<Folio>()
const openPage = computed(() => {
  const selection = props.directPage ?? reading.value
  return selection?.region === mapId.value && hasMapArt.value
    ? encounterPages.value?.find(page => page.path === selection.path) : undefined
})
const companionSpecies = computed(() => petSpeciesChoices.find(species => species.id === openPage.value?.companion?.species))
const atlas = ref<HTMLElement>()
const pageTitle = ref<HTMLElement>()
async function readPage(path: EncounterPath) {
  reading.value = { region: mapId.value, path }
  await nextTick()
  pageTitle.value?.focus()
}
async function closePage() {
  if (props.directPage) { emit('back'); return }
  const selection = reading.value
  reading.value = undefined
  await nextTick()
  if (selection?.region === mapId.value) {
    atlas.value?.querySelector<HTMLButtonElement>(`[data-collection-key="${selection.path}"]`)?.focus()
  }
}
function escapePage(event: KeyboardEvent) {
  if (!openPage.value || (event.target as HTMLElement | null)?.tagName === 'SELECT') return
  event.preventDefault()
  event.stopPropagation()
  void closePage()
}
onMounted(() => {
  if (props.directPage) {
    if (openPage.value) pageTitle.value?.focus({ preventScroll: true })
    else emit('back')
  }
})
watch(openPage, page => {
  if (!page) {
    if (props.directPage) emit('back')
    else reading.value = undefined
  }
}, { flush: 'sync' })
const encounters = computed<CollectionItem[]>(() => {
  const id = mapId.value, pages = encounterPages.value
  if (!pages) return []
  return paths.flatMap(path => {
    const page = pages.find(p => p.path === path)
    const name = page?.title ?? region.value?.encounter?.[path] ?? (id === 0 ? groveTitles[path] : undefined)
    if (!name) return []
    const mode = path === 'footprints' ? '独行' : '携宠'
    const detail = page
      ? [page.story, page.companion ? '同行灵宠 · ' + page.companion.name : path === 'footprints' ? '独行' : '同行灵宠未记录',
          page.at ? formatDateTime(page.at) : '时间未记录']
      : [unlock.value, '在' + region.value?.name + '选择' + mode + '历练。', props.player.expedition?.suppliesOnlyWhenRewarded === undefined
          ? '首次遇到该路线的有奖奇遇时收录。' : '首次遇见就会收录，当天奇遇奖励领满也能补页。']
    const illustrated = hasMapArt.value && !!page
    return [{ key: path, name, icon: path === 'footprints' ? 'foot' : 'pet',
      art: illustrated ? encounterPageArt(id, path, true) : undefined, collected: !!page,
      status: page ? '已收录' : '未收录', detail: detail.filter(Boolean).join('\n'),
      action: illustrated ? '翻开画页' : '查看' + mode + '路线',
      visit: illustrated ? () => readPage(path) : () => emit('show-region', id, path) }]
  })
})
const journeys = computed<CollectionItem[]>(() => {
  const id = mapId.value
  return props.catalog.journey.routes.map(route => {
    const page = props.player.journey.pages.find(p => p.region === id && p.route === route.id)
    if (!page && !journeyPageRoutes.some(key => key === route.id)) {
      return { key: route.id, name: route.name, collected: false, status: '路线未开放', detail: route.description,
        action: '当前版本尚未支持这条路线。' }
    }
    const needs = route.id === 'pet' ? '需拥有灵宠。' : route.id === 'cart' ? '需拥有车库。' : ''
    const detail = page ? journeyPageDisplay(page).detail
      : [unlock.value, needs, route.description, '在山海驿站首次走完这条路线，即可收录画页。'].filter(Boolean).join('\n')
    return { key: route.id, name: route.name, art: journeyPageArt(id, route.id), collected: !!page,
      status: page ? '已收录' : '未收录', detail, action: page ? '查看同行手记' : '前往驿站选路线',
      visit: () => emit('show-trip', id, route.id, !!page) }
  })
})
const dyes = computed<CollectionItem[]>(() => {
  const id = mapId.value, seed = props.catalog.journey.seeds.find(s => s.region === id)
  if (!seed) return []
  const owned = props.player.gear.owned.some(item => item.id === seed.dye)
  const plot = props.player.journey.plot?.region === id ? props.player.journey.plot : null
  const ripe = !!plot && props.player.serverNow >= plot.readyAt
  const hasSeed = props.player.journey.seeds.includes(id)
  const garden = owned || !!plot || hasSeed
  const status = owned ? '已掌握' : ripe ? '可收获' : plot ? '已栽种' : hasSeed ? '已取得染种' : '尚未采种'
  const detail = owned ? '染方已掌握，可在衣橱给衣服换色。'
    : plot ? '成熟时间 · ' + formatDateTime(plot.readyAt) + '。回洞府收获后获得染方。'
    : hasSeed ? '已取得染种，到洞府灵圃种植，成熟后收获染方。'
    : unlock.value + '到当地采集染种，回洞府培育并收获。'
  return [{ key: 'dye', name: props.catalog.gear.items.find(i => i.id === seed.dye)?.name ?? seed.dye,
    art: hasMapArt.value ? cultivationImage((owned || ripe ? 'flower-' : 'seed-') + id + '.webp') : undefined,
    collected: owned, status, detail: seed.name + ' · ' + status + '\n' + detail,
    action: garden ? '查看灵圃' : '查看采种地',
    visit: () => garden ? emit('show-garden', id) : emit('show-region', id) }]
})
const groups = computed(() => [
  { kind: 'encounter', name: '历练奇遇', items: encounters.value, empty: '奇遇收录情况未知' },
  { kind: 'page', name: '驿站画页', items: journeys.value, empty: '暂无路线资料' },
  { kind: 'dye', name: '灵圃染方', items: dyes.value, empty: '暂无染方资料' },
])
const summary = computed(() => {
  const items = groups.value.flatMap(group => group.items)
  const missing = items.filter(item => !item.collected && item.visit).length
  const hasRoutes = journeyPageRoutes.every(route => journeys.value.some(entry => entry.key === route))
  const partial = encounters.value.length !== paths.length || !hasRoutes || !dyes.value.length || items.some(item => !item.visit)
  if (missing) return (partial ? '已知缺 ' : '还缺 ') + missing + ' 项'
  return partial ? '收藏资料不全' : '本图已集齐'
})
</script>

<template>
  <section v-if="!directPage || openPage" ref="atlas" class="cult-panel region-atlas" :aria-label="directPage ? '奇遇画页' : current ? '当前地图收藏' : '九境见闻'" @keydown.esc="escapePage">
    <header class="atlas-header">
      <img v-if="hasMapArt" class="atlas-medallion" :src="cultivationImage('map-' + mapId + '.webp')" alt="" width="48" height="48">
      <div class="atlas-heading">
        <small>{{ directPage ? '历练奇遇' : current ? '当前地图收藏' : '九境见闻' }}<template v-if="!current && !directPage && region"> · {{ realm }}{{ realm ? ' · ' : '' }}{{ mapId > player.realm ? '未解锁' : '已解锁' }}</template></small>
        <h2>{{ region?.name ?? '地图资料未知' }}</h2>
      </div>
      <button v-if="openPage" type="button" class="folio-back" @click="closePage">{{ directPage?.backLabel ?? '返回收藏' }}</button>
      <strong v-else-if="region" class="atlas-count">{{ summary }}</strong>
      <label v-if="!current && !directPage">收藏地图<select id="cultivation-collection-region" v-model="selected">
        <option v-for="area in catalog.world.regions" :key="area.id" :value="area.id">{{ area.name }}</option>
      </select></label>
    </header>
    <figure v-if="openPage && region" class="encounter-folio">
      <img class="folio-art" :src="encounterPageArt(mapId, openPage.path)" :alt="artDescriptions[mapId]?.[openPage.path]" width="1536" height="1024">
      <figcaption>
        <h3 ref="pageTitle" tabindex="-1">{{ openPage.title }}</h3>
        <p class="folio-story">{{ openPage.story }}</p>
        <dl>
          <div><dt>同行灵宠</dt>
            <dd v-if="openPage.companion" class="folio-companion">
              <img v-if="companionSpecies && petPortrait(companionSpecies.id)" :src="petPortrait(companionSpecies.id)" width="48" height="48" alt="">
              <span><b>{{ openPage.companion.name || '名字未记录' }}</b><small>{{ companionSpecies?.name || openPage.companion.species }}</small></span>
            </dd>
            <dd v-else>{{ openPage.path === 'footprints' ? '独行' : '同行灵宠未记录' }}</dd>
          </div>
          <div><dt>首次遇见</dt>
            <dd><time v-if="openPage.at" :datetime="timeISO(openPage.at)">{{ formatDateTime(openPage.at) }}</time><template v-else>时间未记录</template></dd>
          </div>
        </dl>
        <button v-if="!directPage" type="button" @click="emit('show-region', mapId, openPage.path)">查看{{ openPage.path === 'footprints' ? '独行' : '携宠' }}路线</button>
      </figcaption>
    </figure>
    <div v-else-if="region" class="atlas-shelves" :class="{ 'illustrated-shelves': encounters.some(item => item.art) }">
      <section v-for="group in groups" :key="group.kind" :aria-label="group.name" :class="'shelf-' + group.kind">
        <h3>{{ group.name }}</h3>
        <ul v-if="group.items.length" data-hint-group>
          <li v-for="item in group.items" :key="item.key">
            <button type="button" :data-collection-key="item.key" :data-collected="item.collected" :class="{ 'story-card': group.kind === 'encounter' && item.art }"
              :data-item-name="item.name" :aria-description="[region.name + ' · ' + item.status, item.detail, item.action].join('\n')"
              :aria-label="[item.name, item.status, item.action].join('，')" :aria-disabled="!item.visit || undefined" data-dismiss-hint @click="item.visit?.()">
              <span class="collection-art">
                <img v-if="item.art" :src="item.art" width="68" height="48" alt="">
                <StationRouteIcon v-else-if="item.icon" :route="item.icon" />
                <span v-else aria-hidden="true">{{ group.name.slice(-1) }}</span>
              </span>
              <strong>{{ item.name }}</strong><small>{{ group.kind === 'encounter' && item.art ? item.action : item.status }}</small>
            </button>
          </li>
        </ul>
        <p v-else class="atlas-unknown">{{ group.empty }}</p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.region-atlas.cult-panel {
  container: atlas / inline-size;
  min-width: 0;
  padding: .85rem 1rem;
  margin: 0;
  border-color: color-mix(in srgb, var(--cult-gilt) 48%, var(--cult-line));
  box-shadow: inset 0 0 0 1px var(--cult-gilt-soft);
}
.atlas-header { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .65rem; padding-bottom: .55rem; border-bottom: 1px solid var(--cult-line); }
.atlas-medallion { width: 2.7rem; height: 2.7rem; object-fit: cover; border: 2px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-line)); border-radius: 50%; }
.atlas-heading h2, .atlas-heading small { margin: 0; }
.atlas-heading h2 { font: 650 1.25rem/1.3 var(--cult-display); }
.atlas-count { margin-inline-start: auto; font-size: .91rem; color: var(--cult-jade); }
.atlas-header label { display: inline-flex; align-items: center; gap: .35rem; margin: 0; font-size: .86rem; }
.atlas-header select { padding: .25rem .45rem; }
.atlas-shelves { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) minmax(0, 1fr); gap: .75rem; }
.atlas-shelves > section { min-width: 0; }
.atlas-shelves h3 { margin: .5rem 0 .3rem; font: 600 .9rem/1.4 var(--cult-display); }
.atlas-shelves ul { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: .28rem; list-style: none; margin: 0; padding: 0; }
.atlas-shelves li { min-width: 0; }
.atlas-shelves button { display: grid; align-content: start; justify-items: center; gap: .16rem; width: 100%; height: 100%;
  padding: .38rem .16rem; color: var(--cult-ink); background: var(--fp-card); border: 1px dashed var(--cult-line); }
.atlas-shelves button[data-collected=true] { border-style: solid; background: var(--fp-surface-subtle); }
.atlas-shelves button:hover { border-color: var(--cult-jade); }
.collection-art { display: grid; place-items: center; grid-template-rows: minmax(0, 1fr); width: 100%; height: 2.8rem; }
.collection-art img { display: block; width: 100%; max-width: 4.65rem; height: 2.8rem; object-fit: contain; }
.shelf-dye .collection-art img { width: 2.8rem; }
.shelf-page .collection-art img { border-radius: .22rem; object-fit: cover; }
.shelf-encounter .collection-art { width: 2.8rem; border-radius: 50%; background: var(--fp-primary-soft); color: var(--cult-jade); }
.atlas-shelves strong { align-self: start; font-size: .86rem; line-height: 1.3; overflow-wrap: anywhere; }
.atlas-shelves small, .atlas-shelves .atlas-unknown { margin: 0; font-size: .77rem; line-height: 1.35; color: var(--cult-reading); }
.atlas-shelves button[data-collected=true] small { color: var(--cult-jade); }
.illustrated-shelves { grid-template-columns: minmax(0, 2.65fr) minmax(0, 2.6fr) minmax(0, 1fr); }
.atlas-shelves .story-card { overflow: hidden; padding: 0 0 .3rem; }
.story-card .collection-art { width: 100%; height: auto; aspect-ratio: 3 / 2; margin-bottom: .17rem; border-radius: 0; }
.story-card .collection-art img { width: 100%; height: 100%; max-width: none; object-fit: cover; }
.story-card strong { padding-inline: .18rem; }
.atlas-header .folio-back { margin-inline-start: auto; }
.encounter-folio { display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(12rem, 1fr); align-items: center;
  gap: clamp(.9rem, 2cqi, 1.6rem); margin: .85rem 0 .15rem; }
.folio-art { display: block; width: 100%; height: auto; max-height: 60dvh; object-fit: contain; border-radius: .25rem; }
.encounter-folio figcaption { min-width: 0; overflow-wrap: anywhere; }
.encounter-folio h3 { margin: 0; color: var(--cult-ink); font: 650 clamp(1.35rem, 3cqi, 2rem)/1.3 var(--cult-display); }
.encounter-folio h3:focus-visible { outline: 2px solid var(--cult-jade); outline-offset: .18rem; }
.folio-story { margin: .6rem 0; color: var(--cult-reading); font-size: .93rem; line-height: 1.75; }
.encounter-folio dl { display: grid; gap: .65rem; padding-block: .7rem; margin: .85rem 0;
  border-block: 1px solid var(--cult-line); }
.encounter-folio dt, .folio-companion small { color: var(--cult-reading); font-size: .79rem; }
.encounter-folio dd { margin: .16rem 0 0; color: var(--cult-ink); font-size: .9rem; }
.folio-companion { display: flex; align-items: center; gap: .5rem; }
.folio-companion img { width: 2.8rem; height: 2.8rem; object-fit: contain; background: var(--fp-primary-soft); border-radius: 50%; }
.folio-companion small { display: block; }
.encounter-folio button { font-size: .86rem; }
@container atlas (max-width: 32rem) {
  .atlas-shelves { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: .35rem .65rem; }
  .shelf-page { grid-row: 2; grid-column: 1 / -1; }
  .encounter-folio { grid-template-columns: minmax(0, 1fr); }
}
</style>
