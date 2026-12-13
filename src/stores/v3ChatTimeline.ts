import {defineStore,storeToRefs} from 'pinia'
import {onScopeDispose,ref,watch} from 'vue'
import {ApiError,getAuthContextVersion} from '@/api/http'
import {chatMessagePage,chatTopic,isNightSakuraMessage,type ChatMessage} from '@/api/v3-chat-messages'
import {subscribeChatChanges,type ChatBarrageEvent,type ChatRealtimeEvent,type ChatRoomNotice} from '@/api/v3-realtime'
import {useAuthStore} from '@/stores/auth'
import {useV3ReactionsStore} from '@/stores/v3Reactions'
export const useV3ChatTimelineStore=defineStore('v3-chat-timeline',()=>{
 const {accessToken,account}=storeToRefs(useAuthStore()),reactions=useV3ReactionsStore()
 const barrage=ref<ChatBarrageEvent|null>(null)
 const notices=ref<ChatRoomNotice[]>([])
 const changeHint=ref<{id:string;version:number}|null>(null)
 const sakuraArrival = ref<string | null>(null)
 const nodeName = ref('')
 // 只在当前账号的内存里保存阅读锚点。正文始终由当前窗口或独立上下文请求提供。
 const readingAnchor = ref(''), latestRevision = ref(0), syncRevision = ref(0)
 const messages=ref<ChatMessage[]>([]),loading=ref(false),loadingMore=ref(false),hasMore=ref(false),error=ref(''),connected=ref(false),connecting=ref(false),topic=ref(''),topicError=ref('')
 let wanted=false,blocked=false,generation=0,latestRun=0,before='',oldestRun=0,version=0,boundary=getAuthContextVersion(),owner=account.value?.oId,stop:(()=>void)|null=null,latestAbort:AbortController|null=null,olderAbort:AbortController|null=null,topicAbort:AbortController|null=null,topicRun=0,topicBusy=false,topicDirty=false
 let cancelStartup: (() => void) | undefined
 let primeStartup: (() => void) | undefined
 let cleared = false
 let readsWanted = false, startupReady = false
 let snapshotRecovery: ReturnType<typeof setTimeout> | undefined
 const removed=new Set<string>()
 const localChanges=new Map<string,{version:number;message:ChatMessage|null}>()
 const active=()=>!blocked&&!import.meta.env.SSR&&!!accessToken.value&&!!account.value?.oId
 function proof(requireConsumer=true){const run=generation,context=getAuthContextVersion(),actor=account.value?.oId;return()=>(!requireConsumer||wanted)&&active()&&run===generation&&context===getAuthContextVersion()&&actor===account.value?.oId}
 function clear(){cancelStartup?.();cleared=false;readingAnchor.value='';barrage.value=null;notices.value=[];sakuraArrival.value=null;changeHint.value={id:'',version:++version};blocked=false;generation++;latestRun++;oldestRun++;topicRun++;latestAbort?.abort();olderAbort?.abort();topicAbort?.abort();latestAbort=olderAbort=topicAbort=null;cancelSnapshotRecovery();stop?.();stop=null;messages.value=[];before='';hasMore.value=false;loading.value=false;loadingMore.value=false;connected.value=false;connecting.value=false;nodeName.value='';topic.value='';topicError.value='';error.value='';localChanges.clear();removed.clear();version=0;topicBusy=false;topicDirty=false}
 function deny(){clear();blocked=true;error.value='聊天室授权不可用，请重新登录或授权'}
 // 历史接口已严格校验 ID 递增。新消息通常直接追加，乱序或更新只定位对应位置。
 function position(id: string) {
   const list = messages.value, target = BigInt(id)
   let left = 0, right = list.length
   while (left < right) {
     const mid = Math.floor((left + right) / 2)
     if (BigInt(list[mid]!.id) < target) left = mid + 1
     else right = mid
   }
   return left
 }
 function merge(message: ChatMessage) {
   const list = messages.value
   if (!list.length || BigInt(message.id) > BigInt(list.at(-1)!.id)) {
     list.push(message)
     return
   }
   const index = position(message.id)
   if (list[index]?.id === message.id) list[index] = message
   else list.splice(index, 0, message)
 }
 function upsertConfirmed(message: ChatMessage, created = true) {
   if (!active() || removed.has(message.id)) return
   const isArrival = created && isNightSakuraMessage(message)
     && !loading.value && !messages.value.some(item => item.id === message.id)
     && (!messages.value.length || BigInt(message.id) > BigInt(messages.value.at(-1)!.id))
   const seq = ++version
   changeHint.value = { id: message.id, version: seq }
   localChanges.set(message.id, { version: seq, message })
   if (isArrival) sakuraArrival.value = message.id
   merge(message)
 }
 function removeConfirmed(id:string){if(!active())return;removed.add(id);const seq=++version;changeHint.value={id,version:seq};localChanges.set(id,{version:seq,message:null});messages.value=messages.value.filter(m=>m.id!==id);reactions.invalidate('chat',id)}
 async function readTopic(){const valid=proof(false);if(!valid())return;if(topicBusy){topicDirty=true;return}topicBusy=true;const run=++topicRun,abort=new AbortController();topicAbort=abort;topicError.value='';try{const value=await chatTopic(abort.signal);if(valid()&&run===topicRun)topic.value=value}catch(e){if(valid()&&run===topicRun&&!abort.signal.aborted){if(e instanceof ApiError&&[401,403].includes(e.status))deny();else topicError.value=e instanceof Error?e.message:'话题读取失败'}}finally{if(valid()&&run===topicRun){topicBusy=false;topicAbort=null;if(topicDirty){topicDirty=false;void readTopic()}}}}
 function readLatest(){
   cleared=false
   return refreshWindow()
 }
 async function refreshWindow(){
   const valid=proof()
   if(!valid())return
   // 清屏后只核对保留下来的范围，断线期间的撤回仍须生效。
   const floor = cleared ? messages.value[0]?.id : undefined
   if (cleared && !floor) return
   latestAbort?.abort()
   olderAbort?.abort()
   oldestRun++
   loadingMore.value=false
   const run=++latestRun,start=version,abort=new AbortController()
   latestAbort=abort
   loading.value=true
   error.value=''
   try{
     const page=await chatMessagePage({size:20},abort.signal)
     if(!valid()||run!==latestRun||abort.signal.aborted)return
     messages.value=page.list.filter(m=>!removed.has(m.id) && (!floor || BigInt(m.id)>=BigInt(floor)))
     for(const [id,change] of localChanges)if(change.version>start){
       if(change.message)merge(change.message)
       else messages.value=messages.value.filter(m=>m.id!==id)
     }
     before=floor?'':page.nextBefore
     hasMore.value=!floor && page.hasMore
     for(const [id,change]of localChanges)if(change.version<=start)localChanges.delete(id)
     latestRevision.value++
   }catch(e){
     if(valid()&&run===latestRun&&!abort.signal.aborted){
       error.value=e instanceof Error?e.message:'历史读取失败'
       if(e instanceof ApiError&&[401,403].includes(e.status))deny()
     }
   }finally{
     if(valid()&&run===latestRun){loading.value=false;latestAbort=null}
   }
 }
 async function loadMore(){const valid=proof();if(!valid()||loading.value||loadingMore.value||!hasMore.value||!before)return;const run=++oldestRun,cursor=before,start=version,abort=new AbortController();olderAbort=abort;loadingMore.value=true;error.value='';try{const page=await chatMessagePage({before:cursor,size:20},abort.signal);if(!valid()||run!==oldestRun||abort.signal.aborted)return;const known=new Set(messages.value.map(m=>m.id));for(const message of page.list)if(!removed.has(message.id)&&!known.has(message.id)&&(localChanges.get(message.id)?.version||0)<=start)merge(message);if(page.nextBefore)before=page.nextBefore;hasMore.value=page.hasMore}catch(e){if(valid()&&run===oldestRun&&!abort.signal.aborted){if(e instanceof ApiError&&[401,403].includes(e.status))deny();else error.value=e instanceof Error?e.message:'更早历史读取失败'}}finally{if(valid()&&run===oldestRun){loadingMore.value=false;olderAbort=null}}}
 function cancelSnapshotRecovery(){
   clearTimeout(snapshotRecovery)
   snapshotRecovery=undefined
 }
 function reconcileMissingSnapshot(){
   if(snapshotRecovery!==undefined)return
   const valid=proof()
   snapshotRecovery=setTimeout(()=>{
     snapshotRecovery=undefined
     if(!valid())return
     if(loading.value)reconcileMissingSnapshot()
     else void refreshWindow()
   },1000)
 }
 function sync(keepVisible = true){
   if(!wanted||!readsWanted||!active())return
   changeHint.value={id:'',version:++version}
   syncRevision.value++
   localChanges.clear()
   cancelSnapshotRecovery()
   if(!keepVisible){messages.value=[];before='';hasMore.value=false}
   void refreshWindow()
   void readTopic()
 }
 function event(value:ChatRealtimeEvent){
   if(!wanted||!active())return
   if (value.type === 'notice') {
     const notice = value.notice
     if (!notices.value.some(item => item.id === notice.id)) {
       notices.value = [...notices.value, notice].slice(-40)
     }
     return
   }
   if(value.type==='barrage'){barrage.value=value.barrage;return}
   // 只接收全局事件时仍保留撤回记录，避免之后的旧历史或迟到的发送详情复活消息。
   if(value.type==='deleted'){if(!removed.has(value.id))removeConfirmed(value.id);return}
   if(!readsWanted)return
   if(value.type==='sync'){sync();return}
   if(value.type==='topic'){void readTopic();return}
   if(removed.has(value.id))return
   if(value.type==='reactions'){
     if (value.snapshot || value.reactionsUnavailable) {
       const index = position(value.id), message = messages.value[index]
       if (message?.id === value.id && message.type !== 'unavailable') {
         const next = {...message,reactions:value.snapshot,reactionsUnavailable:value.reactionsUnavailable,
           reactionReadStarted:performance.now()}
         localChanges.set(value.id,{version:++version,message:next})
         messages.value[index] = next
       }
     }
     if (!value.reactionsUnavailable) reactions.invalidate('chat',value.id,false,value.snapshot)
     return
   }
   if(value.message)upsertConfirmed(value.message, value.created === true)
   else {
     changeHint.value={id:value.id,version:++version}
     reconcileMissingSnapshot()
   }
 }
 function clearVisible(keepLatest=0){readingAnchor.value='';cleared=true;notices.value=[];latestRun++;oldestRun++;latestAbort?.abort();olderAbort?.abort();cancelSnapshotRecovery();localChanges.clear();messages.value=keepLatest>0?messages.value.slice(-keepLatest):[];before='';hasMore.value=false;loading.value=false;loadingMore.value=false;error.value=''}
 // 仅实际进入聊天室时提前读首屏。首页订阅、折叠预览及已有内存窗口沿用原有时序。
 function primeRoom(){ primeStartup?.() }
 function bind() {
   stop?.()
   startupReady = false
   const valid = proof()
   let initialLatestRun = latestRun
   let provisional: Promise<void> | undefined
   nodeName.value = ''
   connecting.value = true
   return new Promise<void>(resolve => {
     const fallback = setTimeout(start, 1500)
     primeStartup = () => {
       if (!valid() || !readsWanted || startupReady || cleared || provisional ||
           loading.value || messages.value.length || initialLatestRun !== latestRun) return
       provisional = readLatest()
       initialLatestRun = latestRun
     }
     cancelStartup = () => {
       clearTimeout(fallback)
       primeStartup = undefined
       cancelStartup = undefined
       resolve()
     }
     function start() {
       if (startupReady || !valid()) return
       startupReady = true
       primeStartup = undefined
       clearTimeout(fallback)
       if (!readsWanted) {
         cancelStartup = undefined
         resolve()
         return
       }
       // 连接仍慢时复用首屏；ready 后必须以新快照补齐订阅之前的撤回、更新与新增。
       // refreshWindow 会作废仍在途的旧读，订阅后的变动则按版本叠加到新窗口。
       let history: Promise<void> | undefined
       if (initialLatestRun === latestRun) {
         history = provisional && !connected.value ? provisional : refreshWindow()
       }
       void Promise.all([history, readTopic()]).then(() => {
         if (valid()) cancelStartup = undefined
         resolve()
       })
     }
     stop = subscribeChatChanges(value => {
       if (valid()) event(value)
     }, (state, name) => {
       if (!valid()) return
       connected.value = state === 'ready'
       connecting.value = state === 'connecting'
       nodeName.value = state === 'ready' ? name ?? '' : ''
       if (state === 'ready') {
         if (startupReady) sync(true)
         else start()
       } else if (state === 'blocked') {
         start()
         error.value = '聊天室实时授权不可用，请重新登录或授权'
       }
     })
   })
 }
 async function connect(withReads = true) {
   const activateReads = withReads && !readsWanted
   wanted = true
   readsWanted ||= withReads
   if (!active()) {
     if (!blocked && readsWanted) error.value = '登录后可读取聊天室消息'
     return
   }
   if (stop) {
     // 已经 ready（或已触发慢连接兜底）后才出现读者，直接补取窗口，不重复申请票据。
     if (activateReads && startupReady) await Promise.all([readLatest(), readTopic()])
     return
   }
   await bind()
 }
 function pauseReads() {
   readsWanted = false
   latestRun++; oldestRun++; topicRun++
   latestAbort?.abort(); olderAbort?.abort(); topicAbort?.abort()
   latestAbort = olderAbort = topicAbort = null
   cancelSnapshotRecovery()
   loading.value = loadingMore.value = topicBusy = topicDirty = false
 }
 // 页面离开仅释放网络资源；同一身份的消息仍在内存中，返回时先显示再校验。
 function disconnect(){
   wanted=false;cleared=false;cancelStartup?.();generation++;pauseReads();stop?.();stop=null
   connected.value=false;connecting.value=false;nodeName.value=''
   barrage.value=null;notices.value=[]
 }
 const stopAuth=watch([accessToken,()=>account.value?.oId],()=>{blocked=false;const next=getAuthContextVersion(),actor=account.value?.oId,changed=next!==boundary||actor!==owner||!accessToken.value;if(changed)clear();else{cancelStartup?.();generation++;latestRun++;oldestRun++;topicRun++;latestAbort?.abort();olderAbort?.abort();topicAbort?.abort();cancelSnapshotRecovery();stop?.();stop=null;loading.value=false;loadingMore.value=false;topicBusy=false;topicDirty=false}boundary=next;owner=actor;if(wanted&&active())void bind()},{flush:'sync'})
 onScopeDispose(()=>{stopAuth();wanted=false;clear()})
 return{barrage,notices,changeHint,sakuraArrival,messages,loading,loadingMore,hasMore,error,connected,connecting,nodeName,topic,topicError,readingAnchor,latestRevision,syncRevision,primeRoom,connect,pauseReads,disconnect,loadMore,readLatest,readTopic,sync,clearVisible,upsertConfirmed,removeConfirmed}
})
