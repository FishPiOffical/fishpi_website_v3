<script setup lang="ts">
import FpListState from '@/components/FpListState.vue'
import FpPagination from '@/components/FpPagination.vue'

defineProps<{
  result: { total: number; pageCount: number; list: unknown[] } | null
  label: string
  empty: string
  missing: string
  page: number
  requested: number
  loading: boolean
  error: string
}>()
defineEmits<{ change: [page: number] }>()
</script>

<template>
  <FpListState v-if="loading && !result" kind="loading" message="正在读取…" />
  <FpListState v-else-if="error && (!result || page === requested)" kind="error" :message="error">
    <template #actions>
      <button class="fp-control" type="button" :disabled="loading" @click="$emit('change', requested)">
        {{ requested === page ? '重试当前页' : '重试第 ' + requested + ' 页' }}
      </button>
      <button v-if="requested > 1" class="fp-control" type="button" :disabled="loading" @click="$emit('change', 1)">返回第一页</button>
    </template>
  </FpListState>
  <template v-if="result">
    <slot name="summary" />
    <FpListState v-if="!result.list.length && !error" :message="result.total ? missing : empty">
      <template v-if="page > 1" #actions>
        <button class="fp-control" type="button" :disabled="loading" @click="$emit('change', 1)">返回第一页</button>
      </template>
    </FpListState>
    <slot v-if="result.list.length" />
    <FpPagination v-if="result.total || page > 1" :label="label" :page="page" :page-count="result.pageCount" :busy="loading"
      :busy-label="requested === page ? '正在刷新…' : '正在读取第 ' + requested + ' 页…'" :page-limit="42949672"
      @change="$emit('change', $event)" />
    <FpListState v-if="error && page !== requested" kind="error" :message="error" :aria-busy="loading">
      <template #actions>
        <button type="button" class="fp-control" :disabled="loading" @click="$emit('change', requested)">重试第 {{ requested }} 页</button>
        <button v-if="requested > 1" type="button" class="fp-control" :disabled="loading" @click="$emit('change', 1)">返回第一页</button>
      </template>
    </FpListState>
  </template>
</template>
