<script setup lang="ts">
import { cultivationImage } from '@/utils/cultivationImages'
import { computed, onMounted, ref, watch } from 'vue'
import type { CultivationCatalog, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import MaterialIcon from './MaterialIcon.vue'
import PillIcon from './PillIcon.vue'
import { consumesGuard, cultivationPillName, protectionRule } from './inventoryPill'
import { itemHintAttributes, type ItemHintSection } from './itemHint'
import { materialDescription } from './materialDescription'

type Guard = CultivationState['trial']['options'][number]
const props = defineProps<{ player: CultivationState; catalog: CultivationCatalog; receivedAt: number; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput]; map: [region: number]; inventory: [pill: string, grade: number]; 'entry-recipe': []; 'cooldown-elapsed': [] }>()
const trial = computed(() => props.player.trial)
// 旧服务端的聚灵丹均为八小时。新存档按本次服用时的总时长显示。
const spiritHours = computed(() => (props.player.buffs.spiritDurationMs ?? 8 * 3_600_000) / 3_600_000)
const realm = computed(() => props.catalog.realms.find(r => r.id === props.player.realm))
const target = computed(() => props.catalog.realms.find(r => r.id === props.player.realm + 1)?.name ?? (props.player.realm === 8 ? '飞升' : '下个境界'))
const full = computed(() => props.player.threshold > 0 && props.player.xp === props.player.threshold)
const cooling = computed(() => trial.value.readyAt > props.player.serverNow)
const canAttempt = computed(() => !props.player.ascended && full.value && trial.value.opened && !cooling.value)
const options = computed(() => trial.value.options.filter(o => o.quantity > 0 && ['guard', 'violet'].includes(o.guard)
  && Number.isInteger(o.grade) && o.grade >= 0 && o.grade < props.catalog.grades.length))
const keyOf = (o: Guard) => o.guard + '-' + o.grade
const pillName = (pill: string) => cultivationPillName(props.catalog, pill, props.player.realm)
const fullName = (o: Guard) => (props.catalog.grades[o.grade] || '') + pillName(o.guard)
const guaranteedReason = computed(() => trial.value.failures >= 3 ? '第四次渡劫保底必成。' : '首次筑基必成。')
const aid = computed(() => {
  const pill = cooling.value ? 'recovery' : full.value && !trial.value.opened ? 'entry' : undefined
  if (!pill || props.player.ascended) return
  return props.player.inventory.filter(s => s.realm === props.player.realm && s.pill === pill && s.quantity > 0
    && props.player.previews.some(p => p.pill === pill && p.grade === s.grade && p.usable)).sort((a, b) => a.grade - b.grade)[0]
})
const needsEntryPill = computed(() => !props.player.ascended && full.value
  && !trial.value.opened && !cooling.value
  && !props.player.inventory.some(s => s.realm === props.player.realm && s.pill === 'entry' && s.quantity > 0))
const hasEntryRecipe = computed(() => !!realm.value && props.catalog.pills.some(p => p.id === 'entry') && !!props.catalog.catalysts[0])

// 本地时钟到零时只唤醒核对；可否出手以重新读取的服务端状态为准。
const now = ref(Date.now())
const mounted = ref(false)
const remaining = computed(() => Math.max(0, Math.ceil((trial.value.readyAt - props.player.serverNow
  - Math.max(0, now.value - props.receivedAt)) / 1000)))
const timeLeft = computed(() => {
  const seconds = remaining.value
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':')
})
onMounted(() => { mounted.value = true })
watch([mounted, cooling, () => props.receivedAt, () => trial.value.readyAt], ([active, waiting], _, cleanup) => {
  if (!active || !waiting) return
  let timer: ReturnType<typeof setTimeout> | undefined
  let notified = false
  function tick() {
    clearTimeout(timer)
    now.value = Date.now()
    if (document.hidden) return
    if (remaining.value > 0) timer = setTimeout(tick, 1000)
    else if (!notified) {
      notified = true
      emit('cooldown-elapsed')
    }
  }
  tick()
  document.addEventListener('visibilitychange', tick)
  cleanup(() => { clearTimeout(timer); document.removeEventListener('visibilitychange', tick) })
}, { flush: 'post' })

const status = computed(() => {
  if (props.player.ascended) return '已飞升'
  if (cooling.value) return remaining.value > 0 ? '渡劫后调息中' : '调息到时，等待核对'
  if (!full.value) return '修为未满'
  if (!trial.value.opened) return '待服引境丹'
  return props.locked ? '等待核对渡劫状态' : '可以突破'
})
const pick = ref<{ key: string; signature: string }>()
const notice = ref('')
const option = computed(() => options.value.find(o => keyOf(o) === pick.value?.key))
function signature(key: string) {
  const { failures, opened, readyAt, chance, guaranteed } = trial.value
  const o = options.value.find(row => keyOf(row) === key)
  if (key !== 'none' && (!o || !consumesGuard(trial.value, o))) return
  return [props.player.realm, failures, opened, readyAt, chance, guaranteed, canAttempt.value,
    props.player.ascended, full.value, o?.bonus, o?.chance].join('/')
}
watch(() => pick.value && signature(pick.value.key), value => {
  if (pick.value && value !== pick.value.signature) {
    pick.value = undefined
    notice.value = '渡劫条件或丹药库存已变化，请重新选择。'
  }
})
function choose(key: string) {
  const current = signature(key)
  if (!current || props.locked) return
  notice.value = ''
  pick.value = { key, signature: current }
}
const canConfirm = computed(() => canAttempt.value && !props.locked && (trial.value.guaranteed
  || !!pick.value && signature(pick.value.key) === pick.value.signature))
function attempt() {
  if (!canConfirm.value) return
  const guard = trial.value.guaranteed ? undefined : option.value
  pick.value = undefined
  emit('command', { action: 'breakthrough', realm: props.player.realm, ...(guard ? { guard: guard.guard, grade: guard.grade } : {}) })
}
const chanceDetail = computed(() => {
  if (trial.value.guaranteed) return guaranteedReason.value
  const { base, chance, failBonus, entryBonus } = trial.value
  const detail = '基础 ' + base + '%，失败补偿 +' + failBonus + ' 个百分点，引境丹实际 +' + entryBonus + ' 个百分点。'
  const protection = option.value ? fullName(option.value) + '实际 +' + (option.value.chance - chance) + ' 个百分点。' : ''
  return detail + protection + '本次成功率 ' + (option.value?.chance ?? chance) + '%。前三次最高 95%，第四次必成。'
})
function guardHint(o: Guard) {
  const sections: ItemHintSection[] = [{ title: '品级药效', rows: [{
    label: props.catalog.grades[o.grade], grade: o.grade, text: '渡劫成功率最多增加 ' + o.bonus + ' 个百分点。',
  }] }]
  const result = consumesGuard(trial.value, o)
    ? '成功率 ' + trial.value.chance + '% → ' + o.chance + '%。确认渡劫时消耗一枚。'
    : (trial.value.guaranteed ? guaranteedReason.value : '本次成功率仍为 ' + trial.value.chance + '%。') + '这枚丹药会保留在行囊中。'
  sections.push({ title: '本次渡劫', rows: [{ text: result }] }, { title: '使用条件', rows: [{ text: protectionRule }] })
  return itemHintAttributes(sections)
}
const healGrade = ref(0), healThreshold = ref(0)
watch([() => props.player.autoheal.grade, () => props.player.autoheal.threshold], ([grade, threshold]) => {
  healGrade.value = grade
  healThreshold.value = threshold
}, { immediate: true })
</script>

<template>
  <div class="trial-layout">
    <header class="trial-scene">
      <img class="trial-sky-art" src="https://file.fishpi.cn/yui/files/2026/11/30/275242.webp" alt="">
      <img v-if="realm && realm.id >= 0 && realm.id < 9" class="trial-realm-art" :src="cultivationImage('map-' + realm.id + '.webp')" alt="">
      <div class="trial-state">
        <span>{{ player.realmName }}<template v-if="!player.ascended"> → {{ target }}</template></span>
        <h2 id="cultivation-trial" tabindex="-1">{{ status }}</h2>
        <div v-if="cooling && !player.ascended" class="trial-countdown">剩余调息时间 <b role="timer" aria-label="剩余调息时间">{{ timeLeft }}</b></div>
        <p v-else-if="player.ascended">九境修行已圆满。</p>
        <p v-else-if="!full">还需 {{ Math.max(0, player.threshold - player.xp).toLocaleString('zh-CN') }} 修为。</p>
        <p v-else-if="needsEntryPill">行囊里还缺一枚{{ pillName('entry') }}。{{ player.realm === 0 ? '下品即可开启筑基。' : '服用后可开启本关。' }}</p>
        <p v-else-if="!trial.opened">在行囊服用{{ pillName('entry') }}，开启本关。</p>
        <p v-else>{{ trial.guaranteed ? guaranteedReason : '第 ' + (trial.failures + 1) + ' 次渡劫 · 引境丹药力已锁定' }}</p>
      </div>
      <div v-if="!player.ascended" class="trial-rate" tabindex="0" data-item-name="渡劫成功率" :aria-description="chanceDetail" aria-live="polite" aria-atomic="true">
        <span>{{ pick || trial.guaranteed ? '本次成功率' : '无护劫丹成功率' }}</span>
        <strong class="trial-odds"><template v-if="option"><i>{{ trial.chance }}%</i><i> → </i></template>{{ option?.chance ?? trial.chance }}%</strong>
      </div>
    </header>
    <section v-if="!player.ascended" class="trial-guards" aria-label="渡劫准备">
      <header><h3>{{ trial.guaranteed ? '本境护劫丹' : '选择护劫丹' }}</h3>
        <button v-if="aid && (!cooling || remaining > 0)" type="button" :disabled="locked" @click="emit('inventory', aid.pill, aid.grade)">查看{{ pillName(aid.pill) }} →</button>
        <button v-else-if="needsEntryPill && hasEntryRecipe" type="button" :disabled="locked" @click="emit('entry-recipe')">打开{{ pillName('entry') }}方</button>
        <button v-else-if="!full" type="button" @click="emit('map', player.expedition?.region ?? player.realm)">前往历练 →</button>
      </header>
      <div v-if="!trial.guaranteed || options.length" class="guard-choices" role="group" aria-label="选择护劫丹" data-hint-group>
        <button v-if="!trial.guaranteed" type="button" data-guard-key="none" data-item-name="不用护劫丹" :aria-description="'本次成功率 ' + trial.chance + '%，保留行囊中的丹药。'"
          :disabled="locked" :aria-pressed="pick?.key === 'none'" data-dismiss-hint @click="choose('none')">
          <span class="empty-guard" aria-hidden="true">无</span><span>不用护劫丹</span>
        </button>
        <button v-for="o in options" :key="keyOf(o)" type="button" :data-guard-key="keyOf(o)" :data-item-name="fullName(o)"
          :aria-label="fullName(o) + '，库存 ' + o.quantity + ' 枚'" v-bind="guardHint(o)"
          :aria-disabled="locked || !consumesGuard(trial, o)" :aria-pressed="pick?.key === keyOf(o)" data-dismiss-hint @click="choose(keyOf(o))">
          <span class="guard-stock">×{{ o.quantity }}</span>
          <PillIcon :pill="o.guard" :grade="o.grade" /><span>{{ pillName(o.guard) }}</span><small>{{ catalog.grades[o.grade] }}</small>
        </button>
      </div>
      <div class="trial-decision">
        <div aria-live="polite">
          <strong>{{ trial.guaranteed ? '保留全部护劫丹' : pick ? (option ? fullName(option) : '不用护劫丹') : '尚未选定' }}</strong>
          <p v-if="notice && !trial.guaranteed">{{ notice }}</p>
          <p v-else-if="option">确认消耗 1 枚，实际增加 {{ option.chance - trial.chance }} 个百分点。</p>
          <p v-else-if="pick">本次保留全部护劫丹。</p>
          <p v-else-if="!trial.guaranteed && options.length && !options.some(o => consumesGuard(trial, o))">本次成功率为 {{ trial.chance }}%，护劫丹会保留。请选择「不用护劫丹」。</p>
          <p v-else-if="!trial.guaranteed">{{ options.length ? '点选丹药，比较本次成功率。' : '行囊暂无本境护劫丹，可选「不用护劫丹」。' }}</p>
        </div>
        <button class="cult-primary" type="button" :disabled="!canConfirm" @click="attempt">确认渡劫</button>
      </div>
    </section>
    <details class="trial-supplies">
      <summary>历练补给与自动服药</summary>
      <div class="supplies-body">
        <p>历练{{ player.hunting ? '进行中' : '已暂停' }}，离线最多累计 {{ catalog.offlineHours }} 小时。</p>
        <template v-if="realm">
          <h3>每小时收获</h3>
          <ul class="hourly-loot" aria-label="每小时历练物资">
            <li tabindex="0" :data-item-name="realm.herbName" :aria-description="`每满一小时得 ${catalog.hunt.herb} 份。遇到药脉（${catalog.hunt.veinChance}%）时另得 ${catalog.hunt.veinHerb} 份。`"><MaterialIcon kind="herb" :realm="player.realm" /> {{ realm.herbName }} × {{ catalog.hunt.herb }}</li>
            <li tabindex="0" :data-item-name="realm.beastName" :aria-description="materialDescription(catalog, 'beast', player.realm)"><MaterialIcon kind="beast" :realm="player.realm" /> {{ realm.beastName }} × {{ catalog.hunt.beast }}</li>
            <li tabindex="0" :data-item-name="catalog.catalysts[0]" :aria-description="`每满一小时得 ${catalog.hunt.common} 份。遇到药脉（${catalog.hunt.veinChance}%）时另得 ${catalog.hunt.veinCommon} 份。`"><MaterialIcon kind="catalyst" :grade="0" /> {{ catalog.catalysts[0] }} × {{ catalog.hunt.common }}</li>
            <li tabindex="0" data-item-name="灵石" :aria-description="materialDescription(catalog, 'stones', player.realm)"><MaterialIcon kind="stones" /> 灵石 × {{ realm.stoneRate }}</li>
          </ul>
          <small><span tabindex="0" data-item-name="灵宠兽粮" :aria-description="materialDescription(catalog, 'food', player.realm)"><MaterialIcon kind="food" /> 灵宠兽粮 ×1</span> · 每 {{ catalog.hunt.foodHours }} 个巡猎小时</small>
        </template>
        <button @click="emit('map', player.expedition?.region ?? player.realm)">查看历练安排</button>
        <p v-if="player.buffs.spiritMs > 0"><PillIcon pill="spirit" />
          <template v-if="player.buffs.spiritRealmPercent">聚灵丹 · {{ spiritHours }} 个有效巡猎小时最多补本境修为 {{ player.buffs.spiritRealmPercent }}%</template>
          <template v-else>聚灵丹 · 修炼速度 +{{ player.buffs.spiritPct }}%</template>
          · 还需巡猎 {{ Math.ceil(player.buffs.spiritMs / 60000) }} 分钟
        </p>
        <p v-if="player.buffs.treasureMs > 0"><PillIcon pill="treasure" /> 寻珍抽取率 {{ player.buffs.treasurePct }}% · 剩余 {{ (player.buffs.treasureMs / 3600000).toFixed(1) }} 巡猎小时</p>
        <p v-if="player.buffs.wardPercent"><PillIcon pill="ward" /> 金甲丹 · 下次本境首领反击减伤 {{ player.buffs.wardPercent }}%</p>
        <p v-if="player.buffs.forageHerb"><PillIcon pill="forage" /> 采芝丹 · 下次本境有奖奇遇额外获得 {{ player.buffs.forageHerb }} 份灵植</p>
        <details><summary><PillIcon pill="heal" :grade="player.autoheal.grade" /> 自动服用回春丹 · {{ player.autoheal.threshold ? '气血 ≤ ' + player.autoheal.threshold + '%' : '关闭' }}</summary>
          <label>气血降至此百分比或更低时服用（0 关闭）
            <input v-model.number="healThreshold" type="number" min="0" max="99" step="1">
          </label>
          <label>回春丹品质<select v-model="healGrade">
            <option v-for="(name, i) in catalog.grades" :key="i" :value="i">{{ name }}</option>
          </select></label>
          <button :disabled="locked || !Number.isInteger(healThreshold) || healThreshold < 0 || healThreshold > 99 || (healGrade === player.autoheal.grade && healThreshold === player.autoheal.threshold)" @click="emit('command', { action: 'autoheal', threshold: healThreshold, grade: healGrade })">保存服药设置</button>
        </details>
      </div>
    </details>
  </div>
</template>

<style scoped>
.trial-layout { display: grid; gap: .75rem; --pill-size: 1.6rem; }
.trial-layout :deep(.pill-icon) { vertical-align: middle; }
.trial-scene {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .9rem;
  min-height: 9rem;
  box-sizing: border-box;
  padding: 1.05rem clamp(1rem, 3vw, 1.85rem);
  border-radius: .6rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-line));
  color: #faf5e5;
  background: #234137;
}
.trial-scene img, .trial-scene::after { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.trial-sky-art { object-fit: cover; object-position: 50% 35%; }
.trial-realm-art { object-fit: cover; object-position: 50% 43%; opacity: .34; mix-blend-mode: soft-light; }
.trial-scene::after { content: ''; background: linear-gradient(90deg, rgba(19, 41, 35, .86), rgba(24, 52, 43, .42) 52%, rgba(19, 41, 35, .86)); }
.trial-state > span, .trial-rate > span { font-size: .83rem; color: #efdfae; }
.trial-state h2 { color: #fff9e8; font: 650 clamp(1.5rem, 3vw, 2.15rem)/1.3 var(--cult-display); margin: .2rem 0; }
.trial-state p, .trial-countdown { font-size: .9rem; margin: .12rem 0; }
.trial-countdown b { font-variant-numeric: tabular-nums; color: #ffdf96; }
.trial-rate {
  text-align: center;
  flex: none;
  padding: .55rem .9rem;
  border-radius: .55rem;
  border: 1px solid rgba(235, 206, 141, .52);
  background: rgba(18, 40, 34, .68);
  backdrop-filter: blur(4px);
}
.trial-scene .trial-rate[data-item-name]:hover { background: #1f3b32; }
.trial-odds { display: block; color: #ffecb6; font: 650 clamp(1.55rem, 3vw, 2.4rem)/1.2 var(--cult-display); font-variant-numeric: tabular-nums; white-space: nowrap; }
.trial-odds i { font: inherit; font-size: .64em; color: #f1eddc; }
.trial-guards {
  container-type: inline-size;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 42%, var(--cult-line));
  border-radius: .55rem;
  padding: .85rem 1.05rem;
  background: var(--cult-paper-elevated);
  min-width: 0;
}
.trial-guards header, .trial-decision { display: flex; align-items: center; justify-content: space-between; gap: .6rem; }
.trial-guards h3 { margin: 0; }
.trial-guards header button { font-size: .85rem; padding: .25rem .5rem; }
.guard-choices { display: grid; grid-template-columns: repeat(9, minmax(0, 6.4rem)); gap: .4rem; margin: .65rem 0 .8rem; }
.guard-choices button {
  --pill-size: 2.8rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: .12rem;
  position: relative;
  padding: .38rem .15rem;
  min-height: 5.2rem;
  border-radius: .45rem;
  font-size: .77rem;
  line-height: 1.25;
  background: var(--cult-paper-deep);
  color: var(--cult-ink);
}
.guard-choices button[aria-pressed="true"] {
  border-color: var(--cult-jade);
  box-shadow: inset 0 0 0 1px var(--cult-jade), 0 2px 8px rgba(24, 51, 43, .12);
  background: var(--fp-primary-soft);
}
.guard-choices button[aria-disabled="true"] { opacity: .65; cursor: help; }
.guard-choices small { font-size: .71rem; line-height: 1.05; margin: 0; }
.guard-stock { position: absolute; top: .2rem; right: .3rem; font-size: .67rem; font-variant-numeric: tabular-nums; }
.empty-guard { display: grid; place-items: center; margin: .22rem 0; width: 2.1rem; height: 2.1rem; border: 1px dashed var(--cult-line); border-radius: 50%; color: var(--cult-reading); font: 500 1.1rem var(--cult-display); }
.trial-decision { border-top: 1px solid var(--cult-line); padding-top: .65rem; }
.trial-decision p { margin: .08rem 0 0; font-size: .83rem; color: var(--cult-reading); }
.trial-decision button { flex: none; min-width: 7em; }
details.trial-supplies { margin: 0; border-block-start: 1px solid var(--cult-line); }
.trial-supplies > summary { padding: .6rem .2rem; color: var(--cult-jade); font-weight: 600; }
.supplies-body { padding: .15rem .5rem .45rem; }
.hourly-loot { display: flex; flex-wrap: wrap; gap: .35rem .8rem; list-style: none; padding: 0; margin: .5rem 0; }
.hourly-loot li { display: inline-flex; align-items: center; gap: .25rem; font-variant-numeric: tabular-nums; }
@container (max-width: 45rem) {
  .guard-choices button { padding-inline: .06rem; font-size: .74rem; }
}
@container (max-width: 40rem) {
  .guard-choices { grid-template-columns: repeat(5, minmax(0, 6.4rem)); }
  .guard-choices:has(> :nth-child(9)) > :nth-child(6) { grid-column-start: 2; }
  .guard-choices:not(:has([data-guard-key="none"])) { grid-template-columns: repeat(4, minmax(0, 6.4rem)); }
}
@media (max-height: 670px) and (min-width: 651px) {
  .trial-layout { gap: .45rem; }
  .trial-scene { min-height: 6.1rem; padding-block: .65rem; }
  .guard-choices button { --pill-size: 2.2rem; min-height: 4.3rem; }
}
</style>
