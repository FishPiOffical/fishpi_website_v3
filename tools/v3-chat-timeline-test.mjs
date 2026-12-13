import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{ref,nextTick}from'vue';import{createPinia,defineStore}from'pinia'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`);return s}
const state=globalThis.__timeline={context:1,calls:[],dispatch:null,subscriptions:[],reactions:[]};const http=url(`export function retryAfterAt(){throw Error("Unexpected rate limit")} export class ApiError extends Error{constructor(m,status=0,code){super(m);this.status=status;this.code=code}}export function getAccessToken(){return 'fixture-token'}export function getAuthContextVersion(){return globalThis.__timeline.context}export async function request(path,init){globalThis.__timeline.calls.push({path,init});return globalThis.__timeline.dispatch(path,init)}`),{ApiError}=await import(http)
const bubbleStyleURL=url(compile(await fs.readFile('src/utils/bubbleStyle.ts','utf8')))
const appearanceURL=url(compile(await fs.readFile('src/utils/chatAppearance.ts','utf8')).replaceAll("'@/utils/bubbleStyle'",`'${bubbleStyleURL}'`))
const apiURL=url(replace(compile(await fs.readFile('src/api/v3-chat-messages.ts','utf8')).replaceAll("'./v3-reactions'", "'"+url(compile(await fs.readFile('src/api/v3-reactions.ts','utf8')).replace("from './http'",`from '${http}'`))+"'"),[['./http',http],['@/utils/chatAppearance',appearanceURL]])),api=await import(apiURL)
const auth=defineStore('timeline-auth',()=>({accessToken:ref('A'),account:ref({oId:'1'})}));globalThis.__timelineAuth=auth;const authURL=url('export const useAuthStore=globalThis.__timelineAuth'),rtURL=url('export function subscribeChatChanges(event,state){const sub={event,state,closed:false};globalThis.__timeline.subscriptions.push(sub);queueMicrotask(()=>{if(!sub.closed&&globalThis.__timeline.autoReady!==false)state("ready")});return()=>sub.closed=true}'),reactionURL=url('export function useV3ReactionsStore(){return{invalidate(kind,id){globalThis.__timeline.reactions.push([kind,id])}}}')
const storeURL=url(replace(compile((await fs.readFile('src/stores/v3ChatTimeline.ts','utf8')).replaceAll('import.meta.env.SSR','false')),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-chat-messages',apiURL],['@/api/v3-realtime',rtURL],['@/stores/auth',authURL],['@/stores/v3Reactions',reactionURL]])),{useV3ChatTimelineStore}=await import(storeURL),tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();await nextTick()},env=data=>({code:0,data})
const msg=(id,content='body '+id)=>({id,createdAt:Number(id),type:'text',content,contentHtml:'<p>'+content+'</p>',author:{id:'2',userName:'other',userNickname:'',userAvatarURL:''},client:'Web/Website',card:{}}),page=(list=[msg('11'),msg('12')],hasMore=true)=>({list,hasMore,nextBefore:list[0]?.id||'',nextAfter:list.at(-1)?.id||''})
let latest=[msg('11'),msg('12')],older=[msg('9'),msg('10')],historyFail=false;const dispatch=async path=>{if(path==='/api/v3/chat/topic')return env({text:'current topic'});if(path.includes('/messages?')){if(historyFail)throw new ApiError('history503',503);return env(path.includes('before=')?page(older,false):page(latest,true))}throw new Error('Unexpected request '+path)};state.dispatch=dispatch
await api.chatMessagePage({before:'11'});assert.equal(state.calls.at(-1).path,'/api/v3/chat/messages?size=20&before=11');let count=state.calls.length;await assert.rejects(api.chatMessagePage({before:'11',after:'12'}),e=>e.status===422);assert.equal(state.calls.length,count);for(const data of [page([msg('12'),msg('11')]),page([msg('11'),msg('11')]),{...page(),nextBefore:'9'}]){state.dispatch=async()=>env(data);await assert.rejects(api.chatMessagePage(),e=>e.status===502)}state.dispatch=dispatch
console.log('PASS timeline 1 actual cursor API validates order, boundaries, duplicate IDs and matching next cursors')
function setup(){const pinia=createPinia(),store=useV3ChatTimelineStore(pinia);return{pinia,store,user:auth(pinia)}}
let view=setup();count=state.calls.length;await view.store.connect();assert.deepEqual(view.store.messages.map(m=>m.id),['11','12']);assert.equal(view.store.topic,'current topic');assert.equal(view.store.connected,true);assert.deepEqual(state.calls.slice(count).map(c=>c.path),['/api/v3/chat/messages?size=20','/api/v3/chat/topic']);const subscriptions=state.subscriptions.length;await view.store.connect();assert.equal(state.subscriptions.length,subscriptions);view.store.$dispose()
console.log('PASS timeline 2 current HTTP history/topic, ready is transport authentication, repeated connect shares subscription')
view=setup();await view.store.connect();await view.store.loadMore();assert.deepEqual(view.store.messages.map(m=>m.id),['9','10','11','12']);assert.equal(view.store.hasMore,false);assert.ok(state.calls.some(c=>c.path.includes('before=11')));view.store.$dispose()
console.log('PASS timeline 3 older cursor prepends ascending rows with server hasMore rather than page guesses')
view=setup();await view.store.connect();historyFail=true;await view.store.loadMore();assert.match(view.store.error,/503/);assert.equal(view.store.hasMore,true);historyFail=false;await view.store.loadMore();assert.equal(state.calls.at(-1).path,'/api/v3/chat/messages?size=20&before=11');view.store.$dispose()
console.log('PASS timeline 4 failed older read preserves original cursor and current history for exact retry')
view=setup();await view.store.connect();count=state.calls.length;const updating=state.subscriptions.at(-1);updating.event({type:'message',id:'12',message:msg('12','pushed update')});updating.event({type:'message',id:'13',message:msg('13')});assert.equal(view.store.messages.find(m=>m.id==='12').content,'pushed update');updating.event({type:'deleted',id:'12'});updating.event({type:'message',id:'12',message:msg('12','stale update')});assert.deepEqual(view.store.messages.map(m=>m.id),['11','13']);assert.equal(state.calls.length,count);view.store.$dispose()
console.log('PASS timeline 5 pushed create/update and deletion render without HTTP or resurrecting tombstones')
view=setup();await view.store.connect();count=state.calls.length;const legacy=state.subscriptions.at(-1);latest=[msg('11'),msg('12'),msg('13')];legacy.event({type:'message',id:'12'});legacy.event({type:'message',id:'13'});assert.equal(state.calls.length,count);await new Promise(resolve=>setTimeout(resolve,1050));assert.deepEqual(state.calls.slice(count).map(c=>c.path),['/api/v3/chat/messages?size=20']);assert.equal(view.store.messages.at(-1).id,'13');view.store.$dispose();latest=[msg('11'),msg('12')]
console.log('PASS timeline 6 metadata-only frames share one delayed history reconciliation')
view=setup();let latestRelease;state.dispatch=path=>path.includes('/messages?')?new Promise(r=>latestRelease=r):dispatch(path);const loading=view.store.connect();await tick();state.subscriptions.at(-1).event({type:'message',id:'20',message:msg('20','pushed during history')});latestRelease(env(page()));await loading;assert.ok(view.store.messages.some(m=>m.id==='20'));view.store.$dispose();state.dispatch=dispatch
console.log('PASS timeline 7 WebSocket snapshot during initial read survives an older history snapshot')
view=setup();await view.store.connect();let olderRelease;state.dispatch=async path=>path.includes('before=')?new Promise(r=>olderRelease=r):dispatch(path);const oldLoading=view.store.loadMore();await tick();state.subscriptions.at(-1).event({type:'deleted',id:'9'});await tick();olderRelease(env(page([msg('9'),msg('10')],false)));await oldLoading;assert.ok(!view.store.messages.some(m=>m.id==='9'));view.store.$dispose();state.dispatch=dispatch
console.log('PASS timeline 8 older page cannot resurrect a target deleted while the page was in flight')
view=setup();await view.store.connect();count=state.calls.length;state.subscriptions.at(-1).event({type:'reactions',id:'12'});await tick();assert.deepEqual(state.reactions.at(-1),['chat','12']);assert.equal(state.calls.length,count);state.subscriptions.at(-1).event({type:'topic'});await tick();assert.equal(state.calls.at(-1).path,'/api/v3/chat/topic');view.store.$dispose()
console.log('PASS timeline 9 reaction invalidates only its target, topic event reads topic rather than a message')
view=setup();await view.store.connect();const syncing=state.subscriptions.at(-1);count=state.calls.length;syncing.event({type:'message',id:'12'});latest=[msg('30','fresh window')];syncing.event({type:'sync'});await new Promise(resolve=>setTimeout(resolve,1050));assert.deepEqual(view.store.messages.map(m=>m.id),['30']);assert.deepEqual(state.calls.slice(count).map(c=>c.path),['/api/v3/chat/messages?size=20','/api/v3/chat/topic']);view.store.$dispose();latest=[msg('11'),msg('12')]
console.log('PASS timeline 10 sync replaces the window and cancels scheduled reconciliation')
view=setup();await view.store.connect();let latePage;state.dispatch=path=>path.includes('/messages?')?new Promise(r=>latePage=r):dispatch(path);const obsolete=view.store.readLatest();await tick();const priorSub=state.subscriptions.at(-1);view.user.accessToken=null;assert.equal(view.store.messages.length,0);assert.equal(priorSub.closed,true);latePage(env(page([msg('40','OLD_OWNER')])));await obsolete;assert.equal(view.store.messages.length,0);view.store.$dispose();state.dispatch=dispatch
console.log('PASS timeline 11 logout clears messages/cursors/topic and old HTTP or subscription cannot restore them')
view=setup();await view.store.connect();const prior=state.subscriptions.at(-1);view.user.accessToken='normally-rotated';await tick();assert.equal(prior.closed,true);assert.equal(view.store.messages.length,2);assert.equal(state.subscriptions.at(-1).closed,false);view.store.disconnect();assert.equal(view.store.messages.length,2);view.store.$dispose()
console.log('PASS timeline 12 normal token rotation rebinds current state and disconnect retains same-account memory history')
view=setup();view.user.accessToken=null;count=state.calls.length;await view.store.connect();assert.equal(state.calls.length,count);assert.match(view.store.error,/登录/);view.store.$dispose();const chat=await fs.readFile('src/stores/chat.ts','utf8'),home=await fs.readFile('src/views/HomeView.vue','utf8'),ssr=await fs.readFile('src/entry-server.ts','utf8');assert.ok(!chat.includes('chat-room-channel')&&!chat.includes('fetchChatNodeBundle')&&!chat.includes('fetchChatHistory'));assert.ok(!home.includes('fetchChatHistory')&&!ssr.includes('fetchChatHistory'));assert.ok(home.includes('ChatPublicationRecovery'))
console.log('PASS timeline 13 guest makes no authenticated chat request; facade/Home/SSR remove legacy message/node streams')
view=setup();await view.store.connect();const clearSub=state.subscriptions.at(-1);view.store.clearVisible();assert.equal(view.store.messages.length,0);assert.equal(clearSub.closed,false);clearSub.event({type:'message',id:'13',message:msg('13')});await tick();assert.deepEqual(view.store.messages.map(m=>m.id),['13']);await view.store.readLatest();assert.deepEqual(view.store.messages.map(m=>m.id),['11','12']);view.store.$dispose()
console.log('PASS timeline 14 clear screen stays empty without disconnecting; new events appear and explicit latest refresh restores the window')
view=setup();await view.store.connect();const deniedSubscription=state.subscriptions.at(-1);state.dispatch=async()=>{throw new ApiError('forbidden',403)};await view.store.readLatest();state.dispatch=dispatch;assert.equal(view.store.messages.length,0);assert.equal(deniedSubscription.closed,true);deniedSubscription.event({type:'message',id:'12',message:msg('12')});view.store.upsertConfirmed(msg('50','LATE_PRE_DENIAL'));assert.equal(view.store.messages.length,0);assert.match(view.store.error,/授权不可用/);view.user.accessToken='reauthorized';await tick();assert.equal(view.store.messages.length,2);view.store.$dispose()
console.log('PASS timeline 15 authoritative 403 clears/cancels authorization state and blocks late publication projection until new credential binding')

view=setup();await view.store.connect();view.store.removeConfirmed('12');assert.deepEqual(view.store.messages.map(m=>m.id),['11']);view.store.upsertConfirmed(msg('12','stale publication'));await view.store.readLatest();assert.ok(!view.store.messages.some(m=>m.id==='12'));assert.ok(state.reactions.some(r=>r[1]==='12'));view.store.clearVisible();view.store.upsertConfirmed(msg('12','late after clear'));assert.equal(view.store.messages.length,0);view.store.$dispose()
console.log('PASS timeline 16 confirmed deletion tombstone survives stale history/publication and clear-screen without resurrecting removed content')

view=setup();await view.store.connect();const barrageCalls=state.calls.length,history=view.store.messages.map(m=>m.id),hint=view.store.changeHint,barrage={id:'12345678-1234-1234-1234-123456789abc',content:'hello',color:'#FFFFFF',createdAt:1,author:{id:'1',userName:'name',userNickname:'',userAvatarURL:''}};state.subscriptions.at(-1).event({type:'barrage',barrage});await tick();assert.deepEqual(view.store.barrage,barrage);assert.equal(state.calls.length,barrageCalls);assert.deepEqual(view.store.messages.map(m=>m.id),history);assert.equal(view.store.changeHint,hint);const barrageSub=state.subscriptions.at(-1);view.user.accessToken=null;assert.equal(view.store.barrage,null);barrageSub.event({type:'barrage',barrage});assert.equal(view.store.barrage,null);view.store.$dispose()
console.log('PASS timeline 17 barrage remains ephemeral without detail/history/context invalidation; logout clears and rejects old subscription')

state.autoReady=false
view=setup()
count=state.calls.length
await view.store.connect()
assert.equal(view.store.connected,false)
assert.equal(state.calls.length-count,2)
const recovering=state.subscriptions.at(-1)
recovering.state('ready', '溪岸节点')
assert.equal(view.store.nodeName, '溪岸节点')
assert.deepEqual(view.store.messages.map(m=>m.id),['11','12'])
await tick()
assert.equal(state.calls.length-count,4)
recovering.state('closed')
assert.equal(view.store.nodeName, '')
recovering.state('ready', '竹海节点')
assert.equal(view.store.nodeName, '竹海节点')
view.user.accessToken = null
recovering.state('ready', '旧会话节点')
assert.equal(view.store.nodeName, '')
view.store.$dispose()
console.log('PASS timeline 18 slow socket falls back to HTTP once, then reconciles once without clearing visible messages')

const realtimeSource=compile((await fs.readFile('src/api/v3-realtime.ts','utf8'))
  .replace('import.meta.env.SSR','false').replace('import.meta.env?.VITE_BROWSER_API_ORIGIN',"''"))
const realtime=await import(url(replace(realtimeSource,[['./http',http],['./v3-chat-messages',apiURL]])))
let socket
globalThis.window={location:{protocol:'http:',host:'127.0.0.1:5173'}}
globalThis.WebSocket=class {
  constructor(){socket=this}
  send(){}
  close(){}
}
state.dispatch=async()=>env({ticket:'fixture-ticket',path:'/api/v3/realtime',channel:'chat'})
const delivered=[]
const states = []
const unsubscribe=realtime.subscribeChatChanges(value=>delivered.push(value),(state, name)=>states.push([state, name]))
await tick()
const frame=(type,data)=>socket.onmessage({data:JSON.stringify({type,data})})
const petStatus={name:'荷小豚',state:'idle',speciesId:'hexiaotun',level:15}
const payload={messageId:'12',revision:'1',message:{...msg('12'),petStatus,tail:{text:'今天也要开心🐟'},appearance:{bubbleId:'candy',frameId:'gold',version:1}}}
frame('chat.message.created',payload)
assert.equal(delivered.length,0)
assert.deepEqual(states, [['connecting', undefined]])
socket.onopen()
frame('ready',{channel:'chat',nodeName:' 溪岸节点 '})
assert.deepEqual(states.at(-1), ['ready', '溪岸节点'])
frame('chat.message.created',payload)
frame('chat.message.updated',{...payload,revision:'2',message:msg('99')})
frame('chat.message.deleted',{...payload,revision:'3'})
assert.deepEqual(delivered,[
  {type:'message',id:'12',revision:'1',created:true,message:api.decodeChatMessage(payload.message)},
  {type:'message',id:'12',revision:'2'},
  {type:'deleted',id:'12',revision:'3'},
])
assert.deepEqual(delivered[0].message.appearance,payload.message.appearance)
assert.deepEqual(delivered[0].message.tail,payload.message.tail)
assert.deepEqual(delivered[0].message.petStatus,petStatus)
assert.deepEqual(api.decodeChatMessage({...msg('12'),petStatus:{...petStatus,speciesId:'unknown'}}).petStatus,
  {name:'荷小豚',state:'idle',level:15})
assert.equal(api.decodeChatMessage({...msg('12'),type:'unavailable',petStatus}).petStatus,undefined)
console.log('PASS timeline 19 authenticated transport decodes HTTP-equivalent snapshot, rejects mismatched IDs, ignores deletion bodies')

const summary = {targetId:'12',targetType:'chat',groupType:'emoji',currentUserReaction:'heart',
  summary:[{value:'heart',emoji:'❤️',count:2,selected:true,users:[]}]}
assert.equal(api.decodeChatMessage({...msg('12'),reactions:summary}).reactions.currentUserReaction,'heart')
assert.throws(()=>api.decodeChatMessage({...msg('12'),reactions:{...summary,targetId:'99'}}))
assert.equal(api.decodeChatMessage({...msg('12'),type:'unavailable',reactions:summary}).reactions,null)
console.log('PASS 聊天表态快照绑定消息 ID，过滤不可读消息')

frame('chat.message.reactions',{messageId:'12',revision:'4',reactions:summary})
assert.equal(delivered.at(-1).snapshot.currentUserReaction,'heart')
frame('chat.message.reactions',{messageId:'12',revision:'5'})
assert.equal(delivered.at(-1).snapshot,undefined)
frame('chat.message.created',{messageId:'12',revision:'6',message:{...msg('12'),reactionsUnavailable:true}})
assert.equal(delivered.at(-1).message.content,'body 12')
assert.equal(delivered.at(-1).message.reactionsUnavailable,true)
frame('chat.message.reactions',{messageId:'12',revision:'7',reactionsUnavailable:true})
assert.equal(delivered.at(-1).reactionsUnavailable,true)
unsubscribe()

const faultMessage={...msg('12'),reactionsUnavailable:true}
state.dispatch=async path=>env(path.includes('?')?page([faultMessage],false):faultMessage)
assert.equal((await api.chatMessagePage()).list[0].reactionsUnavailable,true)
assert.equal((await api.chatMessageDetail('12')).content,'body 12')
assert.equal((await api.chatMessageDetail('12')).reactionsUnavailable,true)

state.dispatch=dispatch
view=setup()
await view.store.connect()
const readsBeforeFault=state.calls.length
const invalidationsBeforeFault=state.reactions.length
state.subscriptions.at(-1).event(delivered.at(-1))
await tick()
assert.equal(view.store.messages.at(-1).content,'body 12')
assert.equal(view.store.messages.at(-1).reactionsUnavailable,true)
assert.equal(state.calls.length,readsBeforeFault)
assert.equal(state.reactions.length,invalidationsBeforeFault)
view.store.$dispose()
console.log('PASS 表态故障推送保留正文并跳过逐条补查')

state.dispatch=async()=>env({ticket:'fixture-ticket',path:'/api/v3/realtime',channel:'chat'})
const notices=[]
const stopNotices=realtime.subscribeChatChanges(event=>notices.push(event),()=>{})
await tick()
const actor={id:'8',userName:'fish',userNickname:'鱼'}
const sender={id:'9',userName:'sender',userNickname:'发包人'}
const claim={id:'claim-12-1',createdAt:100,actor,sender,packetId:'12',got:1,count:2}
frame('chat.red_packet.claimed',claim)
assert.equal(notices.length,0)
socket.onopen()
frame('ready',{channel:'chat'})
frame('chat.red_packet.claimed',{...claim,got:3})
frame('chat.presence.changed',{...claim,kind:'unknown',text:'错误方向'})
frame('chat.presence.changed',{...claim,kind:'join'})
frame('chat.presence.changed',{...claim,kind:'leave',text:'  '})
assert.equal(notices.length,0)
frame('chat.red_packet.claimed',claim)
frame('chat.presence.changed',{id:'join-8',createdAt:101,actor,kind:'join',text:'小鱼来啦'})
frame('chat.presence.changed',{id:'leave-8',createdAt:102,actor,kind:'leave',text:'小鱼先下线啦'})
assert.deepEqual(notices.map(event=>event.notice.kind),['claim','join','leave'])
assert.deepEqual(notices.slice(1).map(event=>event.notice.text),['小鱼来啦','小鱼先下线啦'])
stopNotices()

state.dispatch=dispatch
view=setup()
await view.store.connect()
const readsBeforeNotices=state.calls.length
const subscription=state.subscriptions.at(-1)
for(const event of [...notices,notices[0]])subscription.event(event)
assert.deepEqual(view.store.notices.map(notice=>notice.id),['claim-12-1','join-8','leave-8'])
assert.equal(state.calls.length,readsBeforeNotices)
view.store.clearVisible()
assert.deepEqual(view.store.notices,[])
view.store.$dispose()
console.log('PASS 红包和进出场事件仅在实时授权后接收，重复事件去重且无额外读取')

// 离页断开保留历史，旧连接与在途响应不能回写；重进后台读取成功才替换。
state.autoReady=true
view=setup();await view.store.connect();const cachedSub=state.subscriptions.at(-1)
view.store.disconnect();assert.equal(cachedSub.closed,true);assert.deepEqual(view.store.messages.map(m=>m.id),['11','12'])
cachedSub.event({type:'message',id:'99',message:msg('99')});assert.equal(view.store.messages.length,2)
let resumeResolve;state.dispatch=path=>path.includes('/messages?')?new Promise(resolve=>resumeResolve=resolve):dispatch(path)
const reconnect=view.store.connect();await tick();assert.equal(view.store.messages.length,2)
resumeResolve(env(page([msg('12'),msg('13')])));await reconnect
assert.deepEqual(view.store.messages.map(m=>m.id),['12','13'])
state.dispatch=dispatch;view.store.disconnect();view.user.accessToken=null;assert.equal(view.store.messages.length,0);view.store.$dispose()
console.log('PASS 内存历史离页保留、旧订阅拒回写、重连后台覆盖、离页后退出清空')

view=setup();await view.store.connect();let syncResolve
state.dispatch=path=>path.includes('/messages?')?new Promise(resolve=>syncResolve=resolve):dispatch(path)
state.subscriptions.at(-1).event({type:'sync'});await tick();assert.equal(view.store.messages.length,2)
const staleSyncResolve=syncResolve
view.user.account={oId:'other-account'};assert.equal(view.store.messages.length,0)
await tick();staleSyncResolve(env(page([msg('80')])));await tick();assert.equal(view.store.messages.length,0)
syncResolve(env(page([msg('90')])));await tick();assert.deepEqual(view.store.messages.map(m=>m.id),['90']);view.store.$dispose();state.dispatch=dispatch
console.log('PASS 同步事件不闪空，切换账号立即清空')

state.dispatch=dispatch;latest=[msg('11'),msg('12')];view=setup();await view.store.connect();view.store.disconnect();historyFail=true;await view.store.connect();assert.deepEqual(view.store.messages.map(m=>m.id),['11','12']);assert.match(view.store.error,/503/);historyFail=false;latest=[msg('12'),msg('13')];await view.store.readLatest();assert.deepEqual(view.store.messages.map(m=>m.id),['12','13']);view.store.$dispose();latest=[msg('11'),msg('12')]
console.log('PASS 重连补读失败保留内存消息，恢复后更新最新窗口')

latest=Array.from({length:20},(_,i)=>msg(String(100+i)));view=setup();await view.store.connect();const retainedSub=state.subscriptions.at(-1),retainedCalls=state.calls.length;view.store.clearVisible(10);assert.deepEqual(view.store.messages.map(m=>m.id),latest.slice(-10).map(m=>m.id));assert.equal(retainedSub.closed,false);assert.equal(state.calls.length,retainedCalls);assert.equal(view.store.hasMore,false);retainedSub.event({type:'message',id:'120',message:msg('120')});assert.equal(view.store.messages.length,11);view.store.clearVisible(10);assert.equal(view.store.messages.length,10);view.store.$dispose();latest=[msg('11'),msg('12')];view=setup();await view.store.connect();view.store.clearVisible(10);assert.equal(view.store.messages.length,2);view.store.$dispose()
console.log('PASS 清屏保留最近十条，不足十条保留全部，不断连接不补读，后续新消息正常追加')

const sakuraMessage = id => ({ ...msg(id), appearance: { version: 1, bubbleId: 'night-sakura', frameId: 'night-sakura' } })
latest = [sakuraMessage('11'), sakuraMessage('12')]
view = setup()
await view.store.connect()
assert.equal(view.store.sakuraArrival, null)
const sakuraSubscription = state.subscriptions.at(-1)
sakuraSubscription.event({ type: 'message', id: '14', message: sakuraMessage('14') })
assert.equal(view.store.sakuraArrival, null)
sakuraSubscription.event({ type: 'message', id: '15', message: sakuraMessage('15'), created: true })
assert.equal(view.store.sakuraArrival, '15')
sakuraSubscription.event({ type: 'message', id: '13', message: sakuraMessage('13'), created: true })
assert.equal(view.store.sakuraArrival, '15')
view.user.accessToken = null
assert.equal(view.store.sakuraArrival, null)
view.store.$dispose()
console.log('PASS 夜樱雨入场仅标记最新新消息，不标记历史、更新和迟到的旧消息')

// Real facade, connection owners, online store and timeline, without a live socket.
globalThis.window = new EventTarget()
state.onlineReads = 0
const onlineAPI = url(`export async function chatOnlinePage(page) {
  globalThis.__timeline.onlineReads++
  return { list: [], total: 42, page, pageCount: 1, hasMore: false }
}`)
const onlineStore = url(replace(compile((await fs.readFile('src/stores/v3ChatOnline.ts', 'utf8'))
  .replaceAll('import.meta.env.SSR', 'false')), [
  ['vue', import.meta.resolve('vue')], ['pinia', import.meta.resolve('pinia')],
  ['@/api/http', http], ['@/api/v3-chat-online', onlineAPI], ['@/stores/auth', authURL],
]))
const chatFacade = url(replace(compile((await fs.readFile('src/stores/chat.ts', 'utf8'))
  .replaceAll('import.meta.env.SSR', 'false')), [
  ['vue', import.meta.resolve('vue')], ['pinia', import.meta.resolve('pinia')],
  ['./v3ChatTimeline', storeURL], ['./v3ChatOnline', onlineStore],
  ['./v3ChatPublication', url('export const useV3ChatPublicationStore=()=>({busy:false,currentMessage:null})')],
  ['@/utils/chatConnectionOwners', url(compile(await fs.readFile('src/utils/chatConnectionOwners.ts', 'utf8')))],
  ['@/utils/chatShare', url(compile(await fs.readFile('src/utils/chatShare.ts', 'utf8')))],
]))
const { useChatStore } = await import(chatFacade)
view = setup()
const homeChat = useChatStore(view.pinia)
latest = Array.from({ length: 20 }, (_, i) => msg(String(100 + i)))
count = state.calls.length
homeChat.acquire('home', true)
await tick()
const homeSocket = state.subscriptions.at(-1)
homeSocket.event({ type: 'barrage', barrage })
homeSocket.event({ type: 'sync' })
homeSocket.event({ type: 'message', id: '120', message: msg('120') })
homeSocket.event({ type: 'message', id: '121' })
homeSocket.event({ type: 'deleted', id: '101' })
homeSocket.event({ type: 'topic' })
window.dispatchEvent(new Event('focus'))
await tick()
assert.equal(homeChat.connected, true)
assert.equal(view.store.barrage.id, barrage.id)
assert.equal(state.calls.length, count)
assert.equal(state.onlineReads, 0)
assert.deepEqual(homeChat.previewMessages, [])
homeChat.acquire('home-preview')
await tick()
assert.equal(state.subscriptions.at(-1), homeSocket)
assert.equal(state.onlineReads, 1)
assert.equal(homeChat.onlineTotal, 42)
assert.equal(state.calls.length, count + 2)
assert.equal(homeChat.messages.length, 19)
assert.equal(homeChat.messages.some(row => row.oId === '101'), false)
assert.deepEqual(homeChat.previewMessages.map(m => m.oId), latest.slice(-10).reverse().map(m => m.id))
const firstLine = homeChat.previewMessages[0]
homeSocket.event({ type: 'message', id: '122', message: msg('122') })
assert.equal(homeChat.previewMessages[1], firstLine)
homeSocket.event({ type: 'message', id: '120', message: msg('120') })
homeSocket.event({ type: 'message', id: '120', message: msg('120', 'changed') })
assert.deepEqual(homeChat.previewMessages.slice(0, 3).map(m => m.oId), ['122', '120', '119'])
assert.equal(homeChat.previewMessages[1].content, 'changed')
assert.equal(homeChat.previewMessages[2], firstLine)
homeChat.acquire('floating')
homeChat.release('home-preview')
homeChat.acquire('room')
homeChat.release('floating')
await tick()
assert.equal(state.subscriptions.at(-1), homeSocket)
assert.equal(state.calls.length, count + 2)
assert.equal(state.onlineReads, 1)
homeChat.release('room')
await new Promise(resolve => setTimeout(resolve, 550))
assert.equal(homeSocket.closed, false)
assert.equal(homeChat.onlineTotal, null)
homeSocket.event({ type: 'sync' })
window.dispatchEvent(new Event('focus'))
await tick()
assert.equal(state.calls.length, count + 2)
assert.equal(state.onlineReads, 1)
view.user.accessToken = 'renewed'
await tick()
assert.equal(homeSocket.closed, true)
assert.equal(state.calls.length, count + 2)
const renewedSocket = state.subscriptions.at(-1)
assert.equal(renewedSocket.closed, false)
homeChat.acquire('floating')
await tick()
assert.equal(state.calls.length, count + 4)
assert.equal(state.onlineReads, 2)
assert.equal(state.subscriptions.at(-1), renewedSocket)
view.user.accessToken = null
assert.equal(homeChat.previewMessages.length, 0)
assert.equal(renewedSocket.closed, true)
homeChat.$dispose()
view.store.$dispose()
console.log('PASS 首页只收弹幕时零历史、话题和在线读取，按需补读，消息增量更新，浮窗/聊天室沿用连接，换号清空')

state.autoReady = false
view = setup()
count = state.calls.length
const deferredSocket = view.store.connect(false)
const delayed = state.subscriptions.at(-1)
await view.store.connect()
delayed.state('ready')
await deferredSocket
assert.equal(state.calls.length, count + 2)
view.store.pauseReads()
const lateRead = Promise.withResolvers()
state.dispatch = path => path.includes('/messages?') ? lateRead.promise : dispatch(path)
const reactivated = view.store.connect()
view.store.pauseReads()
lateRead.resolve(env(page([msg('777')])))
await reactivated
assert.equal(view.store.messages.some(m => m.id === '777'), false)
assert.equal(view.store.loading, false)
assert.equal(delayed.closed, false)
view.store.$dispose()
console.log('PASS 订阅就绪前展示预览只读一次，隐藏后忽略仍在途中的旧历史')

state.dispatch = dispatch
latest = [msg('11'), msg('12')]
view = setup()
count = state.calls.length
const cold = view.store.connect()
const roomSocket = state.subscriptions.at(-1)
view.store.primeRoom()
view.store.primeRoom()
await tick()
assert.deepEqual(state.calls.slice(count).map(c => c.path), ['/api/v3/chat/messages?size=20'])
assert.equal(view.store.connected, false)
assert.deepEqual(view.store.messages.map(m => m.id), ['11', '12'])
// 建连间隙 11 被撤回，12 被编辑，13 新增。ready 后须核对整窗，不能只读 after=12。
latest = [msg('12', 'edited'), msg('13')]
roomSocket.state('ready')
roomSocket.event({ type: 'deleted', id: '13' })
roomSocket.event({ type: 'message', id: '14', message: msg('14') })
await cold
assert.deepEqual(view.store.messages.map(m => m.id), ['12', '14'])
assert.equal(view.store.messages[0].content, 'edited')
assert.deepEqual(state.calls.slice(count).map(c => c.path), ['/api/v3/chat/messages?size=20','/api/v3/chat/messages?size=20','/api/v3/chat/topic'])
view.store.readingAnchor = '12'
view.store.disconnect()
count = state.calls.length
const returning = view.store.connect()
view.store.primeRoom()
assert.equal(state.calls.length, count, '同账号已有内存窗口，不增加首屏读')
state.subscriptions.at(-1).state('ready')
await returning
assert.equal(view.store.readingAnchor, '12')
view.user.accessToken = null
assert.equal(view.store.readingAnchor, '')
view.store.$dispose()
console.log('PASS 冷进房与建连并行，就绪后补齐间隙撤回/编辑/新增，更新期间事件不丢，热返回不重复预读，退出清锚点')

for (const action of ['ready', 'clear', 'logout']) {
  const early = Promise.withResolvers()
  view = setup()
  count = state.calls.length
  let first = true
  state.dispatch = path => {
    if (first && path.includes('/messages?')) { first = false; return early.promise }
    return dispatch(path)
  }
  const pending = view.store.connect()
  const socket = state.subscriptions.at(-1)
  view.store.primeRoom()
  if (action === 'clear') view.store.clearVisible()
  if (action === 'logout') view.user.accessToken = null
  socket.state('ready')
  await pending
  assert.ok(state.calls[count].init.signal.aborted)
  early.resolve(env(page([msg('70', 'stale')])))
  await tick()
  assert.deepEqual(view.store.messages.map(m => m.id), action === 'ready' ? ['12', '13'] : [])
  view.store.$dispose()
}
console.log('PASS 首屏迟到不能覆盖就绪后读取、清屏或退出状态')

state.autoReady = true
state.dispatch = dispatch
latest = ['10','11','12','13'].map(id => msg(id))
view = setup()
await view.store.connect()
view.store.clearVisible(2)
latest = ['10','11','13','14'].map(id => msg(id))
state.subscriptions.at(-1).event({ type: 'sync' })
await tick()
assert.deepEqual(view.store.messages.map(m => m.id), ['13', '14'])
assert.equal(view.store.hasMore, false)
await view.store.readLatest()
assert.deepEqual(view.store.messages.map(m => m.id), ['10','11','13','14'])
view.store.$dispose()
console.log('PASS 清屏后重连核对保留区间，移除漏掉的撤回、接收新消息，不自动补回已清屏历史')
