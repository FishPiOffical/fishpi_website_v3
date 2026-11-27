<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AlchemyPanel from '@/components/cultivation/AlchemyPanel.vue'
import EquipmentPanel from '@/components/cultivation/EquipmentPanel.vue'
import GroveCompanion from '@/components/cultivation/GroveCompanion.vue'
import CultivationLook from '@/components/cultivation/CultivationLook.vue'
import JourneyPanel from '@/components/cultivation/JourneyPanel.vue'
import JourneyPage from '@/components/cultivation/JourneyPage.vue'
import RubbingPanel from '@/components/cultivation/RubbingPanel.vue'
import TrialPanel from '@/components/cultivation/TrialPanel.vue'
import WorldPanel from '@/components/cultivation/WorldPanel.vue'
import { useCultivationStore } from '@/stores/cultivation'
import { usePageSeo } from '@/composables/usePageSeo'
import { useAuthStore } from '@/stores/auth'

usePageSeo(() => ({ title: '灵宠修仙', path: '/cultivation', robots: 'noindex' }))
const game = useCultivationStore(), auth = useAuthStore()
const tabs = ['洞府', '丹房', '行囊', '炼器坊', '大地图', '山海驿站', '宗门'] as const
const tab = ref<typeof tabs[number]>('洞府'), mounted = ref(false)
const mapPreview = ref<number>()
const alchemyPill = ref('qi'), alchemyGrade = ref(0)
function openMap(region: number) {
  mapPreview.value = region
  tab.value = '大地图'
}
const framed = computed(() => game.state?.journey.pages.find(p => p.region + '/' + p.route === game.state?.journey.framed))
const locked = computed(() => game.busy || !!game.pending || game.loading || !!game.readError)
const pollInterval = 15_000
let timer: ReturnType<typeof setTimeout> | undefined
function refresh() {
  if (mounted.value && auth.isLoggedIn && !game.busy && !game.loading && !document.hidden) {
    void game.load({ background: tab.value === '山海驿站' })
  }
}
function autoRefresh() {
  if (!game.pending) refresh()
}
function schedule() {
  clearTimeout(timer)
  const state = game.state
  if (!mounted.value || !state || document.hidden || !auth.isLoggedIn || game.loading || game.busy || game.pending) return
  // 短时读错保留上次驿站快照，从这次失败起等待；旧邀请的到期时间可能已经过去。
  if (game.readError) {
    if (tab.value === '山海驿站') timer = setTimeout(autoRefresh, pollInterval)
    return
  }
  const deadlines: number[] = []
  if (tab.value === '大地图' || tab.value === '山海驿站') deadlines.push(state.serverNow + pollInterval)
  if (tab.value === '大地图') deadlines.push(state.world.nextAttackAt, state.world.nextExploreAt, ...state.world.monsters.map(m => m.respawnAt))
  if (tab.value === '洞府') deadlines.push(state.trial.readyAt, state.journey.plot?.readyAt ?? 0)
  if (tab.value === '山海驿站') deadlines.push(...state.journey.incoming.map(i => i.expiresAt), state.journey.outgoing?.expiresAt ?? 0)
  const next = Math.min(...deadlines.filter(t => t > state.serverNow))
  const estimatedNow = state.serverNow + Math.max(0, Date.now() - game.receivedAt)
  if (Number.isFinite(next)) timer = setTimeout(autoRefresh, Math.max(500, Math.min(2147483647, next - estimatedNow + 100)))
}
function visibility() { if (document.hidden) clearTimeout(timer); else autoRefresh() }
function realmPercent(xp: number, threshold: number) {
  if (threshold <= 0) return '未知'
  const hundredths = Math.floor(xp * 10000 / threshold)
  return xp > 0 && hundredths === 0 ? '不足 0.01%' : (hundredths / 100) + '%'
}
watch(() => game.owner, () => {
  mapPreview.value = undefined
  alchemyPill.value = 'qi'
  alchemyGrade.value = 0
  tab.value = '洞府'
  refresh()
}, { flush: 'post' })
watch(tab, name => {
  if (name !== '大地图') mapPreview.value = undefined
  if (game.state && (game.readError || Date.now() - game.receivedAt >= pollInterval)) autoRefresh()
})
watch([tab, () => game.state, () => game.loading, () => game.busy, () => game.pending], schedule, { flush: 'post' })
onMounted(() => {
  mounted.value = true
  autoRefresh()
  document.addEventListener('visibilitychange', visibility)
})
onBeforeUnmount(() => { mounted.value = false; clearTimeout(timer); document.removeEventListener('visibilitychange', visibility) })
</script>

<template>
  <main class="cultivation fp-page fp-page--wide fp-ui">
    <header class="cult-header">
      <div><RouterLink to="/games">游戏 / 鱼游</RouterLink><h1>灵宠修仙</h1></div>
      <button v-if="mounted && auth.isLoggedIn" :disabled="game.loading || game.busy" @click="refresh">刷新洞府</button>
    </header>
    <p v-if="mounted && auth.initialized && !auth.isLoggedIn"><RouterLink to="/login?redirect=/cultivation">登录后进入洞府</RouterLink></p>
    <p v-else-if="!mounted || (!game.state && !game.readError)" role="status">正在读取洞府…</p>
    <p v-if="game.readError" role="alert">{{ game.readError }} <button :disabled="game.loading" @click="refresh">重新读取</button></p>
    <p v-if="game.message" role="status" class="cult-notice">{{ game.message }}</p>
    <button v-if="game.pending && !game.busy" @click="game.retry()">核对原操作</button>
    <template v-if="mounted && game.state && game.catalog">
      <section class="cult-summary">
        <div><span>个人境界</span><h2>{{ game.state.ascended ? '飞升' : game.state.stageName }}</h2></div>
        <div><span>灵石</span><strong>{{ game.state.stones.toLocaleString() }}</strong></div>
        <div><span>气血</span><strong>{{ game.state.hp.toLocaleString() }} / {{ game.state.maxHp.toLocaleString() }}</strong></div>
        <div class="cult-xp"><label for="cult-xp">本境修为 <b>{{ game.state.xp.toLocaleString() }} / {{ game.state.threshold.toLocaleString() }}</b></label>
          <progress id="cult-xp" :max="game.state.threshold" :value="game.state.xp"></progress>
          <small>每日自然修为 {{ game.state.daily.toLocaleString() }} · 本境丹药修为加成已用 {{ realmPercent(game.state.bonusUsed, game.state.threshold) }}（上限 {{ realmPercent(game.state.bonusLimit, game.state.threshold) }}）</small>
        </div>
      </section>
      <nav class="cult-nav" aria-label="修仙玩法"><button v-for="name in tabs" :key="name" :aria-current="tab === name ? 'page' : undefined" @click="tab = name">{{ name }}</button></nav>
      <div :key="game.owner">
        <template v-if="tab === '洞府'">
          <div class="cult-panel"><h2>我的洞府</h2><CultivationLook :catalog="game.catalog" :outfit="game.state.gear.equipped.outfit" :dye="game.state.gear.equipped.dye" />
            <template v-if="framed"><h3>悬挂画页</h3><JourneyPage :page="framed" :catalog="game.catalog" /></template>
          </div>
          <GroveCompanion :world="game.state.world" :catalog="game.catalog" :realm="game.state.realm" @visit="openMap" />
          <TrialPanel :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
          <JourneyPanel garden @show-region="openMap" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
          <RubbingPanel :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
          <details class="cult-panel"><summary>九境修行表</summary><div class="cult-scroll"><table>
            <thead><tr><th scope="col">境界</th><th scope="col">层数</th><th scope="col">修满所需修为</th><th scope="col">基础突破率</th></tr></thead>
            <tbody><tr v-for="r in game.catalog.realms" :key="r.id"><th scope="row">{{ r.name }}</th><td>{{ r.stages }}</td><td>{{ r.threshold.toLocaleString() }}</td><td>{{ r.base }}%</td></tr></tbody>
          </table></div></details>
          <section class="cult-panel"><h2>近期修行记录</h2>
            <p v-if="!game.state.recent.length">还没有修行记录。</p>
            <ol v-else class="cult-list"><li v-for="(entry, index) in game.state.recent" :key="entry.at + '-' + index">
              <span>{{ typeof entry.result.message === 'string' ? entry.result.message : entry.action }}</span>
              <time :datetime="new Date(entry.at).toISOString()">{{ new Date(entry.at).toLocaleString('zh-CN') }}</time>
            </li></ol>
          </section>
        </template>
        <AlchemyPanel v-else-if="tab === '丹房' || tab === '行囊'" v-model:pill="alchemyPill" v-model:grade="alchemyGrade"
          :catalog="game.catalog" :player="game.state" :locked="locked" :mode="tab" @command="game.submit" @show-region="openMap" />
        <EquipmentPanel v-else-if="tab === '炼器坊'" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
        <JourneyPanel v-else-if="tab === '山海驿站'" :catalog="game.catalog" :player="game.state" :locked="locked" @command="game.submit" />
        <WorldPanel v-else :initial-region="mapPreview" :catalog="game.catalog" :player="game.state" :locked="locked" :mode="tab" @command="game.submit" />
      </div>
    </template>
  </main>
</template>
<style src="@/components/cultivation/cultivation.css"></style>
