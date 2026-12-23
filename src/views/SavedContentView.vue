<script setup lang="ts">
import FpPagedList from '@/components/FpPagedList.vue'
import { computed } from 'vue'
import { usePageRead } from '@/composables/usePageRead'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { fetchV3SavedContent, type SavedPage, type SavedKind } from '@/api/v3-saved-content'
import ArticleFeed from '@/components/articles/ArticleFeed.vue'
import { useAuthStore } from '@/stores/auth'
import { usePageSeo } from '@/composables/usePageSeo'
const route = useRoute(), { accessToken, account } = storeToRefs(useAuthStore())
const privatePage=computed(()=>route.name==='stars')
const kind=computed<SavedKind>(()=>route.meta.memberTab==='followingTags'?'tags':route.meta.memberTab==='watchingArticles'?'subscriptions':'collections')
const target=computed(()=>privatePage.value ? account.value?.userName || '' : String(route.params.userName || ''))
const owner=computed(()=>!!accessToken.value && !!account.value && (privatePage.value || target.value.toLowerCase()===account.value.userName.toLowerCase()))
const title=computed(()=>privatePage.value?'我的收藏':`${target.value} · ${kind.value==='tags'?'关注标签':kind.value==='subscriptions'?'订阅文章':'收藏文章'}`)
const base=computed(()=>`/member/${encodeURIComponent(target.value)}`)
const { mounted, page, requested, loading, error, result, load } = usePageRead<SavedPage>({
  identity: () => privatePage.value && !owner.value ? null
    : JSON.stringify([getAuthContextVersion(), !!accessToken.value, account.value?.oId, account.value?.userName,
        target.value, kind.value, owner.value, privatePage.value]),
  fetch: p => fetchV3SavedContent(target.value, kind.value, owner.value, p),
  describeError: err => err instanceof ApiError && err.status === 403 ? '当前无权查看该列表。'
    : err instanceof ApiError && err.status === 404 ? '用户不存在或当前不可访问。'
    : err instanceof Error ? err.message : '列表读取失败',
})
usePageSeo(()=>({title:title.value,path:route.path,robots:'noindex'}))
</script>
<template>
  <section class="saved-content fp-page fp-ui fp-surface">
    <h1 v-if="privatePage" class="fp-page-title">{{ title }}</h1>
    <p v-if="!mounted">正在准备列表…</p>
    <p v-else-if="privatePage && !owner"><RouterLink :to="{path:'/login',query:{redirect:route.fullPath}}">登录后查看我的收藏</RouterLink></p>
    <template v-else>
      <nav v-if="privatePage" class="fp-tabs" aria-label="用户关注内容"><RouterLink class="fp-tab" :to="`${base}/following/tags`">关注标签</RouterLink><RouterLink class="fp-tab" :to="`${base}/following/articles`">收藏文章</RouterLink><RouterLink class="fp-tab" :to="`${base}/watching/articles`">订阅文章</RouterLink><RouterLink class="fp-tab" :to="base">用户主页</RouterLink></nav>
      <p v-if="owner && kind!=='tags'">本人记录保留当前不可读的条目，正文仍按当前阅读权限判断。</p>
      <button type="button" class="refresh-saved-btn fp-control" :disabled="loading" @click="load(page)">重新读取列表</button>
      <FpPagedList :result="result" :page="page" :requested="requested" :loading="loading" :error="error"
        label="关注内容分页" empty="暂无记录" missing="本页没有记录，可返回第一页重新读取。" @change="load">
        <template #summary><p v-if="result">共 {{ result.total }} 条</p></template>
        <template v-if="result">
          <ul v-if="result.kind==='tags'" class="tags"><li v-for="tag in result.list" :key="tag.id"><RouterLink :to="`/tag/${tag.id}`">{{ tag.title }}</RouterLink><p v-if="tag.description">{{ tag.description }}</p><p>{{ tag.articleCount }} 篇文章 · {{ tag.followerCount }} 人关注</p></li></ul>
          <template v-else><template v-for="item in result.list" :key="item.id"><ArticleFeed v-if="item.available" :items="[item.article]" /><p v-else class="unavailable">该条目当前不可查看 · 文章 ID：{{ item.id }}</p></template></template>
        </template>
      </FpPagedList>
    </template>
  </section>
</template>
<style scoped lang="scss">
.saved-content {    .refresh-saved-btn { display: none; } } h1 { font-size: 22px; overflow-wrap: anywhere; } a { color: var(--fp-link); } p { line-height: 1.7; overflow-wrap: anywhere; } .tags { list-style: none; padding: 0; } .tags li, .unavailable { border-top: 1px solid var(--fp-border); padding: 16px 0; } button { padding: 8px 12px; border: 1px solid var(--fp-border); border-radius: 8px; color: var(--fp-text); background: transparent; cursor: pointer; } button:disabled { opacity: .5; cursor: default; } [role='alert'] { color: var(--fp-danger); }
</style>
