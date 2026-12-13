import {onScopeDispose,ref,watch} from 'vue'
import {defineStore,storeToRefs} from 'pinia'
import {ApiError,getAuthContextVersion} from '@/api/http'
import {privateUnread} from '@/api/v3-messages'
import {subscribeMessageChanges} from '@/api/v3-realtime'
import {useAuthStore} from '@/stores/auth'
import {useV3MessagesStore} from '@/stores/v3Messages'
/** Shared messages subscription/count for header, drawer and full page; never stores message bodies. */
export const usePrivateInboxStore=defineStore('private-inbox',()=>{
 const {accessToken,account}=storeToRefs(useAuthStore()),writes=useV3MessagesStore()
 const unreadTotal=ref<number|null>(null),loading=ref(false),error=ref(''),revision=ref(0),inboxOpen=ref(false),inboxPeer=ref(''),inboxPeerId=ref('')
 let generation=0,sequence=0,boundary=getAuthContextVersion(),owner=account.value?.oId,stopSubscription:(()=>void)|null=null,dirty=false
 let refreshTimer: ReturnType<typeof setTimeout> | undefined
 let pausedCount = false, resumeRevision = 0
 const active=()=>!import.meta.env.SSR&&!!accessToken.value&&!!account.value?.oId
 // 只补未读数，不失效会话列表，也不触发会话自动标记已读。
 function resumeCount() {
   resumeRevision++
   if (pausedCount && stopSubscription && active() && boundary === getAuthContextVersion()
     && !loading.value && refreshTimer === undefined) void refreshUnread()
 }
 async function refreshUnread() {
   if (!active()) return
   if (loading.value) { dirty = true; return }
   const run = generation, seq = ++sequence, reader = account.value!.oId, context = getAuthContextVersion(), resume = resumeRevision
   const valid = () => active() && run === generation && seq === sequence && reader === account.value?.oId && context === getAuthContextVersion()
   pausedCount = false
   loading.value = true
   error.value = ''
   try {
     const count = await privateUnread()
     if (valid()) unreadTotal.value = count
   } catch (failure) {
     if (valid()) {
       pausedCount = !!stopSubscription && failure instanceof ApiError && failure.code === 'home_reads_paused'
       unreadTotal.value = null
       error.value = '私信未读数暂不可用'
     }
   } finally {
     if (valid()) {
       loading.value = false
       // 恢复事件可能先于暂停错误抵达，和在途失效合并成一次重读。
       const again = pausedCount ? resume !== resumeRevision && refreshTimer === undefined : dirty
       dirty = false
       if (again) void refreshUnread()
     }
   }
 }
 function invalidate(){
   clearTimeout(refreshTimer)
   refreshTimer = undefined
   if(!active())return
   revision.value++
   void refreshUnread()
 }
 function scheduleRefresh(){
   if(!active() || refreshTimer !== undefined)return
   refreshTimer = setTimeout(invalidate, 100)
 }
 function disconnect(){pausedCount=false;clearTimeout(refreshTimer);refreshTimer=undefined;stopSubscription?.();stopSubscription=null}
 function clear(){generation++;sequence++;dirty=false;loading.value=false;unreadTotal.value=null;error.value='';revision.value=0;inboxOpen.value=false;inboxPeer.value='';inboxPeerId.value='';disconnect()}
 function showInbox(name='',id=''){if(!active())return;inboxPeer.value=name;inboxPeerId.value=id;inboxOpen.value=true}
 function bind() {
   const next = getAuthContextVersion(), actor = account.value?.oId
   if (!active() || next !== boundary || actor !== owner) clear()
   else { generation++; sequence++; dirty = false; loading.value = false; disconnect() }
   boundary = next; owner = actor
   if (!active()) return
   const run = generation
   stopSubscription = subscribeMessageChanges(
     () => { if (run === generation) scheduleRefresh() },
     () => { if (run === generation && !loading.value && refreshTimer === undefined) void refreshUnread() },
   )
 }
 const stopAuth=watch([accessToken,()=>account.value?.oId],bind,{flush:'sync',immediate:true})
 const stopWrites=watch(()=>writes.revision,()=>{if(writes.completed)invalidate()},{flush:'post'})
 if(!import.meta.env.SSR){
   window.addEventListener('focus',scheduleRefresh)
   window.addEventListener('fp:home-reads-resumed',resumeCount)
 }
 onScopeDispose(()=>{
   stopAuth();stopWrites();clear()
   if(!import.meta.env.SSR){
     window.removeEventListener('focus',scheduleRefresh)
     window.removeEventListener('fp:home-reads-resumed',resumeCount)
   }
 })
 return{unreadTotal,loading,error,revision,inboxOpen,inboxPeer,inboxPeerId,refreshUnread,invalidate,showInbox,clear}
})
