import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { Farm } from '@/api/v3-farm'
import { getFarmChallenges, type ChallengePage } from '@/api/v3-farm-puzzles'
import { useFarmStore } from '@/stores/farm'

// 街坊题桌和种子会各自按需读当页，离开好友选项就丢掉本页，不把题面缓存到账号之外。
export function useFarmChallenges(farm: () => Farm, enabled: () => boolean) {
  const store = useFarmStore()
  const peerPage = shallowRef<ChallengePage>()
  const page = ref(1), loading = ref(false), failure = ref('')
  // 初次进入自动挑第一道。原题消失时清掉旧题号，让玩家明确选择新题。
  const issue = ref<string>()
  const peer = computed(() => peerPage.value?.items.find(item => item.issue === issue.value))
  let sequence = 0
  async function readPeers(number = page.value) {
    const current = ++sequence, identity = store.identity
    failure.value = ''
    peerPage.value = undefined
    page.value = number
    loading.value = false
    if (!identity || !enabled() || store.stale) return
    loading.value = true
    try {
      const list = await getFarmChallenges(number, farm().crops)
      if (sequence !== current || identity !== store.identity) return
      peerPage.value = list
      if (issue.value === undefined) issue.value = list.items[0]?.issue
      else if (!peer.value) issue.value = ''
    } catch (error) {
      if (sequence === current && identity === store.identity)
        failure.value = error instanceof Error ? error.message : '读取好友题失败'
    } finally {
      if (sequence === current) loading.value = false
    }
  }
  function turnPage(number: number) {
    issue.value = undefined
    void readPeers(number)
  }
  watch([enabled, farm, () => store.stale, () => store.identity], () => {
    if (!enabled()) {
      issue.value = undefined
      page.value = 1
    }
    void readPeers()
  }, { immediate: true })
  onBeforeUnmount(() => { ++sequence })
  return { peerPage, page, loading, failure, issue, peer, readPeers, turnPage }
}
