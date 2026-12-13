<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  page: number
  pageCount: number
  label: string
  busy?: boolean
  busyLabel?: string
  pageLimit?: number
}>()

const emit = defineEmits<{ change: [page: number]; intent: [page: number]; cancelIntent: [] }>()
const lastPage = computed(() => Math.min(props.pageCount, props.pageLimit ?? props.pageCount))
</script>

<template>
  <nav class="fp-pagination" :aria-label="label" :aria-busy="busy">
    <button type="button" class="fp-control page-btn" :disabled="busy || page <= 1"
      @pointerenter="$event.pointerType !== 'touch' && emit('intent', page - 1)" @focus="emit('intent', page - 1)"
      @pointerleave="emit('cancelIntent')" @blur="emit('cancelIntent')" @click="emit('change', page - 1)">上一页</button>
    <span v-if="busy && busyLabel" class="page-label" role="status">{{ busyLabel }}</span>
    <span v-else-if="pageCount" class="page-label">第 {{ page }} 页 / 共 {{ pageCount }} 页</span>
    <span v-else class="page-label">暂无分页</span>
    <button type="button" class="fp-control page-btn" :disabled="busy || page >= lastPage"
      @pointerenter="$event.pointerType !== 'touch' && emit('intent', page + 1)" @focus="emit('intent', page + 1)"
      @pointerleave="emit('cancelIntent')" @blur="emit('cancelIntent')" @click="emit('change', page + 1)">下一页</button>
    <slot name="actions" />
  </nav>
</template>

<style scoped>
.page-label {
  color: var(--fp-title);
  font-weight: 600;
  text-align: center;
}
</style>
