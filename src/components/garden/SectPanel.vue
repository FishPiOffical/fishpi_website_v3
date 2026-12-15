<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { sectStages } from '@/api/garden-showcase'
import { useGardenAction, coins } from './WalletActions'
import SectVista from './SectVista.vue'
import '@/components/cultivation/cultivation.css'

const { store, submit, confirming } = useGardenAction()
const data = computed(() => store.sect)
const stages = computed(() => data.value ? sectStages(data.value) : [])
const project = computed(() => stages.value.find(stage => stage.current))
const balance = computed(() => store.wallet?.balance)
const amount = ref('')
const limit = computed(() => Math.min(project.value?.remaining ?? 0, balance.value ?? 0))
const quick = computed(() => [100, 500, 1000].filter(n => n < limit.value).concat(limit.value > 0 ? [limit.value] : []))
const valid = computed(() => /^[1-9]\d{0,5}$/.test(amount.value) && Number(amount.value) <= limit.value)
const locked = computed(() => confirming.value || store.loading || store.busy || !!store.pending || !store.identity)
watch([() => store.identity, () => data.value?.guild?.id, () => project.value?.id], () => { amount.value = '' }, { flush: 'sync' })
async function donate() {
  const guild = data.value?.guild, stage = project.value
  if (!guild || !stage || locked.value || !valid.value) return
  const n = Number(amount.value)
  if (await submit('确认捐献', '向「' + guild.name + '」的' + stage.name + '捐献 ' + coins(n) + ' 游园币。捐献后无法退回。', 'sect-donate',
    { guildId: guild.id, project: stage.id, amount: n })) amount.value = ''
}
</script>

<template>
  <section v-if="data" class="sect-panel cultivation fp-page">
    <div class="garden-title"><h2>宗门营造</h2><RouterLink to="/cultivation?tab=sect">{{ data.guild ? '返回宗门' : '加入宗门' }} ↗</RouterLink></div>
    <p v-if="!data.guild">加入或创建宗门后，可与同门共同营造山门、大殿和秘境。</p>
    <template v-else>
      <SectVista :data="data" />
      <div class="sect-achievements">
        <span>全宗已捐 <b>{{ coins(data.total) }}</b></span>
        <span>我的贡献 <b>{{ coins(data.mine) }}</b></span>
        <strong v-if="data.title">{{ data.title }}</strong>
      </div>
    </template>
    <div class="garden-columns">
      <ol>
        <li v-for="stage in stages" :key="stage.id" :class="{ active: stage.current && data.guild }">
          <div class="garden-title"><b>{{ stage.name }}</b><span>{{ !stage.remaining ? '已落成' : stage.current && data.guild ? '营造中' : coins(stage.price) + ' 币' }}</span></div>
          <template v-if="stage.current && data.guild">
            <progress :aria-label="stage.name" :value="stage.paid" :max="stage.price" />
            <small>{{ coins(stage.paid) }} / {{ coins(stage.price) }} · 还差 {{ coins(stage.remaining) }} 币</small>
          </template>
        </li>
      </ol>
      <div v-if="data.guild">
        <form v-if="project" @submit.prevent="donate">
          <label>捐给{{ project.name }}<input v-model.trim="amount" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="请输入游园币数量" :disabled="locked"></label>
          <div class="sect-quick">
            <button v-for="value in quick" :key="value" type="button" :disabled="locked" @click="amount = String(value)">{{ coins(value) }}</button>
          </div>
          <small v-if="balance === undefined">暂未读到钱包余额</small>
          <small v-else-if="!limit">游园币余额不足</small>
          <small v-else>本次可捐 1 至 {{ coins(limit) }} 币</small>
          <button class="cult-primary" type="submit" :disabled="locked || !valid">捐献游园币</button>
          <small>仅用于宗门景观，退出或解散后不返还。贡献保留在原宗门。</small>
        </form>
        <h3 v-else>五处景观均已落成</h3>
        <small>本门累计贡献 1 / 1,000 / 10,000 币，可依次获得开山同道、筑殿巧匠、护山元老称号。</small>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sect-panel.cultivation { margin:0; width:100%; min-width:0; max-width:none; box-sizing:border-box; --fp-bg:var(--cult-paper-elevated); }
.sect-panel .garden-title { font-family:var(--cult-display); color:var(--cult-ink); }
.sect-panel a { color:var(--cult-jade); }
.sect-panel ol { margin:0; padding:0; list-style:none; font-variant-numeric:tabular-nums; }
.sect-panel li { padding:.7rem .9rem; border-bottom:1px solid var(--cult-line); }
.sect-panel li.active { background:var(--fp-primary-soft); box-shadow:inset .19rem 0 var(--cult-jade); }
.sect-achievements, .sect-quick { display:flex; flex-wrap:wrap; gap:.65rem; align-items:center; }
.sect-achievements { margin:1rem 0; }
.sect-achievements strong { border:1px solid var(--cult-gilt); padding:.12rem .5rem; color:var(--cult-cinnabar); font-family:var(--cult-display); }
.sect-panel form { min-width:0; }
.sect-panel label input { width:100%; min-width:0; }
.sect-quick button { padding:.3rem .52rem; }
.sect-panel .cult-primary { margin-block:.4rem; width:100%; }
</style>
