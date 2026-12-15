<script setup lang="ts">
import { computed,onMounted,onBeforeUnmount,ref,watch } from 'vue'
import { useUpdateGuard } from '@/updates/drafts'
import { RouterLink,useRoute,useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { postSource,draftPage,draftSource,postInput,emptyPost,type PostFields,type PostSource,type PostCommand,type PostReceipt,type DraftSummary } from '@/api/v3-posts'
import { getAuthContextVersion } from '@/api/http'
import { useV3PostsStore } from '@/stores/v3Posts'
import { fpConfirm } from '@/composables/useDialog'
import { clearCache } from '@/utils/swr'
import { usePageSeo } from '@/composables/usePageSeo'
import EmojiPicker from '@/components/EmojiPicker.vue'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import AuthorColumnPicker from '@/components/posts/AuthorColumnPicker.vue'
import TagInput from '@/components/posts/TagInput.vue'
import { useAuthStore } from '@/stores/auth'
const TYPES = [
  { value: 0, label: '帖子', tip: '分享对别人有帮助的经验与见解' },
  { value: 1, label: '机要', tip: '邀请好友在私密空间中进行交流' },
  { value: 2, label: '同城广播', tip: '发起你所在城市的招聘、Meetup 等，需消耗积分' },
  { value: 5, label: '问答', tip: '写清楚遇到的问题，选一个悬赏金额，邀请大家帮忙解答。' },
]
const TYPE_LABELS: Record<number, string> = { 0: '帖子', 1: '机要', 2: '同城广播', 3: '思绪', 4: '历史类型（4）', 5: '问答', 6: '长文章' }
const STATEMENTS = [
  { value: 0, label: '无声明' },
  { value: 1, label: '包含 AI 辅助创作' },
  { value: 2, label: '包含剧透' },
  { value: 3, label: '虚构演绎，仅供娱乐' },
]

const OP_LABELS={'publish':'发布文章','edit':'编辑文章','draft-save':'保存草稿','draft-delete':'删除草稿','schedule':'定时发送'}
const auth=useAuthStore(),{accessToken,account,isLoggedIn}=storeToRefs(auth),operations=useV3PostsStore(),router=useRouter(),route=useRoute()
const editId=computed(()=>typeof route.params.id==='string'?route.params.id:'')
const title=ref(''),tags=ref(''),content=ref(''),type=ref(0),offer=ref(0),rewardOpen=ref(false),rewardContent=ref(''),rewardPoint=ref<number|null>(0)
const anonymous=ref(false),commentable=ref(true),notifyFollowers=ref(false),showInList=ref(true),statement=ref(0),goodPost=ref(false)
const introductionPost=computed(()=>/新人报[道到]/.test(tags.value))
const columnMode=ref<''|'__NEW__'|'existing'>(''),columnId=ref(''),columnTitle=ref(''),chapterNo=ref(''),columnCoverURL=ref(''),thoughtContent=ref('')
const drafts=ref<DraftSummary[]>([]),draftPagination=ref({p:1,size:20,total:0,pageCount:0}),draftPageNo=ref(1),draftId=ref(''),draftsError=ref(''),draftsLoading=ref(false)
const scheduleOpen=ref(false),scheduleLocal=ref(''),draftScheduledAt=ref<number|null>(null),scheduleMessage=ref(''),scheduleBoxOpen=ref(false)
function pad(n:number){return String(n).padStart(2,'0')}
function toLocalInput(ms:number){const d=new Date(ms);return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`}
function fromLocalInput(value:string){
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
  if(!m)return NaN
  const t=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]||0),0).getTime()
  return Number.isFinite(t)?t:NaN
}
function formatSchedule(ms:number){const d=new Date(ms);return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`}
const scheduleAtMs=computed(()=>fromLocalInput(scheduleLocal.value))
const curfewHint=computed(()=>{const t=scheduleAtMs.value;if(!Number.isFinite(t))return '';const d=new Date(t),hhmm=d.getHours()*100+d.getMinutes();return(hhmm<800||hhmm>1930)?'该时间处于宵禁时段：到点若近1小时内发过帖，可能发送失败。':''})
const scheduleInvalid=computed(()=>{const t=scheduleAtMs.value;if(!scheduleLocal.value)return '请选择定时时间';if(!Number.isFinite(t))return '时间格式不正确';if(t<=Date.now())return '定时时间必须晚于当前时间';return ''})
const plainDrafts=computed(()=>drafts.value.filter(d=>!d.scheduledAt))
const scheduledDrafts=computed(()=>drafts.value.filter(d=>!!d.scheduledAt))
const draftsCountLabel=computed(()=>draftsLoading.value?'读取中…':draftsError.value?'读取失败':`${plainDrafts.value.length} 份`)
const scheduledCountLabel=computed(()=>draftsLoading.value?'读取中…':draftsError.value?'读取失败':`${scheduledDrafts.value.length} 条`)
const source=ref<PostSource|null>(null),sourceLoading=ref(false),sourceError=ref(''),error=ref(''),mounted=ref(false),initialDraftResolved=ref(false),sourceTarget=ref(''),loadConfirming=ref(false),published=ref(false),needsReload=ref(false)
const offerPresets = [20, 50, 100, 200]
const minimumOffer = computed(() => Math.max(20, source.value?.qnaOfferPoint ?? 0))
const editorRef=ref<InstanceType<typeof MarkdownEditor>|null>(null),rewardEditorRef=ref<InstanceType<typeof MarkdownEditor>|null>(null),commandOrigin=Symbol('post-view')
const typeTip=computed(()=>TYPES.find(t=>t.value===type.value)?.tip||''),isLong=computed(()=>type.value===6),allowAnonymous=computed(()=>![2,5,6].includes(type.value))
const heading=computed(()=>isLong.value?(editId.value?'编辑长文章':'发布长文章'):(editId.value?'编辑帖子':'发帖'))
usePageSeo(()=>({title:heading.value,path:route.path,robots:'noindex'}))
const ready=computed(()=>mounted.value&&isLoggedIn.value&&!sourceLoading.value&&!sourceError.value&&(editId.value?source.value?.id===editId.value:initialDraftResolved.value))
const locked=computed(()=>operations.busy||operations.confirming||!!operations.pending||loadConfirming.value)
const retainedReward=computed(()=>!!editId.value&&!!source.value&&source.value.rewardPoint>0)
let generation=0,listSequence=0,sourceSequence=0,boundary='',initialForm='',localKey='',loadConfirmation:AbortController|null=null
function identity(){return`${getAuthContextVersion()}:${!!accessToken.value}:${account.value?.oId||''}:${route.fullPath}`}
function current(reader:string,version:number){return mounted.value&&isLoggedIn.value&&reader===identity()&&version===generation}
function syncEditors(){
  if(type.value!==3&&editorRef.value)content.value=editorRef.value.flush()
  if(rewardOpen.value&&rewardEditorRef.value)rewardContent.value=rewardEditorRef.value.flush()
}
useUpdateGuard('post', () => {
  if (!initialForm) return false
  const form = snapshot()
  return JSON.stringify(form) !== initialForm || (!rewardOpen.value && !!rewardContent.value.trim())
})
function toggleReward(){
  error.value=''
  try{if(rewardOpen.value&&rewardEditorRef.value)rewardContent.value=rewardEditorRef.value.flush();rewardOpen.value=!rewardOpen.value}
  catch(reason){error.value=reason instanceof Error?reason.message:'编辑器内容暂不可读取'}
}
function snapshot():PostFields{
  const reward=editId.value?retainedReward.value||rewardOpen.value:rewardOpen.value&&!isLong.value&&type.value!==5
  return{title:title.value,content:content.value,tags:tags.value,type:type.value,rewardContent:reward?rewardContent.value:'',rewardPoint:reward?Number(rewardPoint.value??0):0,qnaOfferPoint:editId.value?Number(offer.value):type.value===5?Number(offer.value):0,commentable:commentable.value,showInList:showInList.value?1:0,statement:statement.value,anonymous:editId.value?anonymous.value:allowAnonymous.value&&anonymous.value,notifyFollowers:notifyFollowers.value,columnId:columnMode.value==='existing'?columnId.value.trim():'',columnTitle:columnMode.value?columnTitle.value:'',chapterNo:columnMode.value?chapterNo.value:'',columnCoverURL:columnCoverURL.value,thoughtContent:thoughtContent.value,goodPost:goodPost.value}
}
function apply(value:PostFields){title.value=value.title;tags.value=value.tags;content.value=value.content;type.value=value.type;offer.value=value.qnaOfferPoint;rewardContent.value=value.rewardContent;rewardPoint.value=value.rewardPoint;rewardOpen.value=value.rewardPoint>0||!!value.rewardContent;anonymous.value=value.anonymous;commentable.value=value.commentable;showInList.value=value.showInList===1;statement.value=value.statement;notifyFollowers.value=value.notifyFollowers;columnId.value=value.columnId;columnTitle.value=value.columnTitle;columnMode.value=value.columnId?'existing':value.columnTitle?'__NEW__':'';chapterNo.value=value.chapterNo;columnCoverURL.value=value.columnCoverURL;thoughtContent.value=value.thoughtContent;goodPost.value=value.goodPost}
function reset(){generation++;sourceSequence++;listSequence++;loadConfirmation?.abort();loadConfirmation=null;loadConfirming.value=false;sourceTarget.value='';operations.cancelConfirmation(commandOrigin);source.value=null;sourceLoading.value=false;sourceError.value='';error.value='';draftsError.value='';drafts.value=[];draftPagination.value={p:1,size:20,total:0,pageCount:0};draftPageNo.value=1;draftsLoading.value=false;draftId.value='';localKey='';initialDraftResolved.value=false;published.value=false;needsReload.value=false;scheduleOpen.value=false;scheduleLocal.value='';draftScheduledAt.value=null;scheduleMessage.value='';scheduleBoxOpen.value=false;apply(emptyPost());initialForm=''}
function onScheduleBoxToggle(event:Event){const el=event.target;if(el instanceof HTMLDetailsElement)scheduleBoxOpen.value=el.open}
async function loadDrafts(p=draftPageNo.value){
  if(!mounted.value||!isLoggedIn.value||editId.value)return
  const reader=identity(),version=generation,sequence=++listSequence;draftsLoading.value=true;draftsError.value='';draftPageNo.value=p
  try{const result=await draftPage(p);if(current(reader,version)&&sequence===listSequence){drafts.value=result.list;draftPagination.value=result.pagination}}
  catch(reason){if(current(reader,version)&&sequence===listSequence){drafts.value=[];draftsError.value=reason instanceof Error?reason.message:'草稿列表读取失败'}}
  finally{if(current(reader,version)&&sequence===listSequence)draftsLoading.value=false}
}
async function loadDraft(id:string,initial=false){
  if(!mounted.value||!isLoggedIn.value||editId.value||((locked.value||sourceLoading.value)&&!initial))return
  if(!initial)try{syncEditors()}catch(reason){error.value=reason instanceof Error?reason.message:'编辑器内容暂不可读取';return}
  const reader=identity(),version=generation,sequence=++sourceSequence
  loadConfirmation?.abort();loadConfirmation=null
  if(!initial&&JSON.stringify(snapshot())!==initialForm){const controller=new AbortController();loadConfirmation=controller;loadConfirming.value=true;let accepted=false;try{accepted=await fpConfirm({signal:controller.signal,title:'载入草稿',message:'载入会替换当前输入，是否继续？',confirmText:'载入'})}catch(reason){if(current(reader,version))error.value=reason instanceof Error?reason.message:'载入已取消';return}finally{if(loadConfirmation===controller){loadConfirmation=null;loadConfirming.value=false}}if(operations.pending||operations.busy||operations.confirming||!accepted||controller.signal.aborted||!current(reader,version)||sequence!==sourceSequence)return}
  sourceLoading.value=true;sourceError.value='';sourceTarget.value=id
  try{const result=await draftSource(id);if(current(reader,version)&&sequence===sourceSequence){apply(result);draftId.value=result.id;draftScheduledAt.value=result.scheduledAt;scheduleLocal.value=result.scheduledAt?toLocalInput(result.scheduledAt):'';scheduleOpen.value=!!result.scheduledAt;if(result.scheduledAt)scheduleBoxOpen.value=true;scheduleMessage.value='';published.value=false;initialDraftResolved.value=true;initialForm=JSON.stringify(snapshot())}}
  catch(reason){if(current(reader,version)&&sequence===sourceSequence)sourceError.value=reason instanceof Error?reason.message:'草稿读取失败'}
  finally{if(current(reader,version)&&sequence===sourceSequence)sourceLoading.value=false}
}
async function loadEdit(){
  if(!mounted.value||!isLoggedIn.value||!editId.value)return
  const reader=identity(),version=generation,sequence=++sourceSequence;sourceLoading.value=true;sourceError.value=''
  try{const result=await postSource(editId.value);if(current(reader,version)&&sequence===sourceSequence){source.value=result;apply(result);needsReload.value=false;initialDraftResolved.value=true;initialForm=JSON.stringify(snapshot())}}
  catch(reason){if(current(reader,version)&&sequence===sourceSequence)sourceError.value=reason instanceof Error?reason.message:'原文读取失败'}
  finally{if(current(reader,version)&&sequence===sourceSequence)sourceLoading.value=false}
}
async function initialize(skipDraft=false){
  reset();if(!mounted.value||!isLoggedIn.value)return
  if(editId.value){await loadEdit();return}
  if(route.meta.long)type.value=6;else{const q=Number(route.query.type);if(TYPES.some(t=>t.value===q))type.value=q}
  if (type.value === 5) offer.value = minimumOffer.value
  if(typeof route.query.tags==='string')tags.value=route.query.tags
  const q=!skipDraft&&typeof route.query.draft==='string'?route.query.draft:'';initialDraftResolved.value=!q;initialForm=JSON.stringify(snapshot())
  if(q)void loadDraft(q,true)
  void loadDrafts(1)
}
async function reloadEdit(){
  if(locked.value||sourceLoading.value)return
  try{syncEditors()}catch(reason){error.value=reason instanceof Error?reason.message:'编辑器内容暂不可读取';return}
  const reader=identity(),version=generation
  if(JSON.stringify(snapshot())!==initialForm){const controller=new AbortController();loadConfirmation=controller;loadConfirming.value=true;let accepted=false;try{accepted=await fpConfirm({signal:controller.signal,title:'重新读取原文',message:'重新读取将替换当前输入，是否继续？',confirmText:'重新读取'})}finally{if(loadConfirmation===controller){loadConfirmation=null;loadConfirming.value=false}}if(!accepted||controller.signal.aborted||!current(reader,version)||operations.pending||operations.busy)return}
  await loadEdit()
}
function retrySource(){if(editId.value)void loadEdit();else{const q=sourceTarget.value||draftId.value||String(route.query.draft||'');if(q)void loadDraft(q,true)}}
async function after(result:PostReceipt|null,command:PostCommand|null,reader:string,version:number,owned:boolean){
  if(!result||!command||!current(reader,version))return
  clearCache()
  if(result.op==='draft-save'){
    if(owned&&(!command.id||draftId.value===command.id)){draftId.value=result.id;draftScheduledAt.value=null;scheduleMessage.value='';try{if(JSON.stringify(postInput('draft-save',snapshot(),null))===JSON.stringify(command.input))initialForm=JSON.stringify(snapshot())}catch{}}
    await loadDrafts();return
  }
  if(result.op==='schedule'){
    if(owned){
      // 等待定时发送回执期间仍能继续输入，只将与已提交内容一致的表单标为已保存。
      try {
        const scheduledInput = postInput('schedule', snapshot(), null, draftId.value, scheduleAtMs.value)
        if (JSON.stringify(scheduledInput) === JSON.stringify(command.input)) initialForm = JSON.stringify(snapshot())
      } catch { /* 当前输入已经变化，保留未保存状态。 */ }
      draftId.value=result.id
      draftScheduledAt.value=result.scheduledAt??null
      scheduleOpen.value=false
      scheduleBoxOpen.value=true
      scheduleMessage.value=result.scheduledAt?`定时发送已安排：${formatSchedule(result.scheduledAt)}`:'定时发送已安排'
    }
    await loadDrafts();return
  }
  if(result.op==='draft-delete'){if(draftId.value===command.id){draftId.value='';draftScheduledAt.value=null;scheduleMessage.value=''};await loadDrafts();return}
  let matches=false;try{matches=JSON.stringify(postInput(command.op,snapshot(),source.value,draftId.value))===JSON.stringify(command.input)}catch{}
  if(result.op==='publish'&&owned){published.value=true;if(draftId.value===command.input.draftId){draftId.value='';draftScheduledAt.value=null}}
  if(result.op==='edit'&&editId.value===result.id)needsReload.value=true
  if(owned&&matches)initialForm=JSON.stringify(snapshot())
  if(owned&&matches&&current(reader,version))await router.replace('/article/'+result.id)
}
async function run(op:PostCommand['op'],id:string){
  if(!ready.value||locked.value||(op==='publish'&&published.value)||(op==='edit'&&needsReload.value)||op==='draft-save'&&!!editId.value||op==='schedule'&&!!editId.value)return
  error.value='';scheduleMessage.value='';const reader=identity(),version=generation
  try{
    syncEditors()
    const at=op==='schedule'?scheduleAtMs.value:undefined
    if(op==='schedule'&&scheduleInvalid.value){error.value=scheduleInvalid.value;return}
    const input=postInput(op,snapshot(),source.value,draftId.value,at)
    const result=await operations.start(op,id,input,commandOrigin)
    if(!current(reader,version))return
    localKey=operations.pending?.key||''
    await after(result,operations.completed,reader,version,true)
  }catch(reason){if(current(reader,version))error.value=reason instanceof Error?reason.message:'操作失败'}
}
function submit(){void run(editId.value?'edit':'publish',editId.value)}
function saveDraft(){void run('draft-save',draftId.value)}
function schedulePost(){void run('schedule','')}
function openSchedule(){
  if(locked.value||published.value)return
  scheduleOpen.value=true
  scheduleMessage.value=''
  if(!scheduleLocal.value){
    scheduleLocal.value=toLocalInput(draftScheduledAt.value&&draftScheduledAt.value>Date.now()?draftScheduledAt.value:Date.now()+60*60*1000)
  }
}
async function dropDraft(id:string){
  if(locked.value||sourceLoading.value||!mounted.value||!isLoggedIn.value)return
  const reader=identity(),version=generation
  try{const result=await operations.start('draft-delete',id,{},commandOrigin);if(!current(reader,version))return;localKey=operations.pending?.key||'';await after(result,operations.completed,reader,version,true)}catch(reason){if(current(reader,version))error.value=reason instanceof Error?reason.message:'删除失败'}
}
async function restore(){const command=operations.pending;if(!command||operations.busy)return;const owned=localKey===command.key,reader=identity(),version=generation;const result=await operations.retry();await after(result,operations.completed,reader,version,owned)}
async function blank(){if(locked.value)return;const reader=identity();const query={...route.query};delete query.draft;await router.replace({path:route.path,query});if(mounted.value&&reader===identity())await initialize(true)}
watch(introductionPost,value=>{if(value)goodPost.value=false},{flush:'sync'})
watch([accessToken,()=>account.value?.oId,()=>route.fullPath],()=>{const next=identity();if(next===boundary)return;boundary=next;void initialize()},{flush:'sync'})
onMounted(()=>{mounted.value=true;boundary=identity();void initialize()})
onBeforeUnmount(()=>{mounted.value=false;reset()})
</script>

<template>
  <form class="post-composer fp-page fp-page--wide fp-ui" @submit.prevent="submit">
    <header class="composer-heading">
      <div>
        <div class="heading-line">
          <h1 class="fp-page-title">{{ heading }}</h1>
          <span v-if="ready" class="type-badge">{{ TYPE_LABELS[type] || '帖子' }}</span>
        </div>
        <p v-if="ready && (typeTip || isLong)" class="fp-page-description">{{ typeTip || '适合创作小说、长篇故事等' }}</p>
      </div>
      <div v-if="isLoggedIn && !editId" class="heading-panels">
        <details class="drafts fp-surface">
          <summary>草稿箱 <span class="draft-count">{{ draftsCountLabel }}</span></summary>
          <div class="draft-list">
            <p v-if="draftsLoading" role="status">正在读取草稿…</p><p v-if="draftsError" role="alert">{{ draftsError }}</p>
            <button class="fp-control" type="button" :aria-disabled="draftsLoading" @click="!draftsLoading&&loadDrafts()">{{ draftsError?'重试列表':'刷新列表' }}</button>
            <div v-for="d in plainDrafts" :key="d.id" class="draft-item">
              <div class="draft-item-main">
                <button type="button" class="ghost fp-control draft-title" :aria-disabled="locked||sourceLoading" @click="loadDraft(d.id)">{{ d.title||'无标题' }}</button>
              </div>
              <button type="button" class="ghost fp-control" :aria-disabled="locked||sourceLoading" @click="dropDraft(d.id)">删除</button>
            </div>
            <p v-if="!draftsLoading&&!draftsError&&!plainDrafts.length">暂无草稿</p>
            <nav v-if="draftPagination.pageCount>1||draftPageNo>1"><button class="fp-control" type="button" :aria-disabled="draftsLoading||draftPageNo<=1" @click="!draftsLoading&&draftPageNo>1&&loadDrafts(draftPageNo-1)">上一页</button><span>第 {{ draftPageNo }} 页</span><button class="fp-control" type="button" :aria-disabled="draftsLoading||draftPageNo>=draftPagination.pageCount" @click="!draftsLoading&&draftPageNo<draftPagination.pageCount&&loadDrafts(draftPageNo+1)">下一页</button></nav>
          </div>
        </details>
        <details class="drafts schedule-box fp-surface" :open="scheduleBoxOpen" @toggle="onScheduleBoxToggle">
          <summary>定时发送 <span class="draft-count">{{ scheduledCountLabel }}</span></summary>
          <div class="draft-list">
            <p v-if="draftsLoading" role="status">正在读取定时…</p><p v-if="draftsError" role="alert">{{ draftsError }}</p>
            <button class="fp-control" type="button" :aria-disabled="draftsLoading" @click="!draftsLoading&&loadDrafts()">{{ draftsError?'重试列表':'刷新列表' }}</button>
            <div v-for="d in scheduledDrafts" :key="d.id" class="draft-item scheduled">
              <div class="draft-item-main">
                <button type="button" class="ghost fp-control draft-title" :aria-disabled="locked||sourceLoading" @click="loadDraft(d.id)">{{ d.title||'无标题' }}</button>
                <span v-if="d.scheduledAt" class="draft-schedule-badge" role="status">将于 {{ formatSchedule(d.scheduledAt) }} 发布</span>
              </div>
              <button type="button" class="ghost fp-control" :aria-disabled="locked||sourceLoading" @click="dropDraft(d.id)">取消定时</button>
            </div>
            <p v-if="!draftsLoading&&!draftsError&&!scheduledDrafts.length">暂无定时发送</p>
          </div>
        </details>
      </div>
    </header>
    <p v-if="!isLoggedIn" class="hint">请先登录。</p>
    <template v-else>
      <template v-if="operations.pending">
        <p role="status">上次{{ OP_LABELS[operations.pending.op] }}结果待确认，目标 {{ operations.pending.id||'新内容' }}；恢复仍提交原先的内容。</p>
        <button class="fp-control" type="button" :aria-disabled="operations.busy" @click="restore()">恢复本次操作</button>
      </template>
      <p v-if="operations.message" role="status">{{ operations.message }}</p><p v-if="operations.error" role="alert">{{ operations.error }}</p>
      <p v-if="operations.receipt&&(operations.receipt.op==='publish'||operations.receipt.op==='edit')">文章 {{ operations.receipt.id }} 已确认。<RouterLink :to="'/article/'+operations.receipt.id">查看文章</RouterLink></p>
      <button class="fp-control" v-if="operations.receipt?.op==='draft-save'&&!editId" type="button" :aria-disabled="locked" @click="loadDraft(operations.receipt.id)">载入刚才保存的草稿</button>
      <p v-if="sourceLoading" role="status">正在读取原文…</p><p v-if="sourceError" role="alert">{{ sourceError }}</p>
      <button class="fp-control" v-if="sourceError" type="button" @click="retrySource()">重试原文</button><button class="fp-control" v-if="!editId&&sourceError&&initialDraftResolved" type="button" @click="sourceError=''">保留当前输入</button><button class="fp-control" v-if="!editId&&sourceError" type="button" @click="blank()">新建空白文章</button>
      <template v-if="ready">
      <p v-if="published" role="status">本次文章已发布。<button class="fp-control" type="button" @click="published=false">将当前输入作为新文章</button></p>
      <p v-if="needsReload" role="status">编辑已确认，继续编辑前请重新读取原文。<button class="fp-control" type="button" @click="reloadEdit()">重新读取原文后继续编辑</button></p>
      <p v-if="source&&source.status!==0" role="status">当前文章不可编辑，可查看源码。</p>
      <div class="compose-grid">
        <section class="writing-panel fp-surface" aria-labelledby="writing-title">
          <h2 id="writing-title" class="section-title">内容编辑</h2>
          <label class="title-field">标题
            <input v-model="title" class="title-input fp-control" required placeholder="标题" />
          </label>
          <div class="body-toolbar"><span>正文</span><EmojiPicker @insert="(md) => editorRef?.insert(md)" /></div>
          <textarea class="fp-control" v-if="type===3" v-model="content" aria-label="思绪回放记录" rows="12" /><p v-if="type===3" class="hint">思绪回放记录修改需保留原格式，不能作为普通 Markdown 发布。</p>
          <MarkdownEditor v-else
            ref="editorRef"
            v-model="content"
            :height="500"
            outline
            :placeholder="type === 1 ? '机要内容仅被 @ 的用户可见' : '支持 Markdown，可直接粘贴或拖拽上传图片'"
          />
          <section v-if="!isLong && type !== 5" class="reward">
            <div class="reward-heading">
              <div><h3>打赏内容</h3><p class="hint">可另写一段正文，仅对打赏过的用户可见。</p></div>
              <button type="button" class="fp-control" :aria-expanded="rewardOpen" @click="toggleReward">
                {{ rewardOpen ? retainedReward ? '收起打赏设置' : '取消打赏' : '打赏' }}
              </button>
            </div>
            <template v-if="rewardOpen">
              <MarkdownEditor ref="rewardEditorRef" v-model="rewardContent" :height="200" placeholder="打赏后可见的内容" />
              <label class="inline-field">打赏积分
                <input class="fp-control" v-model.number="rewardPoint" type="number" min="1" max="2147483647" placeholder="打赏积分" />
              </label>
            </template>
          </section>
        </section>

        <div class="publish-rail">
          <section v-if="isLong" class="column-form fp-surface">
            <h2 class="section-title">专栏设置</h2>
            <p class="hint">可将长文归入已有专栏，或新建专栏进行连载。</p>
            <label class="inline-field">
              所属专栏
              <select class="fp-control" v-model="columnMode">
                <option value="">不归属专栏（独立长文）</option>
                <option value="existing">已有专栏</option>
                <option value="__NEW__">+ 新建专栏</option>
              </select>
            </label>
            <AuthorColumnPicker v-if="columnMode === 'existing'" :model-value="columnId" :current-title="columnTitle" :disabled="locked" @select="column => { columnId=column.id; columnTitle=column.title }" />
            <label v-if="columnMode === '__NEW__'" class="inline-field">
              新专栏名称
              <input class="fp-control" v-model="columnTitle" maxlength="64" placeholder="请输入专栏名称（例如：《三体》）" />
            </label>
            <label v-if="columnMode" class="inline-field">
              章节号
              <input class="fp-control" v-model="chapterNo" inputmode="numeric" placeholder="可选，留空自动排在该专栏末尾" />
            </label>
            <p class="type-tip">同一专栏按章节号排序，阅读页将自动显示章节目录与上下章跳转。</p>
          </section>

          <section v-else class="settings fp-surface">
            <h2 class="section-title">发布设置</h2>
            <TagInput v-model="tags" />
            <div v-if="type === 5" class="inline-field">
              <label for="qna-offer">悬赏积分</label>
              <div class="offer-presets" role="group" aria-label="快速选择悬赏积分">
                <button v-for="amount in offerPresets" :key="amount" class="fp-control" type="button"
                  :aria-pressed="offer === amount" :disabled="locked || amount < minimumOffer"
                  @click="offer = amount">{{ amount }}</button>
              </div>
              <input id="qna-offer" class="fp-control" v-model.number="offer" type="number" :min="minimumOffer"
                max="2147483647" :disabled="locked" aria-describedby="qna-offer-hint" placeholder="自填悬赏积分" />
              <p id="qna-offer-hint" class="hint">至少 {{ minimumOffer }} 积分，发布后只能增加。采纳署名回答时支付悬赏，匿名回答免付。</p>
            </div>
            <label class="inline-field">
              创作声明
              <select class="fp-control" v-model.number="statement">
                <option v-for="s in STATEMENTS" :key="s.value" :value="s.value">{{ s.label }}</option>
              </select>
            </label>
            <fieldset class="visibility-options"><legend>可见性与互动</legend>
              <label v-if="allowAnonymous" class="check">
                <input v-model="anonymous" type="checkbox" :disabled="Boolean(editId)" />匿名
              </label>
              <label class="check"><input v-model="showInList" type="checkbox" />在列表展示</label>
              <label class="check"><input v-model="commentable" type="checkbox" />允许回帖</label>
              <label class="check"><input v-model="notifyFollowers" type="checkbox" />通知关注者</label>
            </fieldset>
          </section>

          <section class="submit-panel fp-surface">
            <h2 class="section-title">{{ editId ? '保存修改' : '发布文章' }}</h2>
            <div v-if="!editId && type !== 3" class="quality-option">
              <label class="check">
                <input v-model="goodPost" type="checkbox" :disabled="locked || published || introductionPost" aria-describedby="good-post-hint" />这是好帖（获取优质奖励）
              </label>
              <span id="good-post-hint" class="hint" aria-live="polite">
                <template v-if="introductionPost">新人报道帖不能标记为好帖。</template>
                <RouterLink v-else to="/article/1683775497629" target="_blank" rel="noopener">好帖奖励说明</RouterLink>
              </span>
            </div>
            <p v-if="error" class="err fp-state" role="alert">{{ error }}</p>
            <div v-if="!editId && (scheduleMessage || draftScheduledAt)" class="schedule-status" role="status" aria-live="polite">
              <strong>{{ scheduleMessage || '定时发送已安排' }}</strong>
              <p v-if="draftScheduledAt">到点会自动发布，并发送站内通知；失败会保留草稿。需要改时间就点「修改定时」。</p>
              <p v-else>到点会自动发布，并发送站内通知。</p>
            </div>
            <div v-if="!editId && scheduleOpen" class="schedule-panel">
              <label class="inline-field">定时发送时间
                <input class="fp-control" v-model="scheduleLocal" type="datetime-local" :min="toLocalInput(Date.now()+60*1000)" />
              </label>
              <p v-if="scheduleInvalid" class="err fp-state" role="alert">{{ scheduleInvalid }}</p>
              <p v-else-if="curfewHint" class="hint" role="status">{{ curfewHint }}</p>
            </div>
            <div class="submit-actions">
              <button v-if="!editId" type="button" class="ghost fp-control" :aria-disabled="locked||!ready" @click="saveDraft">
                {{ operations.busy ? '保存中…' : '存草稿' }}
              </button>
              <button v-if="!editId && type !== 3" type="button" class="ghost fp-control" :aria-disabled="locked||!ready||published" @click="scheduleOpen ? schedulePost() : openSchedule()">
                {{ operations.busy ? '提交中…' : scheduleOpen ? '确认定时' : draftScheduledAt ? '修改定时' : '定时发送' }}
              </button>
              <button data-tone="primary" class="fp-control" type="submit" :aria-disabled="locked||!ready||published||needsReload||!!source&&source.status!==0">
                {{ operations.busy ? '提交中…' : editId ? '保存' : '发布' }}
              </button>
            </div>
          </section>
        </div>
      </div>
      </template>
    </template>
  </form>
</template>

<style scoped lang="scss" src="./post-form.scss"></style>
