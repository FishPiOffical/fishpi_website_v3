import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'

// 服务器看不到片段。水合完成后再把评论或聊天消息的位置带到登录页。
export function useLoginLink() {
  const route = useRoute()
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  return computed(() => {
    if (!route || /^\/(?:login|register|forget-pwd|reset-pwd|offline|error)(?:\/|$)/i.test(route.path)
      || route.name === 'not-found' || route.path.startsWith('//')) return '/login'
    const redirect = mounted.value ? route.fullPath : route.fullPath.split('#', 1)[0]
    return redirect && redirect !== '/' ? { path: '/login', query: { redirect } } : '/login'
  })
}
