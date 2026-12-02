<script setup lang="ts">
import { useId } from 'vue'
import type { CultivationPortraitVariant, PortraitSync } from '@/composables/useCultivationPortraitVariant'
defineProps<{ variant: CultivationPortraitVariant; sync: PortraitSync; error?: string; temporary?: boolean }>()
const emit = defineEmits<{ select: [value: CultivationPortraitVariant]; retry: [] }>()
const id = useId()
const variants = { male: '男款', female: '女款' } as const
</script>

<template>
  <fieldset class="portrait-variants">
    <legend>立绘款式</legend>
    <div class="variant-row">
      <label v-for="(name, value) in variants" :key="value">
        <input type="radio" :name="id" :value="value" :disabled="sync !== 'ready'" :checked="sync !== 'error' && sync !== 'loading' && variant === value" @change="emit('select', value)">
        <span>{{ name }}</span>
      </label>
      <small role="status">{{ error || (sync === 'saving' ? '正在保存…' : sync === 'loading' ? '正在读取…' : temporary ? '账号同步暂未开放，仅本次试穿' : '已与账号同步') }}</small>
      <button v-if="sync === 'error'" type="button" @click="emit('retry')">重新读取</button>
    </div>
  </fieldset>
</template>

<style scoped>
.portrait-variants { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
.portrait-variants legend { padding: 0; margin-bottom: .35rem; font-size: .95rem; font-weight: 650; }
.variant-row { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
.variant-row label { display: inline-flex; position: relative; cursor: pointer; }
.variant-row input { position: absolute; width: 1px; height: 1px; margin: 0; clip-path: inset(50%); overflow: hidden; }
.variant-row span { padding: .3rem .9rem; line-height: 1.4; border: 1px solid var(--cult-line, var(--fp-border)); border-radius: .3rem; }
.variant-row input:checked + span { color: #fffaf0; background: var(--cult-jade, #285b4b); border-color: var(--cult-jade, #285b4b); }
.variant-row input:focus-visible + span { outline: 2px solid var(--cult-jade, #285b4b); outline-offset: 2px; }
.variant-row small { color: var(--fp-muted); font-size: .78rem; }
</style>
