<script setup lang="ts">
import ReportRecovery from '@/components/ReportRecovery.vue'
import {computed,ref,useId,watch} from 'vue'
import {getAuthContextVersion} from '@/api/http'
import {reportInput,reportTarget} from '@/api/v3-reports'
import {useAuthStore} from '@/stores/auth'
import {useV3ReportsStore} from '@/stores/v3Reports'
import FpDialog from '@/components/FpDialog.vue'
const props=defineProps<{dataId:string;dataType:number;compact?:boolean}>(),auth=useAuthStore(),store=useV3ReportsStore(),formId=useId(),open=ref(false),reason=ref<number|null>(null),memo=ref(''),error=ref(''),submitted=ref('')
const target=computed(()=>store.options?.find(t=>t.targetType===props.dataType)),frozen=computed(()=>store.busy||!!store.pending),canSubmit=computed(()=>!!auth.accessToken&&!!auth.account?.oId&&!frozen.value&&!!target.value?.reasons.some(r=>r.reason===reason.value))
const more = ref<HTMLDetailsElement | null>(null)
function closeMore(restoreFocus = false) {
  if (!more.value?.open) return
  more.value.open = false
  if (restoreFocus) more.value.querySelector('summary')?.focus({ preventScroll: true })
}
function leaveMore(event: FocusEvent) {
  if (!more.value?.contains(event.relatedTarget as Node | null)) closeMore()
}
function showFromMore() {
  closeMore(true)
  void show()
}
function clear(){open.value=false;reason.value=null;memo.value='';error.value='';submitted.value=''}
function close(){open.value=false;error.value=''}
async function show(){if(!auth.accessToken||!auth.account?.oId)return;error.value='';try{reportTarget(props.dataType,props.dataId);open.value=true;if(!store.options&&!store.optionsLoading)await store.loadOptions()}catch(e){error.value=e instanceof Error?e.message:'举报目标不合法'}}
async function submit(){if(!canSubmit.value)return;error.value='';try{const input=reportInput({targetType:props.dataType,targetId:props.dataId,reason:reason.value!,memo:memo.value});submitted.value=JSON.stringify(input);await store.save(input)}catch(e){error.value=e instanceof Error?e.message:'举报不合法'}}
watch(()=>store.completed,command=>{if(!command||JSON.stringify(command.input)!==submitted.value)return;memo.value='';reason.value=null;submitted.value='';close()})
watch(()=>JSON.stringify([getAuthContextVersion(),!!auth.accessToken,auth.account?.oId||'',props.dataType,props.dataId]),clear,{flush:'sync'})
</script>
<template>
 <template v-if="auth.accessToken&&auth.account?.oId">
  <details v-if="compact" ref="more" class="report-more" @keydown.esc.stop="closeMore(true)" @focusout="leaveMore">
   <summary aria-label="更多消息操作" title="更多消息操作">···</summary>
   <button type="button" @click="showFromMore">举报</button>
  </details>
  <button v-else type="button" class="report-trigger fp-btn fp-btn--ghost fp-btn--sm" @click="show">举报</button>
 </template>
 <p v-if="error&&!open" role="alert">{{ error }}</p>
 <FpDialog :open="open" :title="target?`举报${target.label}`:'举报内容'" @close="close">
  <p v-if="store.optionsLoading" role="status">正在读取举报分类…</p>
  <p v-if="store.optionsError" role="alert">{{ store.optionsError }} <button type="button" :disabled="store.optionsLoading" @click="store.loadOptions">重试举报分类</button></p>
  <form :id="formId" class="report-form" @submit.prevent="submit">
   <div class="kinds"><label v-for="kind in target?.reasons||[]" :key="kind.reason" class="kind-option" :class="{on:reason===kind.reason}"><input v-model.number="reason" type="radio" :name="formId" :value="kind.reason" :disabled="frozen"/><span>{{ kind.label }}</span></label></div>
   <label>备注（可空）<textarea v-model="memo" class="fp-input" rows="3" maxlength="10240" :disabled="frozen" placeholder="补充需要核实的信息；保存时去除HTML"/></label>
  </form>
  <p v-if="error" role="alert">{{ error }}</p>
  <ReportRecovery />
  <template #footer><button type="button" class="fp-btn fp-btn--ghost" @click="close">关闭</button><button type="submit" :form="formId" class="fp-btn fp-btn--primary" :disabled="!canSubmit">{{ store.busy?'提交中…':'提交举报' }}</button></template>
 </FpDialog>
</template>
<style scoped lang="scss">
.report-more {
  display: inline-flex;
  align-items: center;
  summary, button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 26px;
    min-height: 24px;
    padding: 2px 6px;
    border: none;
    border-radius: 5px;
    color: var(--fp-muted);
    background: transparent;
    font-size: 12px;
    cursor: pointer;
    &:hover { color: var(--fp-title); background: var(--fp-hover); }
  }
  summary { list-style: none; font-weight: 700; }
  summary::-webkit-details-marker { display: none; }
  &[open] summary { background: var(--fp-hover); }
}
.report-trigger {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--fp-muted);
  border: 1px solid var(--fp-border);
  background: transparent;
  cursor: pointer;
  &::before {
    content: '🚩';
    font-size: 11px;
    opacity: 0.75;
  }
  &:hover {
    background: var(--fp-hover);
    color: var(--fp-title);
  }
}
.report-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.kinds {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px;
}
.kind-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid var(--fp-border);
  border-radius: var(--fp-radius-md, 8px);
  background: var(--fp-bg);
  font-size: 12px;
  color: var(--fp-text);
  cursor: pointer;
  user-select: none;
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease,
    color 0.16s ease;
}
.report-form > label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.report-form textarea { width: 100%; box-sizing: border-box; }
.kind-option { min-width: 0; overflow-wrap: anywhere; }
.kind-option input { flex: none; }
.kind-option:hover {
  border-color: var(--fp-border-strong, var(--fp-border));
  background: var(--fp-hover);
}
.kind-option.on {
  border-color: var(--fp-primary);
  background: var(--fp-primary-soft, rgba(105, 170, 105, 0.14));
  color: var(--fp-title);
  font-weight: 500;
}
.tip {
  flex: 1;
  font-size: 12px;
  color: var(--fp-muted);
}
</style>
