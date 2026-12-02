<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationPortraitVariant, CultivationInput, CultivationState } from '@/api/v3-cultivation'
import MeditationDais from './MeditationDais.vue'
import FormationStone from './FormationStone.vue'
import WorkshopTabs from './WorkshopTabs.vue'

const props = defineProps<{ variant?: CultivationPortraitVariant; catalog: CultivationCatalog; player: CultivationState; locked: boolean; compact?: boolean }>()
const emit = defineEmits<{ open: []; map: [region: number]; command: [input: CultivationInput] }>()
const formation = computed(() => props.player.formation)
const quote = computed(() => formation.value?.next)
const rooms = ['修行与升阵', '九重加成'] as const
const room = ref<typeof rooms[number]>('修行与升阵')
const numerals = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
const tierName = (level: number) => (numerals[level] ?? level) + '重'
const amount = (n: number) => n.toLocaleString('zh-CN')
const ascendedNoteId = useId()
const dayMs = 86_400_000n
function duration(ms: number) {
  if (ms === 0) return '0 分钟'
  const minutes = Math.floor(ms / 60_000)
  if (!minutes) return '不足 1 分钟'
  const h = Math.floor(minutes / 60), m = minutes % 60
  return [h && h + ' 小时', m && m + ' 分钟'].filter(Boolean).join(' ')
}
const remaining = computed(() => !formation.value?.level ? '尚未布阵' : formation.value.remainingMs
  ? '今日余 ' + duration(formation.value.remainingMs) : '今日阵时已用完')
const remainingPercent = computed(() => {
  const daily = props.catalog.formation?.dailyMs ?? 0
  if (!formation.value?.level || daily <= 0) return 0
  return Math.max(0, Math.min(100, (formation.value.remainingMs / daily) * 100))
})
const nextRealm = computed(() => props.catalog.realms.find(r => r.id === quote.value?.realm)?.name)
const realm = computed(() => props.catalog.realms.find(r => r.id === props.player.realm))
const tiers = computed(() => {
  const directory = props.catalog.formation
  if (!directory) return []
  const daily = props.player.ascended ? 0 : props.player.daily
  return [...directory.levels].sort((a, b) => a.level - b.level).map(tier => ({
    ...tier,
    realmName: props.catalog.realms.find(r => r.id === tier.realm)?.name,
    // 按角色当前境界、用满当日阵时计算；整点修为按服务端口径取整。
    daily: Number.isSafeInteger(daily) && daily >= 0
      ? BigInt(daily) * BigInt(tier.percent) * BigInt(directory.dailyMs) / (100n * dayMs) : undefined,
  }))
})
const entryFee = computed(() => {
  if (props.player.trial.opened || props.player.ascended || !realm.value || props.player.inventory.some(
    s => s.realm === props.player.realm && s.pill === 'entry' && s.quantity > 0)) return
  const recipe = props.catalog.pills.find(p => p.id === 'entry')
  if (recipe) return recipe.feeUnits * realm.value.stoneRate
})
const balance = computed(() => props.player.stones - (quote.value?.cost ?? 0))
const canUpgrade = computed(() => !!quote.value?.unlocked && balance.value >= 0 && !props.locked)
type Upgrade = Extract<CultivationInput, { action: 'formation-upgrade' }>
const confirmation = ref<Upgrade>()
const cancelButton = ref<HTMLButtonElement>()
const previewButton = ref<HTMLButtonElement>()
watch(room, () => { confirmation.value = undefined })
watch([() => props.player.realm, () => props.player.ascended, () => formation.value?.level, () => quote.value?.level, () => quote.value?.realm,
  () => quote.value?.percent, () => quote.value?.cost, () => quote.value?.dailyGain, () => quote.value?.unlocked],
  () => { confirmation.value = undefined }, { flush: 'sync' })
async function preview() {
  if (!canUpgrade.value || !quote.value) return
  confirmation.value = { action: 'formation-upgrade', level: quote.value.level, cost: quote.value.cost, realm: props.player.realm,
    ...(quote.value.ascended === undefined ? {} : { ascended: quote.value.ascended }) }
  await nextTick()
  cancelButton.value?.focus()
}
async function cancel() {
  confirmation.value = undefined
  await nextTick()
  previewButton.value?.focus()
}
function upgrade() {
  const chosen = confirmation.value
  if (!canUpgrade.value || !chosen || chosen.level !== quote.value?.level || chosen.cost !== quote.value.cost || chosen.realm !== props.player.realm) return
  confirmation.value = undefined
  emit('command', chosen)
}
</script>

<template>
  <template v-if="formation && catalog.formation">
    <WorkshopTabs v-if="!compact" v-model="room" :options="rooms" label="聚灵阵用途" />
    <button v-if="compact" type="button" class="formation-entry" aria-haspopup="dialog" @click="emit('open')">
      <FormationStone class="formation-icon" :level="formation.level" :active="formation.mode === 'meditate'" />
      <span><strong>{{ formation.level ? tierName(formation.level) : '' }}聚灵阵</strong><small>{{ remaining }}</small></span>
    </button>
    <div v-else-if="room === '修行与升阵'" class="formation-room" role="tabpanel" :aria-label="room">
      <section class="formation-dais" aria-label="当前阵法">
        <MeditationDais :variant="variant" v-if="formation.mode === 'meditate'" class="formation-art" :catalog="catalog" :gear="player.gear" :level="formation.level" />
        <FormationStone v-else class="formation-art" :level="formation.level" />
        <h3>{{ formation.level ? tierName(formation.level) + '聚灵阵' : '尚未布阵' }}</h3>
        <p>{{ formation.mode === 'hunt' ? '外出巡猎中' : formation.mode === 'meditate' ? '洞府打坐中' : '修行已暂停' }}<template v-if="formation.level && !player.ascended"> · 加速 {{ formation.percent }}%</template></p>
      </section>
      <div class="formation-work">
        <section class="formation-card" aria-label="今日修行">
          <h3>今日阵时</h3>
          <p class="formation-remaining">{{ formation.level ? remaining : '布阵后，每日可加速 ' + duration(catalog.formation.dailyMs) }}</p>
          <div v-if="formation.level" class="formation-meter" aria-hidden="true"><i :style="{ width: remainingPercent + '%' }"></i></div>
          <small v-if="player.ascended">已飞升，可继续打坐观阵。</small>
          <small v-else>打坐与巡猎共用阵时，北京时间零点恢复。打坐只涨人物修为，离线最多结算 {{ catalog.offlineHours }} 小时。</small>
          <div class="formation-actions">
            <button type="button" :disabled="locked" @click="emit('command', { action: 'meditate', active: formation.mode !== 'meditate' })">
              {{ formation.mode === 'meditate' ? '暂停打坐' : formation.mode === 'hunt' ? '转为打坐' : '开始打坐' }}
            </button>
            <button v-if="formation.mode === 'meditate' && player.expedition" type="button" :disabled="locked" @click="emit('command', { action: 'hunt', active: true })">继续上次巡猎</button>
            <button type="button" @click="emit('map', player.expedition?.region ?? player.realm)">{{ formation.mode === 'hunt' ? '查看巡猎路线' : '选择巡猎路线' }}</button>
          </div>
        </section>
        <section v-if="quote" class="formation-level formation-card" aria-label="升阵预览">
          <h3>{{ formation.level ? '升至' : '布下' }}{{ tierName(quote.level) }}聚灵阵</h3>
          <dl>
            <div v-if="player.ascended"><dt>阵盘外观</dt><dd>{{ tierName(quote.level) }}聚灵阵</dd></div>
            <template v-else>
              <div><dt>自然修为加速</dt><dd><b>{{ formation.percent }}% → {{ quote.percent }}%</b></dd></div>
              <div><dt>每天比现在多得</dt><dd><strong>+{{ amount(quote.dailyGain) }}</strong> 修为</dd></div>
            </template>
            <div><dt>本次花费</dt><dd>{{ amount(quote.cost) }} 灵石</dd></div>
          </dl>
          <p v-if="player.ascended" :id="ascendedNoteId">已飞升，本次升阵仅改变阵盘外观，<strong>修为加成为 0</strong>。</p>
          <small v-else>按本境每日用满 {{ duration(catalog.formation.dailyMs) }} 计算。升阵从确认后生效。</small>
          <p v-if="!quote.unlocked">{{ nextRealm ? '修到' + nextRealm + '解锁' : '当前境界尚未解锁' }}</p>
          <p v-else-if="balance < 0">持有 {{ amount(player.stones) }} 灵石，还缺 {{ amount(-balance) }}。</p>
          <template v-else>
            <p>升阵后剩余 <b>{{ amount(balance) }}</b> 灵石。</p>
            <small v-if="entryFee !== undefined && balance < entryFee" class="reserve-note">留足{{ realm?.entryName }}炉费 {{ amount(entryFee) }} 灵石，还差 {{ amount(entryFee - balance) }}。</small>
          </template>
          <div class="formation-actions">
            <template v-if="confirmation">
              <button ref="cancelButton" type="button" @click="cancel">暂不升阵</button>
              <button type="button" class="cult-primary" :disabled="!canUpgrade" :aria-describedby="player.ascended ? ascendedNoteId : undefined" @click="upgrade">确认花费 {{ amount(confirmation.cost) }} 灵石</button>
            </template>
            <button v-else ref="previewButton" type="button" class="cult-primary" :disabled="!canUpgrade" @click="preview">{{ formation.level ? '升级阵法' : '布置阵法' }}</button>
          </div>
        </section>
        <p v-else>阵法已达最高重。</p>
      </div>
    </div>
    <section v-else role="tabpanel" :aria-label="room" class="formation-overview">
      <p v-if="!tiers.length" role="status">当前阵法目录暂未提供各重加成。</p>
      <template v-else>
        <div role="region" aria-label="各重阵法对照" tabindex="0" class="tier-scroll">
          <table>
            <caption v-if="player.ascended">已飞升，各重阵法的每日额外修为均为 0。</caption>
            <caption v-else>按{{ realm?.name ?? '本境' }}自然修为，每日用满 {{ duration(catalog.formation.dailyMs) }}，与未布阵相比。</caption>
            <thead><tr><th scope="col">阵法</th><th scope="col">解锁境界</th><th scope="col">阵时加速</th><th scope="col">每日额外修为</th><th scope="col">升至该重所需灵石</th></tr></thead>
            <tbody>
              <tr v-for="tier in tiers" :key="tier.level" :class="{ current: tier.level === formation.level }">
                <th scope="row">{{ tierName(tier.level) }}
                  <small v-if="tier.level === formation.level">当前</small>
                  <small v-else-if="tier.level === quote?.level">下一重</small>
                </th>
                <td>{{ tier.realmName ?? '未提供' }}</td>
                <td>+{{ tier.percent }}%</td>
                <td>{{ tier.daily === undefined ? '未提供' : '+' + tier.daily.toLocaleString('zh-CN') }}</td>
                <td>{{ amount(tier.cost) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <small v-if="!player.ascended && player.xp >= player.threshold">当前修为已满，表中为用满阵时的理论加成。</small>
      </template>
    </section>
  </template>
</template>

<style scoped>
.cultivation .formation-entry { display: inline-flex; align-items: center; gap: .45rem; justify-self: start; grid-column: 1; text-align: start; padding: .12rem .65rem .12rem .2rem; background: #16342ee8; color: #fff7df; border-color: #ccb77d9c; }
.formation-entry .formation-icon { flex: none; width: 2.45rem; height: 2.45rem; }
.formation-entry strong, .formation-entry small { display: block; }
.cultivation .formation-entry small { margin: 0; color: #e4dbc2; font-size: .75rem; }
.formation-room { display: grid; grid-template-columns: minmax(12rem,.85fr) minmax(17rem,1.15fr); gap: clamp(.8rem,2.4vw,1.75rem); }
.formation-room, .formation-overview { margin-top: .65rem; }
.tier-scroll { max-height: 58vh; overflow: auto; scrollbar-width: thin; }
.tier-scroll:focus-visible { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.tier-scroll table { width: 100%; font-size: .9rem; font-variant-numeric: tabular-nums; }
.tier-scroll caption { font-weight: 400; color: var(--cult-reading); }
.tier-scroll :is(th,td) { padding: .35rem .55rem; white-space: nowrap; }
.tier-scroll :is(th,td):nth-child(n+3) { text-align: end; }
.tier-scroll thead { position: sticky; top: 0; z-index: 1; background: var(--fp-surface-subtle); }
.tier-scroll th[scope=row] { font-family: var(--cult-display); color: var(--cult-ink); }
.tier-scroll small { display: inline-block; font: 500 .73rem/1.2 system-ui, sans-serif; margin: 0 0 0 .25rem; color: var(--cult-jade); }
.tier-scroll .current { background: var(--fp-primary-soft); }
.formation-dais {
  display: grid;
  align-content: center;
  justify-items: center;
  padding: 1.1rem;
  text-align: center;
  border-radius: .65rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 55%, var(--cult-line));
  background: radial-gradient(ellipse at center, #526c58, #213c34 74%);
  box-shadow: inset 0 0 0 2px rgba(215, 190, 132, .22);
}
.formation-dais > .formation-art { width: min(92%, 17rem); height: auto; aspect-ratio: 1; object-fit: contain; }
.cultivation .formation-dais h3 { margin: .25rem 0; color: #fff1c9; font: 650 1.45rem/1.3 var(--cult-display); }
.cultivation .formation-dais p { color: #f4e9cd; margin: .15rem 0; }
.formation-work { align-self: center; min-width: 0; display: grid; gap: .75rem; }
.formation-card {
  padding: .8rem .95rem;
  border-radius: .55rem;
  border: 1px solid color-mix(in srgb, var(--cult-gilt) 40%, var(--cult-line));
  background: linear-gradient(180deg, var(--cult-paper-elevated), var(--cult-paper));
}
.formation-work h3 { margin: 0 0 .35rem; font-size: 1.08rem; }
.formation-work p { margin: .28rem 0; }
.formation-remaining { font-weight: 650; color: var(--cult-ink); }
.formation-meter {
  height: .38rem;
  margin: .35rem 0 .45rem;
  border-radius: 999px;
  background: var(--cult-paper-deep);
  overflow: hidden;
}
.formation-meter i { display: block; height: 100%; background: linear-gradient(90deg, var(--cult-jade), var(--cult-gilt)); }
.formation-level dl { display: grid; gap: .25rem; margin: .5rem 0; }
.formation-level dl div {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .3rem 1rem;
  padding: .24rem .45rem;
  border-radius: .32rem;
  background: var(--cult-paper-deep);
}
.formation-level dt { color: var(--cult-reading); }
.formation-level dd { margin: 0; font-variant-numeric: tabular-nums; color: var(--cult-ink); }
.formation-level dd strong { color: var(--cult-jade); }
.formation-actions { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .6rem; }
.cultivation .reserve-note { color: var(--cult-ink); }
@media (max-width: 620px) {
  .formation-room { grid-template-columns: 1fr; }
  .formation-dais { grid-template-columns: 4.5rem auto; justify-content: start; column-gap: .75rem; justify-items: start; padding: .6rem; }
  .formation-dais > .formation-art { width: 100%; grid-row: 1 / span 2; }
}
</style>
