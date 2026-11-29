<script setup lang="ts">
import { useCultivationStore } from '@/stores/cultivation'

const game = useCultivationStore()
defineEmits<{ refresh: [] }>()
</script>
<template>
  <div v-if="game.readError || game.message || (game.pending && !game.busy)" class="cult-feedback">
    <p v-if="game.readError" role="alert">{{ game.readError }} <button type="button" :disabled="game.loading" @click="$emit('refresh')">重新读取</button></p>
    <p v-if="game.message" role="status" class="cult-notice" :class="{
      'refine-notice': game.noticeAction === 'refine' && game.refined,
      'invite-sent-notice': game.noticeAction === 'trip-invite',
    }">{{ game.message }}</p>
    <button v-if="game.pending && !game.busy" type="button" @click="game.retry()">
      <template v-if="game.pendingPayment">查询上次结果</template>
      <template v-else-if="game.pending.input.action === 'formation-upgrade'">核对原升阵 · 第 {{ game.pending.input.level }} 重 · {{ game.pending.input.cost.toLocaleString('zh-CN') }} 灵石</template>
      <template v-else>核对原操作</template>
    </button>
  </div>
</template>
