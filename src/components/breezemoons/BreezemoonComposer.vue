<script setup lang="ts">
import { useLoginLink } from '@/composables/useLoginLink'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { getAuthContextVersion } from '@/api/http'
import { trimBreezemoonInput } from '@/api/v3-breezemoons'
import { useAuthStore } from '@/stores/auth'
import { useV3BreezemoonStore } from '@/stores/v3Breezemoons'
import { useSidebarDraftState } from '@/composables/sidebarDrafts'
import { useUpdateGuard } from '@/updates/drafts'
const loginLink = useLoginLink()
const props=defineProps<{target?:{id:string;content:string}|null}>(),emit=defineEmits<{cancel:[];saved:[]}>()
function createDraftState() {
  const state = { draft: ref(props.target?.content || ''), localError: ref(''), submitted: ref<{ key: string; draft: string } | null>(null) }
  return { state, clear() { state.draft.value = ''; state.localError.value = ''; state.submitted.value = null } }
}
// 展示方式切换会重建模块，草稿及原命令关联由当前侧栏保留；未知写入仍由原 store 管理。
const sharedDraft = useSidebarDraftState('breezemoons', createDraftState)
const { draft, localError, submitted } = sharedDraft || createDraftState().state
useUpdateGuard('breezemoon', () => props.target ? draft.value !== props.target.content : !!draft.value.trim())
const{accessToken,account}=storeToRefs(useAuthStore()),operations=useV3BreezemoonStore(),mounted=ref(false)
const ready=computed(()=>mounted.value&&!!accessToken.value&&!!account.value),locked=computed(()=>!!operations.pending||operations.busy||operations.confirming)
const recovery=computed(()=>operations.pending?.operation==='delete'?'重试本次删除':operations.pending?.operation==='update'?'重试本次修改':'重试本次发布')
let boundary=`${getAuthContextVersion()}:${account.value?.oId||''}`
watch([accessToken,()=>account.value?.oId],()=>{const next=`${getAuthContextVersion()}:${account.value?.oId||''}`;if(!accessToken.value||next!==boundary){draft.value='';localError.value='';submitted.value=null}boundary=next},{flush:'sync'})
watch(()=>props.target,()=>{draft.value=props.target?.content||'';localError.value=''})
watch(()=>operations.pending,command=>{if(command&&command.operation!=='delete'&&command.id===(props.target?.id||'')&&command.content===trimBreezemoonInput(draft.value))submitted.value={key:command.key,draft:draft.value}},{flush:'sync'})
watch(()=>operations.completed,command=>{if(command&&submitted.value?.key===command.key){if(draft.value===submitted.value.draft)draft.value='';submitted.value=null;emit('saved')}},{flush:'sync',immediate:!!sharedDraft})
async function submit(){if(!ready.value||locked.value)return;const valid=operations.capture();localError.value='';try{await operations.save(draft.value,props.target?.id||'')}catch(err){if(valid()&&mounted.value)localError.value=err instanceof Error?err.message:'输入不合法'}}
onMounted(()=>{mounted.value=true});onBeforeUnmount(()=>{mounted.value=false;if(!sharedDraft){draft.value='';localError.value='';submitted.value=null}})
</script>
<template>
  <div class="moon-composer">
    <p v-if="!mounted">正在准备发布…</p>
    <RouterLink v-else-if="!ready" :to="loginLink">登录后发布清风明月</RouterLink>
    <template v-else>
      <template v-if="operations.pending"><p>上次{{ operations.pending.operation==='delete'?'删除':operations.pending.operation==='update'?'修改':'发布' }}结果待确认，请恢复同一次操作。</p><p v-if="operations.pending.content" class="pending-content">{{ operations.pending.content }}</p><button type="button" :disabled="operations.busy" @click="operations.retry()">{{ operations.busy?'正在确认…':recovery }}</button></template>
      <form v-else @submit.prevent="submit"><label>{{ target?'修改动态':'写一条动态' }}<textarea v-model="draft" :disabled="locked" rows="2" placeholder="与清风明月为伴，记录当下…" @keydown.ctrl.enter.prevent="submit" @keydown.meta.enter.prevent="submit" /></label><span>{{ trimBreezemoonInput(draft).length }} / 512</span><button type="submit" :disabled="locked||!trimBreezemoonInput(draft)">{{ operations.busy?'提交中…':target?'保存修改':'发布' }}</button><button v-if="target" type="button" :disabled="locked" @click="emit('cancel')">取消编辑</button></form>
      <p v-if="localError||operations.error" role="alert">{{ localError||operations.error }}</p>
    </template>
  </div>
</template>
<style scoped lang="scss">
.moon-composer {
  padding: 10px 12px;
  margin: 10px 0;
  background: var(--fp-surface-subtle);
  border: 1px solid var(--fp-divider);
  border-radius: 10px;
  min-width: 0;
}

form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

label {
  flex: 1 1 100%;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--fp-title);
}

textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  margin-top: 6px;
  resize: vertical;
  padding: 7px 10px;
  border: 1px solid var(--fp-border);
  border-radius: 7px;
  background: var(--fp-card);
  color: var(--fp-text);
  font-size: 13px;
  line-height: 1.5;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;

  &:focus {
    outline: none;
    border-color: var(--fp-accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--fp-accent) 14%, transparent);
  }
}

span {
  font-size: 12px;
  color: var(--fp-muted);
  margin-right: auto;
  font-variant-numeric: tabular-nums;
}

button {
  padding: 6px 14px;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: var(--fp-card);
  color: var(--fp-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;

  &[type='submit'] {
    background: var(--fp-accent);
    border-color: var(--fp-accent);
    color: #fff;
  }

  &:hover:not(:disabled) {
    filter: brightness(1.04);
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
}

p {
  overflow-wrap: anywhere;
  margin: 6px 0 0;
  font-size: 12.5px;
}

.pending-content {
  white-space: pre-wrap;
  padding: 8px 10px;
  background: var(--fp-card);
  border: 1px dashed var(--fp-border);
  border-radius: 8px;
}

[role='alert'] {
  color: #c34a36;
}

a {
  color: var(--fp-link);
  font-weight: 500;
  text-decoration: none;
}
</style>
