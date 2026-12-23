<script setup lang="ts">
import { ref, shallowRef, watch, type Component } from 'vue'

const props = defineProps<{ label: string; load: () => Promise<{ default: Component }>; compact?: boolean }>()
const content = shallowRef<Component>()
const retry = ref(0)
const failed = ref(false)

// 快速切换或收起手记时，迟到的模块不能再挂载、读取进度或覆盖新界面。
watch([() => props.load, retry], async ([load], _, cleanup) => {
  if (import.meta.env.SSR) return
  let current = true
  cleanup(() => { current = false })
  content.value = undefined
  failed.value = false
  try {
    const view = await load()
    if (current) content.value = view.default
  } catch {
    if (current) failed.value = true
  }
}, { immediate: true })
</script>

<template>
  <slot v-if="content" :content="content" />
  <div v-else class="town-col" :class="{ 'town-play town-empty': !compact }">
    <template v-if="failed">
      <p role="alert">{{ label }}没有加载成功</p>
      <button class="town-secondary" type="button" @click="retry++">重新加载</button>
    </template>
    <p v-else role="status">正在打开{{ label }}…</p>
  </div>
</template>
