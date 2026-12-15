<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { getAuthContextVersion } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import type { GardenGarage, GardenSect } from '@/api/garden-showcase'
import { getGarden } from '@/api/v3-garden'
import GarageScene from './GarageScene.vue'
import SectVista from './SectVista.vue'

const props = defineProps<{ section: 'garage' | 'sect'; guildId?: string }>()
const auth = useAuthStore()
const open = ref(false), error = ref(''), seq = ref(0)
const data = shallowRef<GardenGarage | GardenSect>()
function toggle(event: Event) {
  open.value = (event.target as HTMLDetailsElement).open
}
const identity = () => [getAuthContextVersion(), auth.account?.oId, !!auth.accessToken].join('|')
watch([open, seq, identity, () => props.guildId], async (_, __, cleanup) => {
  data.value = undefined
  error.value = ''
  if (!open.value || !auth.isLoggedIn) return
  let stale = false
  cleanup(() => { stale = true })
  try {
    const current = await getGarden(props.section)
    if (stale) return
    if ('guild' in current && (!current.guild || current.guild.id !== props.guildId)) {
      error.value = '所在宗门已变化，请刷新宗门'
      return
    }
    data.value = current
  } catch {
    if (!stale) error.value = '暂时读不到展示信息'
  }
}, { flush: 'sync' })
</script>

<template>
  <div class="showcase-entry">
    <details @toggle="toggle">
      <summary>{{ section === 'garage' ? '查看车库陈列' : '查看宗门景观' }}</summary>
      <template v-if="open">
        <template v-if="data">
          <template v-if="'guild' in data">
            <SectVista :data="data" />
            <span>全宗已捐 {{ data.total.toLocaleString('zh-CN') }} 币 · 我的贡献 {{ data.mine.toLocaleString('zh-CN') }} {{ data.title }}</span>
          </template>
          <template v-else>
            <GarageScene :equipped="data.equipped" :plate="data.plate" />
            <span v-if="!Object.keys(data.equipped).length">当前为展示样车，可前往豪华车库试装。</span>
          </template>
        </template>
        <span v-else-if="error" role="alert">{{ error }} <button type="button" @click="seq++">重试</button></span>
        <span v-else role="status">正在读取…</span>
      </template>
    </details>
    <RouterLink :to="'/garden?tab=' + section">{{ section === 'garage' ? '豪华车库' : '宗门建设' }} ↗</RouterLink>
  </div>
</template>

<style scoped>
.showcase-entry { position:relative; min-width:0; padding:.7rem .85rem; border:1px solid var(--fp-border); border-radius:.65rem; color:var(--fp-title); background:var(--fp-card); font-size:.9rem; }
.showcase-entry summary { cursor:pointer; line-height:1.6; margin-right:6em; }
.showcase-entry details[open] summary { margin-bottom:.6rem; }
.showcase-entry details > div { max-width:40rem; margin:auto; }
.showcase-entry span { display:block; color:var(--fp-muted); font-size:.85rem; margin-top:.55rem; text-align:center; }
.showcase-entry a { position:absolute; right:.85rem; top:.7rem; line-height:1.6; color:var(--fp-primary-ink,var(--fp-primary)); }
.guild-workspace .showcase-entry { margin-block:.75rem; }
.parking .showcase-entry { margin-bottom:1rem; }
</style>
