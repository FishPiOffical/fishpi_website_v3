<script setup lang="ts">
import { onMounted, onScopeDispose, ref, shallowRef } from 'vue'
import { readCultivationRanking, type CultivationRanking } from '@/api/v3-cultivation'
import { useCultivationStore } from '@/stores/cultivation'
import { cultivationImageCss } from '@/utils/cultivationImages'
import VipNickname from '@/components/user/VipNickname.vue'

const game = useCultivationStore()
const report = shallowRef<CultivationRanking>()
const page = ref(1), loading = ref(false), error = ref('')
const numbers = new Intl.NumberFormat('zh-CN')
let active: AbortController | undefined
async function load(next: number) {
  active?.abort()
  const operation = new AbortController()
  active = operation
  const owner = game.owner
  page.value = next
  loading.value = true
  error.value = ''
  report.value = undefined
  try {
    const result = await readCultivationRanking(next, operation.signal)
    if (operation.signal.aborted || owner !== game.owner) return
    const lastPage = Math.max(1, result.pagination.pageCount)
    if (next > lastPage) {
      void load(lastPage)
      return
    }
    report.value = result
  } catch (e) {
    if (!operation.signal.aborted && owner === game.owner) {
      error.value = e instanceof Error ? e.message : '修为榜读取失败'
    }
  } finally {
    if (active === operation) loading.value = false
  }
}
onMounted(() => { void load(1) })
onScopeDispose(() => { active?.abort() })
</script>

<template>
  <section class="cult-ranks" aria-label="修为排行榜" :aria-busy="loading">
    <p v-if="loading" role="status">正在读取修为榜…</p>
    <div v-else-if="error" role="alert">
      <p>{{ error }}</p>
      <button type="button" @click="load(page)">重试</button>
    </div>
    <template v-else-if="report">
      <header class="rank-banner" :style="{ '--rank-landscape': cultivationImageCss('abode-small.webp') }">
        <div>
          <small>我的名次</small>
          <strong>{{ report.me ? (report.me.tied ? '并列第 ' : '第 ') + numbers.format(report.me.rank) + ' 名' : '暂未上榜' }}</strong>
          <span v-if="report.me">{{ report.me.ascended ? '已飞升' : report.me.stageName }}</span>
        </div>
      </header>
      <p class="rank-rule">飞升道友并列榜首。其余先比大境界，再比本境已结算的修为，同境同修为并列。</p>
      <div v-if="report.list.length" class="rank-scroll" role="region" aria-label="修为名次与境界" tabindex="0">
        <table>
          <thead><tr><th scope="col">名次</th><th scope="col">道友</th><th scope="col">境界</th><th scope="col">本境修为</th></tr></thead>
          <tbody>
            <tr v-for="entry in report.list" :key="entry.userId" :class="{ self: entry.userId === report.me?.userId }">
              <td class="place"><strong :class="{ leading: entry.rank <= 3 }">{{ numbers.format(entry.rank) }}</strong><small v-if="entry.tied">并列</small></td>
              <th scope="row">
                <RouterLink :to="'/member/' + encodeURIComponent(entry.userName)"><VipNickname :user-id="entry.userId"
                  :user-name="entry.userName" :text="entry.userNickname || entry.userName" /></RouterLink>
                <small v-if="entry.userId === report.me?.userId" class="self-tag">我</small>
              </th>
              <td>{{ entry.ascended ? '已飞升' : entry.stageName }}</td>
              <td class="xp">{{ numbers.format(entry.xp) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else>{{ report.pagination.total ? '本页暂无道友。' : '暂无道友上榜。' }}</p>
      <footer>
        <span>共 {{ numbers.format(report.pagination.total) }} 位道友</span>
        <nav v-if="report.pagination.pageCount > 1 || page > 1" aria-label="修为榜翻页">
          <button type="button" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
          <span>{{ page }} / {{ report.pagination.pageCount }}</span>
          <button type="button" :disabled="page >= report.pagination.pageCount" @click="load(page + 1)">下一页</button>
        </nav>
        <button type="button" @click="load(page)">刷新榜单</button>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.cult-ranks { display: grid; gap: .7rem; color: var(--cult-ink); font-variant-numeric: tabular-nums; }
.cult-ranks p { margin: 0; }
.rank-banner { position: relative; overflow: hidden; padding: .65rem 1rem; background: var(--cult-paper-deep); border-block: 1px solid var(--cult-gilt-soft); }
.rank-banner::before { content: ''; position: absolute; inset: 0 0 0 auto; width: 55%; background: var(--rank-landscape) center 43% / cover no-repeat; mask-image: linear-gradient(to right, transparent, black 75%); }
.rank-banner div { position: relative; width: fit-content; max-width: 65%; }
.rank-banner strong { display: block; font: 700 1.6rem/1.3 var(--cult-display); color: var(--cult-jade); }
.rank-banner span, .rank-rule, footer { color: var(--cult-reading); font-size: .88rem; }
.rank-scroll { overflow: auto; max-block-size: min(48dvh, 27rem); }
.rank-scroll table { border-collapse: separate; border-spacing: 0; width: 100%; }
.rank-scroll th, .rank-scroll td { padding: .5rem .65rem; text-align: start; border-bottom: 1px solid var(--cult-line); }
.rank-scroll thead { position: sticky; top: 0; background: var(--cult-paper-deep); z-index: 1; color: var(--cult-reading); }
.rank-scroll th:last-child, .rank-scroll .xp { text-align: end; }
.rank-scroll th[scope=row] { overflow-wrap: anywhere; }
.rank-scroll a { color: inherit; }
.rank-scroll .self { background: var(--fp-primary-soft); }
.rank-scroll .self-tag, .place small { font-size: .75rem; color: var(--cult-jade); margin-inline-start: .35em; }
.place { white-space: nowrap; }
.place strong, .place small { display: inline-block; }
.place strong { font-family: var(--cult-display); }
.place .leading { color: var(--cult-cinnabar); }
footer, footer nav { display: flex; align-items: center; gap: .55rem; flex-wrap: wrap; }
footer > span { margin-inline-end: auto; }
@media (max-width: 540px) {
  .rank-scroll th, .rank-scroll td { padding: .45rem .25rem; }
  .rank-scroll th, .rank-scroll td, .rank-rule { font-size: .84rem; }
}
</style>
