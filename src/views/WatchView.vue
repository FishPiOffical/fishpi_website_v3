<script setup lang="ts">
import FpPagedList from '@/components/FpPagedList.vue'
import { computed } from 'vue'
import { usePageRead } from '@/composables/usePageRead'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { fetchV3FollowingFeed, type FollowingSource, type FollowingFeedPage } from '@/api/v3-following-feed'
import { useAuthStore } from '@/stores/auth'
import ArticleFeed from '@/components/articles/ArticleFeed.vue'
import ListPageHeading from '@/components/articles/ListPageHeading.vue'
import BreezemoonList from '@/components/breezemoons/BreezemoonList.vue'
import SideBar from '@/components/SideBar.vue'
import { usePageSeo } from '@/composables/usePageSeo'
const TABS:{tab:FollowingSource;to:string;label:string}[]=[{tab:'tags',to:'/watch',label:'关注标签'},{tab:'users',to:'/watch/users',label:'关注用户'},{tab:'breezemoons',to:'/watch/breezemoons',label:'清风明月'}]
const route=useRoute(),{accessToken,account}=storeToRefs(useAuthStore())
const current=computed(()=>TABS.find(tab=>tab.tab===route.meta.watchTab)||TABS[0]!)
const ready = computed(() => !!accessToken.value && !!account.value)
const { mounted, page, requested, loading, error, result, load } = usePageRead<FollowingFeedPage>({
  identity: () => ready.value
    ? JSON.stringify([getAuthContextVersion(), account.value?.oId, account.value?.userName, current.value.tab])
    : null,
  fetch: p => fetchV3FollowingFeed(account.value!.userName, current.value.tab, p),
  describeError: err => err instanceof ApiError && err.status === 403 ? '当前无权读取关注动态。'
    : err instanceof Error ? err.message : '关注动态读取失败',
})
usePageSeo(()=>({title:`关注 · ${current.value.label}`,path:route.path,robots:'noindex'}))
</script>
<template>
  <div class="fp-page fp-page--wide fp-ui fp-list-page">
    <main class="content"><section class="module">
      <ListPageHeading
        title="关注动态"
        :count="result ? `共 ${result.total.toLocaleString('zh-CN')} 条` : undefined"
        sort-label="关注动态类型"
      >
        <button v-if="ready" class="watch-refresh" type="button" :disabled="loading" :aria-busy="loading" aria-label="刷新关注动态" title="刷新动态" @click="load(page)">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.6-1L20 9M4 15l2.3 3A7 7 0 0 0 17.9 17"/></svg>
        </button>
        <template #sort>
          <RouterLink v-for="tab in TABS" :key="tab.tab" :to="tab.to" class="fp-tab" :aria-current="current.tab === tab.tab ? 'page' : undefined">{{ tab.label }}</RouterLink>
        </template>
      </ListPageHeading>
      <p v-if="!mounted" class="message">正在准备关注动态…</p>
      <p v-else-if="!ready" class="message"><RouterLink :to="{path:'/login',query:{redirect:route.fullPath}}">登录后查看关注动态</RouterLink></p>
      <template v-else>
        <FpPagedList :result="result" :page="page" :requested="requested" :loading="loading" :error="error"
          label="关注动态分页" empty="暂无当前可展示的关注动态" missing="本页没有动态，可返回第一页重新读取。" @change="load">
          <template v-if="result">
            <div v-if="result.source === 'breezemoons'" class="watch-moons">
              <BreezemoonList :items="result.list" />
            </div>
            <ArticleFeed v-else :items="result.list" />
          </template>
        </FpPagedList>
      </template>
    </section></main>
    <aside class="side"><SideBar /></aside>
  </div>
</template>
<style scoped lang="scss">
.watch-refresh {
  display: grid; place-items: center; flex: none; width: 32px; height: 32px;
  padding: 0; border: 0; border-radius: 8px; color: var(--fp-muted); background: transparent;
  transition: background 160ms ease;
}
.watch-refresh:hover:not(:disabled) { background: var(--fp-hover); }
.watch-refresh:focus-visible { outline: 2px solid var(--fp-accent); outline-offset: -2px; }
@media (pointer: coarse) {
  .watch-refresh { width: 44px; height: 44px; }
}
.watch-moons { margin: 0 var(--fp-panel-padding); }
.message {
  padding: 20px var(--fp-panel-padding);
  line-height: 1.7;
  overflow-wrap: anywhere;
  color: var(--fp-muted);
  text-align: center;
}
.message a {
  color: var(--fp-link);
}
button {
  padding: 6px 12px;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: var(--fp-card);
  color: var(--fp-text);
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
[role='alert'] {
  color: var(--fp-danger);
}
</style>
