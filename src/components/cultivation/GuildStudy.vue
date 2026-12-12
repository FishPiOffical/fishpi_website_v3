<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cultivationImage, cultivationImageCss } from '@/utils/cultivationImages'
import type { CultivationCatalog, CultivationState, GuildStudyInput } from '@/api/v3-cultivation'
import { craftMaterialCost } from './materialDescription'
import MaterialCost from './MaterialCost.vue'

const props = defineProps<{
  catalog: CultivationCatalog
  player: CultivationState
  locked: boolean
  initialTheme?: number
  initialRealm?: number
}>()
const emit = defineEmits<{
  command: [input: GuildStudyInput]
  recipe: [theme: number, realm: number]
  gather: [realm: number, theme: number]
}>()
const guild = computed(() => props.player.world.guild)
const study = computed(() => guild.value?.study)
const rules = computed(() => props.catalog.world.guildStudy)
const guests = computed(() => props.catalog.world.themes.flatMap(t => {
  const project = study.value?.projects.find(p => p.theme === t.id)
  return project && t.id !== guild.value?.theme ? [{ ...t, ...project }] : []
}))
// 刷新后即使同门刚好完成了这张方，也留在原处，避免误把材料投给另一方。
const selected = ref(props.initialTheme ?? guests.value.find(p => !p.unlocked)?.id ?? guests.value[0]?.id)
const guest = computed(() => guests.value.find(g => g.id === selected.value))
const tiers = computed(() => props.catalog.realms.filter(r => r.id <= props.player.realm))
const realm = ref(props.initialRealm ?? tiers.value.find(r => rules.value &&
  craftMaterialCost(props.catalog, props.player, r.id, rules.value).affordable)?.id ?? tiers.value[0]?.id)
const cost = computed(() => rules.value && realm.value !== undefined
  ? craftMaterialCost(props.catalog, props.player, realm.value, rules.value) : undefined)
const source = computed(() => props.catalog.world.regions.find(r => r.id === realm.value))
const date = computed(() => props.player.world.daily.date)
const confirm = ref(false)
watch([selected, realm, date, () => guild.value?.id, () => guest.value?.unlocked, () => study.value?.contributedToday,
  () => cost.value?.affordable, () => cost.value?.credit, () => cost.value?.fee, () => rules.value?.herb, () => rules.value?.beast],
  () => { confirm.value = false }, { flush: 'sync' })
function contribute() {
  if (props.locked || !guild.value || !guest.value || guest.value.unlocked || !cost.value?.affordable
    || !study.value || study.value.contributedToday || realm.value === undefined) return
  if (!confirm.value) {
    confirm.value = true
    return
  }
  confirm.value = false
  emit('command', { action: 'guild-contribute', guildId: guild.value.id, theme: guest.value.id, realm: realm.value, date: date.value })
}
</script>
<template>
  <section v-if="study && rules && guest && realm !== undefined" class="research" aria-label="同门共建">
    <div>
      <header><h3>客席丹方</h3><span>每方集齐 {{ rules.goal }} 份，全宗可炼</span></header>
      <div class="guest-list">
        <button v-for="g in guests" :key="g.id" type="button" class="scroll" :aria-pressed="guest.id === g.id"
          :style="{ '--scene': cultivationImageCss('map-' + [0, 6, 7][g.id] + '.webp') }" @click="selected = g.id">
          <img :src="cultivationImage('guild-' + g.id + '.webp')" alt="" width="86" height="86">
          <span class="scroll-name">{{ g.name }}<strong>{{ g.recipe }}</strong></span>
          <span class="scroll-count">{{ g.unlocked ? '已开放' : g.count + ' / ' + rules.goal }}</span>
          <span class="thread" aria-hidden="true"><i v-for="n in rules.goal" :key="n" :class="{ filled: n <= g.count }"></i></span>
        </button>
      </div>
    </div>
    <div class="offering">
      <header><h3>{{ guest.recipe }}</h3><span>{{ guest.unlocked ? '客方已开放' : '还差 ' + (rules.goal - guest.count) + ' 份' }}</span></header>
      <template v-if="guest.unlocked">
        <div class="unsealed">
          <img :src="cultivationImage('guild-' + guest.id + '.webp')" width="92" height="92" alt="">
          <p>同门已集齐材料，可在丹坊炼制各境藏品。</p>
          <button type="button" class="cult-primary" @click="emit('recipe', guest.id, realm)">去丹坊炼制</button>
        </div>
      </template>
      <template v-else>
        <fieldset>
          <legend>选一境用料 · 各算一份</legend>
          <button v-for="tier in tiers" :key="tier.id" type="button" :aria-pressed="tier.id === realm" @click="realm = tier.id">{{ tier.name }}</button>
        </fieldset>
        <MaterialCost compact ingredient-label="共建一份" :catalog="catalog" :player="player" :realm="realm"
          :herb="rules.herb" :beast="rules.beast" :fee-units="rules.feeUnits" />
        <p v-if="study.contributedToday" class="today" role="status">今日已共建，明日可再出一份。</p>
        <template v-else>
          <p v-if="confirm" role="status">将消耗以上材料和 {{ cost?.fee.toLocaleString('zh-CN') }} 灵石，计入{{ guest.name }}。</p>
          <p v-else>每天可为一张客方出一份材料，北京时间零点刷新。</p>
          <div class="cult-actions">
            <button v-if="!cost?.affordable && source" type="button" @click="emit('gather', realm, guest.id)">去{{ source.name }}备料</button>
            <button v-else type="button" class="cult-primary" :disabled="locked || !cost?.affordable" @click="contribute">{{ confirm ? '确认交付' : '共建一份' }}</button>
            <button v-if="confirm" type="button" @click="confirm = false">取消</button>
          </div>
        </template>
      </template>
    </div>
  </section>
</template>
<style scoped>
.research { display: grid; grid-template-columns: 1fr 1.1fr; gap: clamp(.9rem, 3cqi, 2rem); margin-block-start: 1rem; }
.research header { display: flex; align-items: baseline; justify-content: space-between; gap: .35rem; flex-wrap: wrap; margin-bottom: .7rem; }
.research h3 { font: 650 1.17rem/1.4 var(--cult-display); color: var(--cult-ink); margin: 0; }
.research header span, .research p, .offering legend { font-size: .83rem; }
.guest-list { display: grid; gap: .65rem; }
.research button.scroll {
  display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: .4rem .65rem; width: 100%;
  border: 1px solid var(--cult-line); padding: .8rem; text-align: start;
  background: linear-gradient(100deg, var(--cult-paper-deep), color-mix(in srgb, var(--cult-paper-elevated) 94%, transparent) 52%, color-mix(in srgb, var(--cult-paper-deep) 70%, transparent)), var(--scene) center 55%/cover;
}
.research .scroll[aria-pressed=true] { border-color: var(--cult-jade); box-shadow: inset 0 0 0 2px var(--cult-paper-elevated), inset 0 0 0 3px var(--cult-gilt); }
.scroll img { width: clamp(3rem, 8cqi, 5.2rem); height: auto; grid-row: span 2; filter: drop-shadow(0 .2rem .25rem #173d2c25); }
.scroll-name { font-size: .8rem; color: var(--cult-reading); }
.scroll-name strong { display: block; color: var(--cult-ink); font: 650 clamp(1rem, 2.1cqi, 1.3rem)/1.5 var(--cult-display); }
.scroll-count { font-size: .82rem; color: var(--cult-jade-deep); font-variant-numeric: tabular-nums; }
.thread { display: flex; gap: .25rem; grid-column: 2 / -1; }
.thread i { flex: 1; height: .35rem; border-radius: 2px; background: var(--cult-line); }
.thread .filled { background: var(--cult-jade); box-shadow: 0 1px 0 var(--cult-gilt); }
.offering { border-inline-start: 1px solid var(--cult-line); padding-inline-start: clamp(.9rem, 3cqi, 2rem); }
.offering fieldset { min-width: 0; border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .24rem; }
.offering legend { padding: 0 0 .4rem; }
.offering fieldset button { padding: .32rem .5rem; font-size: .85rem; }
.offering fieldset button[aria-pressed=true] { border-color: var(--cult-jade); background: var(--fp-primary-soft); color: var(--cult-jade-deep); }
.offering .today { color: var(--cult-jade); font-weight: 650; }
.unsealed { text-align: center; padding-block: .5rem; border-block-start: 1px solid var(--cult-gilt-soft); }
@media (prefers-reduced-motion: no-preference) {
  .scroll img { transition: transform .2s ease; }
  .scroll:hover img { transform: scale(1.045); }
  .unsealed img { animation: open-formula .45s ease-out; }
  @keyframes open-formula { from { opacity: .3; transform: translateY(.4rem); } }
}
@container (max-width: 38rem) {
  .research { grid-template-columns: 1fr; }
  .offering { border: 0; padding: 0; }
  .research button.scroll { padding: .55rem; }
}
</style>
