<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import type { CropId } from '@/api/v3-farm'
import type { FairPage, FlowerFair } from '@/api/v3-town-fair'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import FarmArt from '@/components/farm/FarmArt.vue'
import AlbumExport from '../album/AlbumExport.vue'
import GameStatus from '../GameStatus.vue'
import { menu } from '../town'
import { arrangements, flags, guests, keepsake, routes, souvenir, spots, steps, visitLines } from './fair'
import FlowerScene from './FlowerScene.vue'
import { drawMarket } from './print'

const props = defineProps<{ state: Town; fair: FlowerFair; paused: boolean }>()
defineEmits<{ open: [panel: 'home' | 'pond' | 'market' | 'valley', tab?: 'ferry'] }>()
const game = useTownStore()
const fresh = computed(() => props.fair.choices.filter(c => c.fresh))
const recent = computed(() => props.fair.visits.at(-1))
const visited = computed(() => recent.value?.week === props.fair.week ? recent.value : null)
const tabs = { fair: '开花市', visit: '回头客', history: '纪念照' }
const tab = ref<keyof typeof tabs>(props.fair.active ? 'fair' : fresh.value.length && !visited.value ? 'visit' : 'fair')
const index = ref(0)
const page = computed(() => tab.value === 'history' ? props.fair.pages.at(-index.value - 1) : undefined)
const active = computed(() => props.fair.active)
const step = computed(() => !active.value ? 0 : !active.value.destination ? 1 : !active.value.decoration ? 2 : 3)
const id = ref<CropId | ''>(fresh.value[0]?.crop ?? props.fair.choices[0]?.crop ?? '')
const visitCrop = ref<CropId>()
const visit = computed(() => fresh.value.find(c => c.crop === visitCrop.value) ?? fresh.value[0])
const route = ref<FairPage['route']>('walk')
const destination = ref<NonNullable<FairPage['destination']>>('bridge')
const byCar = ref(false)
const decoration = ref<NonNullable<FairPage['decoration']>>('stall')
const ticket = ref('')
const car = computed(() => props.state.post?.idleCar)
const motif = ref<FairPage['motif']>('sample')
const dye = ref(false)
const exporting = ref<FairPage>()
const disabled = computed(() => props.paused || game.blocked)
const canReadFarm = computed(() => !game.crossPending && !!props.state.farm)
const show = computed(() => page.value ?? (tab.value === 'fair' ? active.value : null))
const selection = computed(() => keepsake(props.fair, tab.value === 'visit'
  ? visited.value?.crop ?? visit.value?.crop ?? '' : show.value?.crop ?? id.value))
const customer = computed(() => tab.value === 'visit' ? visited.value?.guest ?? 'gardener' : show.value?.guest ?? 'gardener')
const sceneDecoration = computed(() => {
  if (tab.value === 'visit') return visited.value?.style === 'carry' ? 'box' : 'stall'
  return show.value?.decoration ?? decoration.value
})
const visitNote = computed(() => visited.value ? visitLines[visited.value.guest][visited.value.style === 'carry' ? 0 : 1] : '')
const hint = computed(() => {
  if (tab.value === 'visit') return visitNote.value || '带一份这周亲手收的新品来，让老朋友认认。'
  const run = show.value
  if (!run) return '今天想用什么做招牌？我留了个花篮，空手来也能开摊。'
  if (page.value) return (run.fresh ? '开摊那周新收的，' : '') + (run.byCar ? '从驿车搬下来的那一箱，' : '沿石桥送来的那一箱，')
    + (run.decoration === 'box' ? '给过河的客人装了花形餐盒。' : '在摊前开出一排小花。')
  if (!run.destination) return run.route === 'exploration' ? '伙伴找到一只旧种袋，上面画着石桥。'
    : run.route === 'expression' ? '伙伴问到了花色，夜市的客人喜欢暖色。' : '告示写着，石桥头和夜市各有一处空摊。'
  if (!run.decoration) return '货到' + spots[run.destination] + '了，留在摊前还是装进餐盒？'
  return run.source ? '上次那道' + menu[run.source.dish].name + '让人难忘，给这次合作挂面旗吧。' : '摊子摆好了，再挂一面旗就能开张！'
})
watch(() => props.state, () => {
  if (route.value !== 'walk' && !props.fair.skills.includes(route.value)) route.value = 'walk'
  if (!car.value) byCar.value = false
  if (ticket.value && !props.state.shift?.offers.some(o => o.ticket === ticket.value)) ticket.value = ''
  if (!props.state.mountain?.dye) dye.value = false
  if (motif.value !== 'sample' && !props.state.mountain?.pages.some(p => p.route === motif.value)) motif.value = 'sample'
  if (id.value && !keepsake(props.fair, id.value)) id.value = ''
})
watch([() => props.paused, () => props.state.revision], () => { exporting.value = undefined })
watch([active, () => props.fair.pages], ([run, pages], [before, oldPages]) => {
  if (before && !run) {
    if (JSON.stringify(pages) !== JSON.stringify(oldPages)) { tab.value = 'history'; index.value = 0 }
    ticket.value = ''
    byCar.value = false
    route.value = 'walk'
  }
})
function start() {
  const pet = route.value === 'walk' ? '' : props.state.pet?.id
  if (pet == null || disabled.value || (id.value && !canReadFarm.value)) return
  void game.submit('fair-start', { crop: id.value, day: props.state.day,
    farmRevision: id.value ? props.state.farm!.revision : 0, route: route.value, petId: pet })
}
function receive(style: 'carry' | 'display') {
  if (!visit.value || visited.value || disabled.value || !canReadFarm.value) return
  void game.submit('fair-visit', { style, crop: visit.value.crop, day: props.state.day, farmRevision: props.state.farm!.revision })
}
async function finish() {
  if (await game.submit('fair-finish', { motif: motif.value, dye: dye.value })) {
    tab.value = 'history'
    index.value = 0
  }
}
function cancel() {
  void game.submit('fair-cancel', {}, { title: '收起这场花市？', message: '这次没开张的摊位会清空。以前的纪念照和回访都会保留。' })
}
function print() {
  const photo = exporting.value
  if (!photo) throw new Error('请先选一张纪念照')
  return drawMarket(photo, props.fair)
}
</script>

<template>
  <div class="town-board flower-fair" :aria-busy="game.busy || game.loading">
    <FlowerScene :seed="selection?.crop ?? ''" :title="selection?.variant ?? '街坊的花篮'" :guest="customer"
      :destination="show?.destination ?? destination" :decoration="sceneDecoration"
      :motif="page?.motif ?? motif" :dye="page?.dye ?? dye" :note="hint" />
    <section class="town-book" aria-label="花市手记">
      <div class="town-row">
        <strong>花市手记</strong>
        <button type="button" class="town-inline" @click="$emit('open', 'home')"><PetIcon name="home" />回小院</button>
      </div>
      <GameStatus :game="game" />
      <nav class="choices tabs" aria-label="花市活动">
        <button v-for="(name, key) in tabs" :key="key" type="button" :aria-pressed="tab === key"
          @click="tab = key">{{ name }}<i v-if="key === 'visit' && fresh.length && !visited" aria-label="有来客"></i></button>
      </nav>
      <div v-if="selection" class="chosen">
        <FarmArt :name="selection.crop" variant />
        <div><b>{{ selection.variant }}</b><small>{{ selection.use }}{{ selection.fresh && !page ? ' · 本周已收' : '' }}</small></div>
      </div>
      <template v-if="tab === 'fair'">
        <div>
          <span class="town-kicker">第 {{ step + 1 }} 步 / {{ steps.length }}</span>
          <h2>{{ steps[step] }}</h2>
        </div>
        <template v-if="!active">
          <label>花市招牌
            <select v-model="id" :disabled="disabled">
              <option value="">借街坊的花篮</option>
              <option v-for="c in fair.choices" :key="c.crop" :value="c.crop">{{ c.variant }} · {{ c.use }}</option>
            </select>
          </label>
          <div class="choices" role="group" aria-label="寻找线索">
            <button v-for="(name, value) in routes" :key="value" type="button" :aria-pressed="route === value"
              :disabled="disabled || (value !== 'walk' && !fair.skills.includes(value))" @click="route = value">{{ name }}</button>
          </div>
          <small>{{ fair.skills.length ? '伙伴可用学过的本领帮忙。' : '伙伴空闲并学会对应本领后可以帮忙。' }}步行随时可用。</small>
          <button type="button" class="town-cta" :disabled="disabled || game.crossPending" @click="start">接下花市委托</button>
          <small>可随时回来接着玩。会用到留种记录，收成留在仓里。</small>
        </template>
        <template v-else-if="!active.destination">
          <div class="choices">
            <button v-for="(label, value) in spots" :key="value" type="button" :aria-pressed="destination === value"
              @click="destination = value">{{ label }}</button>
          </div>
          <div class="choices">
            <button type="button" :aria-pressed="!byCar" @click="byCar = false">步行过桥</button>
            <button type="button" :aria-pressed="byCar" :disabled="!car" @click="byCar = true">{{ car?.name || '暂无空闲车' }}</button>
          </div>
          <small>出发时检查自家车是否空闲。花市邮戳会记下路线，车辆仍可使用。</small>
          <button type="button" class="town-cta" :disabled="disabled || (byCar && !car)"
            @click="game.submit('fair-send', { destination, car: byCar ? car!.id : '' })">送到{{ spots[destination] }}</button>
        </template>
        <template v-else-if="!active.decoration">
          <label>谁来搭把手
            <select v-model="ticket">
              <option value="">请街坊帮忙</option>
              <option v-for="o in state.shift?.offers" :key="o.ticket" :value="o.ticket">
                {{ menu[o.dish].name }} · {{ o.role === 'cook' ? '掌勺' : '跑堂' }} · {{ o.stars }} 星
              </option>
            </select>
          </label>
          <small>双人鱼丸摊共同完成的订单也能拿来做花饰。只记菜名、分工和星级。</small>
          <div class="choices">
            <button v-for="(label, value) in arrangements" :key="value" type="button"
              :aria-pressed="decoration === value" @click="decoration = value">{{ label }}</button>
          </div>
          <button type="button" class="town-cta" :disabled="disabled" @click="game.submit('fair-help', { decoration, ticket })">做好{{ arrangements[decoration] }}</button>
          <button type="button" class="town-link" @click="$emit('open', 'market')">去双人鱼丸摊</button>
        </template>
        <template v-else>
          <label>摊旗图样
            <select v-model="motif">
              <option value="sample">借街坊的花样</option>
              <option v-for="m in state.mountain?.pages" :key="m.route" :value="m.route">青竹谷 · {{ flags[m.route] }}画页</option>
            </select>
          </label>
          <div class="choices">
            <button type="button" :aria-pressed="!dye" @click="dye = false">暖杏色</button>
            <button type="button" :aria-pressed="dye" :disabled="!state.mountain?.dye" @click="dye = true">青竹染</button>
          </div>
          <small>游青竹谷可带回画页和染方。借用花样不会增加修仙收藏。</small>
          <button type="button" class="town-cta" :disabled="disabled" @click="finish">挂旗开张，留下纪念</button>
          <button type="button" class="town-link" @click="$emit('open', 'valley')">去青竹谷</button>
        </template>
        <button v-if="active" type="button" class="town-link" :disabled="disabled" @click="cancel">收起这次筹备</button>
      </template>
      <template v-else-if="tab === 'visit'">
        <span class="town-kicker">本周从 {{ fair.week }} 开始</span>
        <h2>{{ visited ? guests[visited.guest] + '来过了' : '每周一位回头客' }}</h2>
        <p v-if="visited">{{ visitNote }}</p>
        <template v-else-if="visit">
          <label>这周亲手收获
            <select :value="visit.crop" @change="visitCrop = ($event.target as HTMLSelectElement).value as CropId">
              <option v-for="c in fresh" :key="c.crop" :value="c.crop">{{ c.variant }} · {{ c.use }}</option>
            </select>
          </label>
          <p>选择一次本周的招待方式，仓库里的数量不变。</p>
          <div class="choices">
            <button type="button" :disabled="disabled || !canReadFarm" @click="receive('carry')">打包带走</button>
            <button type="button" :disabled="disabled || !canReadFarm" @click="receive('display')">装点摊头</button>
          </div>
        </template>
        <p v-else>本周留种成功，或选留种品种再收一茬，就能招待回头客。做成纪念品或卖掉收成也不影响。</p>
        <details v-if="fair.visits.length">
          <summary>最近 {{ fair.visits.length }} 次回访</summary>
          <p v-for="v in [...fair.visits].reverse()" :key="v.week" class="town-small">
            {{ v.day }} · {{ guests[v.guest] }} · {{ keepsake(fair, v.crop)?.variant }} · {{ v.style === 'carry' ? '带走' : '摆摊' }}
          </p>
        </details>
      </template>
      <template v-else-if="page">
        <h2>{{ page.day }} 的花市</h2>
        <p>{{ souvenir(page) }}<br />{{ routes[page.route] }} · {{ arrangements[page.decoration!] }} · {{ flags[page.motif] }}{{ page.dye ? '青竹染' : '' }}摊旗</p>
        <small>{{ page.source ? menu[page.source.dish].name + ' · ' + page.source.stars + ' 星 · ' + (page.source.role === 'runner' ? '跑堂' : '掌勺') : '街坊帮忙' }}</small>
        <div class="town-row">
          <button type="button" class="town-link" :disabled="index >= fair.pages.length - 1" @click="index++">更早</button>
          <small>最近 {{ fair.pages.length }} 张 · 第 {{ index + 1 }} 张</small>
          <button type="button" class="town-link" :disabled="!index" @click="index--">更新</button>
        </div>
        <button type="button" class="town-cta" @click="exporting = page">导出花市纪念照</button>
        <button type="button" class="town-secondary" @click="tab = 'fair'">{{ active ? '继续筹备' : '再办一场' }}</button>
      </template>
      <p v-else>开张后，最近 12 张纪念照会留在这里。可以导出自己喜欢的那一张。</p>
      <div class="town-row town-line">
        <RouterLink class="town-link" to="/farm?from=town&back=flower&tab=nursery">{{ game.crossPending ? '去核对农场操作' : '去种子册' }}</RouterLink>
        <button type="button" class="town-link" @click="$emit('open', 'pond', 'ferry')">给渡口换景</button>
      </div>
    </section>
    <AlbumExport v-if="exporting && !paused" title="渡口花市" :filename="'渡口花市-' + exporting.day + '.png'" alt="花市纪念照"
      :draw="print" @close="exporting = undefined" />
  </div>
</template>

<style scoped>
.flower-fair { --ink: var(--town-ink); --sheet: var(--town-paper); }
.flower-fair .town-book { gap: 14px; }
.flower-fair .town-book label { display: grid; gap: 6px; font-size: 13px; font-weight: 700; }
.flower-fair .town-book select, .choices button {
  width: 100%; min-width: 0; padding: 8px; border: 1px solid var(--town-line); color: var(--town-ink);
  border-radius: 9px; background: var(--town-plain); min-height: 43px; font-size: 14px; font-weight: 650;
}
.choices { display: flex; gap: 6px; }
.choices button[aria-pressed=true], .choices button:not(:disabled):hover { color: var(--town-green); border-color: var(--town-green); background: var(--town-tint); }
.tabs i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--town-amber); margin-left: 3px; }
.chosen { display: flex; gap: 10px; align-items: center; }
.chosen small { display: block; }
.flower-fair button:disabled { opacity: .52; }
.flower-fair summary { cursor: pointer; }
.flower-fair :deep(.book-primary) { color: #fffbea; background: #176452; border-radius: 8px; padding: 9px; font-weight: 700; }
@media (min-width: 941px) {
  .flower-fair .town-book { min-height: 570px; max-height: max(695px, 80dvh); overflow-y: auto; }
}
</style>
