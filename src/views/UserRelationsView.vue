<script setup lang="ts">
import FpPagedList from '@/components/FpPagedList.vue'
import { computed } from 'vue'
import { usePageRead } from '@/composables/usePageRead'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { fetchV3UserRelations, type RelationKind, type RelationPage } from '@/api/v3-user-relations'
import { useAuthStore } from '@/stores/auth'
import { usePageSeo } from '@/composables/usePageSeo'
import { avatarUrl, DEFAULT_AVATAR, avatarThumbnail } from '@/utils/avatar'
import VipNickname from '@/components/user/VipNickname.vue'
const route = useRoute(), { accessToken, account } = storeToRefs(useAuthStore())
const target = computed(() => String(route.params.userName || ''))
const kind = computed<RelationKind>(() => route.meta.memberTab === 'followers' ? 'followers' : 'following')
const title = computed(() => `${target.value} · ${kind.value === 'followers' ? '粉丝' : '关注用户'}`)
const { mounted, page, requested, loading, error, result, load } = usePageRead<RelationPage>({
  identity: () => JSON.stringify([getAuthContextVersion(), !!accessToken.value, account.value?.oId, target.value, kind.value]),
  fetch: p => fetchV3UserRelations(target.value, kind.value, p),
  describeError: err => err instanceof ApiError && err.status === 403 ? '当前无权查看该列表。'
    : err instanceof ApiError && err.status === 404 ? '用户不存在或当前不可访问。'
    : err instanceof Error ? err.message : '用户列表读取失败',
})
function fallback(event: Event) { const image = event.target as HTMLImageElement; if (image.getAttribute('src') !== DEFAULT_AVATAR) image.src = DEFAULT_AVATAR }
usePageSeo(() => ({ title: title.value, path: route.path, robots: 'noindex' }))
</script>
<template>
  <section class="user-relations fp-page fp-ui fp-surface">

    <p v-if="!mounted">正在准备用户列表…</p>
    <template v-else>
      <button type="button" class="refresh-rel-btn fp-control" :disabled="loading" @click="load(page)">重新读取列表</button>
      <FpPagedList :result="result" :page="page" :requested="requested" :loading="loading" :error="error"
        label="用户列表分页" empty="暂无用户" missing="本页没有用户，可返回第一页重新读取。" @change="load">
        <template #summary><p v-if="result">共 {{ result.total }} 位用户</p></template>
        <template v-if="result">
          <ul><li v-for="user in result.list" :key="user.id"><RouterLink :to="`/member/${encodeURIComponent(user.userName)}`" :data-user-card="user.userName"><img :src="avatarThumbnail(avatarUrl(user), 40)" :data-user-card="user.userName" alt="" loading="lazy" @error="fallback" /><VipNickname :user-id="user.id" :user-name="user.userName" :text="user.userNickname || user.userName" /></RouterLink><span>@{{ user.userName }}</span></li></ul>
        </template>
      </FpPagedList>
    </template>
  </section>
</template>
<style scoped lang="scss">
.user-relations {    .refresh-rel-btn { display: none; } } h1 { font-size: 22px; overflow-wrap: anywhere; } a { color: var(--fp-link); } ul { list-style: none; padding: 0; } li { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 16px 0; border-top: 1px solid var(--fp-border); overflow-wrap: anywhere; } li a { display: flex; align-items: center; gap: 12px; min-width: 0; } img { width: 40px; height: 40px; object-fit: cover; border-radius: var(--fp-avatar-radius); flex-shrink: 0; } li span { overflow-wrap: anywhere; } button { padding: 8px 12px; border: 1px solid var(--fp-border); border-radius: 8px; background: transparent; color: var(--fp-text); cursor: pointer; } button:disabled { opacity: .5; cursor: default; } [role='alert'] { color: var(--fp-danger); }
</style>
