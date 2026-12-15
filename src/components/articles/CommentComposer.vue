<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { getAuthContextVersion } from '@/api/http'
import { readV3CommentSource, type CommentInput } from '@/api/v3-comments'
import { useAuthStore } from '@/stores/auth'
import { useV3CommentsStore } from '@/stores/v3Comments'
import { useUpdateGuard } from '@/updates/drafts'
import type ChatComposer from '@/components/ChatComposer.vue'
const props=withDefaults(defineProps<{articleId:string;editId?:string;parentId?:string;paragraphId?:string;replyLabel?:string;writable?:boolean;instantInput?:boolean}>(),{writable:true,instantInput:true,editId:'',parentId:'',paragraphId:'',replyLabel:''})
const emit=defineEmits<{cancel:[];saved:[];clearReply:[];draftState:[hasDraft:boolean]}>()
const {accessToken,account}=storeToRefs(useAuthStore()),operations=useV3CommentsStore(),mounted=ref(false),draft=ref(''),anonymous=ref(false),visible=ref(false),editVisibility=ref('preserve'),sourceLoading=ref(false),sourceReady=ref(false),localError=ref('')
const editor=ref<InstanceType<typeof ChatComposer>|null>(null),origin=Symbol('comment-composer')
const ready=computed(()=>mounted.value&&!!accessToken.value&&!!account.value),locked=computed(()=>operations.busy||operations.confirming||!!operations.pending||sourceLoading.value)
const applicable=computed(()=>operations.pending?.articleId===props.articleId)
const Editor = shallowRef<typeof ChatComposer>()
const root = ref<HTMLElement | null>(null)
const plain = ref<HTMLTextAreaElement | null>(null)
const composing = ref(false)
const editorFailed = ref(false)
const canEdit = computed(() => ready.value && props.writable && (!props.editId || sourceReady.value) && !(operations.pending && !operations.busy))
let original = ''
watch(sourceReady, loaded => { original = loaded ? draft.value : '' }, { flush: 'sync' })
useUpdateGuard('comment', () => {
  if (composing.value) return true
  if (!props.editId) return !!draft.value.trim()
  return sourceReady.value && (draft.value !== original || editVisibility.value !== 'preserve')
})
let loadingEditor = false
let compositionFrame: number | undefined

async function loadEditor() {
  if (!canEdit.value || Editor.value || loadingEditor) return
  loadingEditor = true
  editorFailed.value = false
  try {
    const module = await import('@/components/ChatComposer.vue')
    if (mounted.value) Editor.value = module.default
  } catch {
    if (mounted.value) editorFailed.value = true
  } finally {
    loadingEditor = false
  }
}
watch(canEdit, enabled => { if (enabled) void loadEditor() })

// 下载编辑器期间可以直接写。等最后一次中文选字的 input 到达后再切换。
function setComposing(active: boolean) {
  if (compositionFrame !== undefined) cancelAnimationFrame(compositionFrame)
  compositionFrame = undefined
  if (active) composing.value = true
  else compositionFrame = requestAnimationFrame(() => { composing.value = false })
}
watch(plain, (_, previous) => {
  if (previous) {
    if (compositionFrame !== undefined) cancelAnimationFrame(compositionFrame)
    compositionFrame = undefined
    composing.value = false
  }
})
const showEditor = computed(() => !!Editor.value && !composing.value)
watch(showEditor, async show => {
  const input = plain.value
  if (!show || !input || typeof document === 'undefined' || document.activeElement !== input) return
  const { selectionStart, selectionEnd, selectionDirection } = input
  await nextTick()
  if (document.activeElement !== document.body) return
  const next = root.value?.querySelector<HTMLTextAreaElement>('.md-fallback')
  next?.focus({ preventScroll: true })
  next?.setSelectionRange(selectionStart, selectionEnd, selectionDirection)
})
async function reveal() {
  await nextTick()
  if (!canEdit.value) return
  if (editor.value) return editor.value.reveal()
  plain.value?.focus({ preventScroll: true })
  plain.value?.scrollIntoView({ block: 'nearest' })
}
let sequence=0,boundary='',submitted:{key:string;draft:string}|null=null
function identity(){return `${getAuthContextVersion()}:${!!accessToken.value}:${account.value?.oId||''}:${props.articleId}:${props.editId}`}
function clear(){sequence++;operations.cancelConfirmation(origin);draft.value='';anonymous.value=false;visible.value=false;editVisibility.value='preserve';localError.value='';sourceLoading.value=false;sourceReady.value=false;submitted=null}
async function source(){if(!ready.value||!props.writable||!props.editId)return;const current=++sequence,reader=identity();sourceLoading.value=true;sourceReady.value=false;localError.value='';draft.value='';try{const text=await readV3CommentSource(props.editId,props.articleId);if(mounted.value&&reader===identity()&&current===sequence){draft.value=text;sourceReady.value=true}}catch(err){if(mounted.value&&reader===identity()&&current===sequence)localError.value=err instanceof Error?err.message:'原文读取失败'}finally{if(mounted.value&&reader===identity()&&current===sequence)sourceLoading.value=false}}
async function save(){if(!ready.value||!props.writable||locked.value||props.editId&&!sourceReady.value)return;const reader=identity();localError.value='';const input:CommentInput={content:draft.value};if(props.editId){if(editVisibility.value!=='preserve')input.visible=editVisibility.value==='author'}else{input.anonymous=anonymous.value;input.visible=visible.value;if(props.parentId)input.parentId=props.parentId;if(props.paragraphId)input.paragraphId=props.paragraphId}try{await operations.save(props.articleId,input,props.editId,origin)}catch(err){if(mounted.value&&reader===identity())localError.value=err instanceof Error?err.message:'评论参数不合法'}}
watch([accessToken,()=>account.value?.oId,()=>props.articleId,()=>props.editId],()=>{const next=identity();if(next===boundary)return;boundary=next;clear();void source()},{flush:'sync'})
watch(()=>props.writable,enabled=>{
  sequence++
  operations.cancelConfirmation(origin)
  if(!enabled){const buffered=editor.value?.flush();if(typeof buffered==='string')draft.value=buffered}
  sourceLoading.value=false
  if(enabled&&!sourceReady.value)void source()
},{flush:'sync'})
watch([()=>props.parentId,()=>props.paragraphId],()=>operations.cancelConfirmation(origin),{flush:'sync'})
watch(()=>!!draft.value.trim(),hasDraft=>emit('draftState',hasDraft))
watch(()=>operations.pending,command=>{if(command&&command.articleId===props.articleId&&command.operation!=='delete'&&command.id===props.editId&&command.input.content===draft.value)submitted={key:command.key,draft:draft.value}},{flush:'sync'})
watch(()=>operations.completed,command=>{if(command&&submitted?.key===command.key){if(draft.value===submitted.draft)draft.value='';submitted=null;emit('saved')}},{flush:'sync'})
onMounted(()=>{mounted.value=true;boundary=identity();void source()})
onBeforeUnmount(()=>{
  if (compositionFrame !== undefined) cancelAnimationFrame(compositionFrame)
  mounted.value=false
  clear()
})
defineExpose({reveal})
</script>
<template>
  <div ref="root" class="comment-composer">
    <p v-if="!ready">正在准备评论…</p>
    <template v-else>
      <template v-if="operations.pending && !operations.busy"><p class="fp-retry-copy">上次{{ operations.pending.operation==='delete'?'删除':operations.pending.operation==='update'?'编辑':'发布' }}评论结果待确认，所属文章 {{ operations.pending.articleId }}。请恢复同一次操作。</p><button class="fp-retry-icon" type="button" :disabled="operations.busy" @click="operations.retry()" :title="operations.busy?'正在确认…':'恢复本次评论操作'">{{ operations.busy?'正在确认…':'恢复本次评论操作' }}</button><p v-if="operations.pending.input.content" class="pending-content">{{ operations.pending.input.content }}</p><p v-if="!applicable">恢复成功后请返回原文章核对，当前文章不会套用原结果。</p></template>
      <p v-else-if="!writable">当前不可发布或编辑评论，已有操作仍可恢复。</p>
      <template v-else-if="editId&&!sourceReady"><p v-if="sourceLoading">正在读取评论原文…</p><button class="fp-retry-icon" v-else type="button" @click="source()" title="重读评论原文">重读评论原文</button></template>
      <template v-else>
        <p v-if="parentId">回复 {{ replyLabel || `评论 ${parentId}` }}<button type="button" :disabled="locked" @click="emit('clearReply')">取消回复</button></p>
        <p v-else-if="paragraphId">发表当前段落的独立段评</p>
        <component :is="Editor" v-if="showEditor" ref="editor" v-model="draft" :disabled="locked" :sending="operations.busy" :allow-empty="true" :height="180" :instant-input="instantInput || !editId" :submit-text="editId?'保存修改':'发表评论'" placeholder="Markdown评论，最多4096个UTF-16字符" @submit="save" />
        <template v-else>
          <textarea :key="identity()" ref="plain" v-model="draft" class="md-fallback" aria-label="Markdown评论" placeholder="Markdown评论，最多4096个UTF-16字符" :disabled="locked" @compositionstart="setComposing(true)" @compositionend="setComposing(false)" />
          <button v-if="editorFailed" type="button" @click="loadEditor">编辑器加载失败，点击重试</button>
          <span v-else role="status">格式工具加载中…</span>
        </template>
        <div class="options">
          <template v-if="!editId"><label><input v-model="anonymous" type="checkbox" :disabled="locked" />匿名（需相应权限）</label><label><input v-model="visible" type="checkbox" :disabled="locked" />仅楼主及本人可见</label></template>
          <label v-else>可见范围<select v-model="editVisibility" :disabled="locked"><option value="preserve">保持现有范围</option><option value="all">公开</option><option value="author">仅楼主及本人</option></select></label>
          <span>{{ draft.length }} / 4096</span>
        </div>
      </template>
      <button v-if="editId" type="button" :disabled="operations.busy" @click="emit('cancel')">取消编辑</button>
      <p v-if="localError||operations.error" role="alert">{{ localError||operations.error }}</p><p v-if="operations.message" role="status">{{ operations.message }}</p>
      <p class="composer-policy-note">发布、匿名资格、编辑费用和五分钟规则由平台在提交时校验；整页刷新或退出会清除本地恢复信息，请先核对原操作。</p>
    </template>
  </div>
</template>
<style scoped lang="scss">
.md-fallback { box-sizing: border-box; width: 100%; height: 180px; padding: 12px; border: 1px solid var(--fp-border); border-radius: 6px; color: var(--fp-text); background: var(--fp-card); font: inherit; }
.comment-composer { min-width: 0; max-width: 100%; p { overflow-wrap: anywhere; } .composer-policy-note { display: none; } .pending-content { white-space: pre-wrap; } .options { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 8px 0; font-size: 12.5px; color: var(--fp-muted); } button,select { color: var(--fp-text); background: var(--fp-card); border: 1px solid var(--fp-border); border-radius: 6px; padding: 6px 9px; margin: 4px; } button:disabled { opacity: .5; } [role='alert'] { color: #c34a36; } }
</style>
