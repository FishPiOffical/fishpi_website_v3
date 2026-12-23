import { computed, type Ref } from 'vue'
import { useMemberProfile } from '@/composables/useMemberProfile'
import { usePageRead } from '@/composables/usePageRead'
import { fetchMemberContent, fetchMemberMoon, type MemberContentKind } from '@/api/v3-member-content'
import { getAuthContextVersion } from '@/api/http'
import { useAuthStore } from '@/stores/auth'

export function useMemberPage(name: Ref<string>, kind: Ref<string>, moonId: Ref<string>) {
  const auth = useAuthStore()
  const { profile, profileError, profileLoading, readProfile } = useMemberProfile(name)
  const { result, error: contentError, loading: contentLoading, page: p, requested, load: readContent } = usePageRead({
    identity: () => ['home', 'long', 'comments', 'breezemoons'].includes(kind.value)
      ? JSON.stringify([getAuthContextVersion(), !!auth.accessToken, auth.account?.oId, name.value, kind.value, moonId.value])
      : null,
    revalidateOn: () => auth.accessToken,
    fetch: async page => kind.value === 'breezemoons' && moonId.value
      ? { moon: await fetchMemberMoon(name.value, moonId.value) }
      : { content: await fetchMemberContent(name.value, kind.value as MemberContentKind, page) },
    describeError: e => e instanceof Error ? e.message : '用户内容读取失败',
  })
  const content = computed(() => result.value?.content ?? null)
  const moon = computed(() => result.value?.moon ?? null)
  return { profile, profileError, profileLoading, readProfile, content, moon, contentError, contentLoading, p, requested, readContent }
}
