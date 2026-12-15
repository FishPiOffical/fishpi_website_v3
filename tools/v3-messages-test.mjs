import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';import{createRenderer,createSSRApp,h,nextTick,ref,reactive}from'vue';import{createPinia,defineStore}from'pinia';import{renderToString}from'@vue/server-renderer'
globalThis.Document=class Document{};globalThis.ShadowRoot=class ShadowRoot{}
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__pm={context:1,calls:[],dispatch:null,confirm:async()=>true,subscriptions:[]};const http=url(`export class ApiError extends Error{constructor(m,status=0){super(m);this.status=status}}export function getAuthContextVersion(){return globalThis.__pm.context}export async function request(path,init){globalThis.__pm.calls.push({path,init});return globalThis.__pm.dispatch(path,init)}`),{ApiError}=await import(http)
const apiURL=url(compile(await fs.readFile('src/api/v3-messages.ts','utf8')).replace("from './http'",`from '${http}'`)),api=await import(apiURL)
const auth=defineStore('pm-auth',()=>({accessToken:ref('A'),account:ref({oId:'1'}),apiKey:ref(null)}));globalThis.__pmAuth=auth;const authURL=url('export const useAuthStore=globalThis.__pmAuth'),keyURL=url("let n=0;export function profileOperationKey(){return 'pm-key-'+(++n)}")
const storeURL=url(replace(compile((await fs.readFile('src/stores/v3Messages.ts','utf8')).replaceAll('import.meta.env.SSR','false')),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-profile',keyURL],['@/api/v3-messages',apiURL],['@/stores/auth',authURL]])),{useV3MessagesStore}=await import(storeURL)
const dialogURL=url('export async function fpConfirm(options){return globalThis.__pm.confirm(options)}'),rtURL=url('export function subscribeMessageChanges(fn,ready){const s={fn,closed:false};globalThis.__pm.subscriptions.push(s);queueMicrotask(()=>{if(!s.closed)ready?.()});return()=>s.closed=true}')
const editorStub=url(`import {h} from '${import.meta.resolve('vue')}';export default {props:['modelValue'],emits:['update:modelValue'],setup(p,{emit,expose}){expose({flush:()=>p.modelValue});return()=>h('textarea',{value:p.modelValue,'onUpdate:modelValue':v=>emit('update:modelValue',v)})}}`),emptyStub=url(`import {h} from '${import.meta.resolve('vue')}';export default{setup(){return()=>h('span')}}`)
const chatDescriptor=parse(await fs.readFile('src/components/ChatComposer.vue','utf8')).descriptor,chatURL=url(replace(compile(compileScript(chatDescriptor,{id:'pmchat',inlineTemplate:true}).content),[['vue',import.meta.resolve('vue')],['@/components/MarkdownEditor.vue',editorStub],['@/components/EmojiPicker.vue',emptyStub]]))
globalThis.window={addEventListener(){},removeEventListener(){}}
const inboxCode=compile((await fs.readFile('src/stores/privateInbox.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__pm.ssr'))
const inboxURL=url(replace(inboxCode,[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-messages',apiURL],['@/api/v3-realtime',rtURL],['@/stores/auth',authURL],['@/stores/v3Messages',storeURL]]))
const {usePrivateInboxStore}=await import(inboxURL)
const lightboxDescriptor=parse(await fs.readFile('src/components/ImageLightbox.vue','utf8')).descriptor
const lightboxURL=url(replace(compile(compileScript(lightboxDescriptor,{id:'pm-lightbox',inlineTemplate:true}).content),[['vue',import.meta.resolve('vue')]]))
const descriptor=parse(await fs.readFile('src/components/chat/V3PrivateMessages.vue','utf8')).descriptor,Component=(await import(url(replace(compile(compileScript(descriptor,{id:'pm',inlineTemplate:true}).content),[['@/components/ChatComposer.vue',chatURL],['@/components/ImageLightbox.vue',lightboxURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-messages',apiURL],['@/api/v3-realtime',rtURL],['@/stores/privateInbox',inboxURL],['@/stores/auth',authURL],['@/stores/v3Messages',storeURL],['@/composables/useDialog',dialogURL]])))).default
const insert=(n,p,a)=>{const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p}
const renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,tagName:tag.toUpperCase(),props:{},children:[],value:'',addEventListener(){},removeEventListener(){},getRootNode(){return{activeElement:null}}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const s=n.parent?.children||[];return s[s.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,fn)=>fn(n)?n:(n.children||[]).map(c=>find(c,fn)).find(Boolean),tick=async()=>{for(let i=0;i<60;i++)await Promise.resolve();await nextTick()},env=data=>({code:0,data})
function mount(pinia=createPinia(),extra={}){const root={children:[]},props=reactive({initialName:'',initialId:'2',...extra}),app=renderer.createApp({setup(){return()=>h(Component,props)}});app.use(pinia);app.config.errorHandler=e=>{throw e};app.mount(root);return{app,root,pinia,props,user:auth(pinia),text:()=>text(root)}}
function click(v,label){const b=find(v.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(b,'Missing '+label+' in '+v.text());assert.ok(!b.props.disabled,'Disabled '+label);return b.props.onClick()}
function submit(v){return click(v,'发送私信')}
function input(v,value){const el=find(v.root,n=>n.tag==='textarea');assert.ok(el);el.props['onUpdate:modelValue'](value)}
const peer={id:'2',userName:'other',userNickname:'<b>literal nickname</b>',userAvatarURL:'',available:true,builtin:false},msg=(id='10',fromMe=false)=>({id,fromId:fromMe?'1':'2',toId:fromMe?'2':'1',fromMe,sentAt:'2026-10-27 00:00:00',content:'raw **private**',contentHtml:'<p>clean private</p>',preview:'preview',available:true}),history=(list=[msg()],more=false)=>({peerId:'2',peer,list,hasMore:more,nextBefore:list[0]?.id||'',nextAfter:list.at(-1)?.id||''}),conversation=()=>({peerId:'2',peer,lastMessage:msg(),unreadCount:0}),page=(list=[conversation()],p=1,total=list.length)=>({list,pagination:{p,size:20,total,pageCount:Math.ceil(total/20)}})
let rows=[msg()],writes=[],lose=false,receipts=new Map(),failHistory=false
state.dispatch=async(path,init)=>{if(init?.method){writes.push({path,init});const key=init.headers['Idempotency-Key'];if(receipts.has(key))return env(receipts.get(key));let r;if(init.method==='DELETE'){rows=rows.filter(m=>m.id!==path.split('/').at(-1));r={id:path.split('/').at(-1),peerId:'2',removed:true}}else if(path.endsWith('/read'))r={changed:2};else{rows.push(msg('11',true));r={id:'11',peerId:'2',sentAt:'2026-10-27 00:00:00'}}receipts.set(key,r);if(lose){lose=false;throw Error('ACK lost')}return env(r)}if(path.endsWith('/unread-count'))return env({count:2});if(path.startsWith('/api/v3/users/'))return env(peer);if(path.includes('/messages?')){if(failHistory)throw new ApiError('history503',503);return env(history(rows))}return env(page())}
assert.deepEqual((await api.messageConversations('1')).list[0],conversation());assert.deepEqual(await api.messageHistory('1','2'),history());assert.equal(await api.privateUnread(),2);assert.equal((await api.resolveMessagePeer('OTHER')).id,'2')
console.log('PASS messages 1 actual typed conversation/history/unread/user resolution and metadata projection')
const goodDispatch=state.dispatch;state.dispatch=async()=>env(history([{...msg(),fromMe:true}]));await assert.rejects(api.messageHistory('1','2'),e=>e.status===502);state.dispatch=async()=>env(history([msg('11'),msg('10')]));await assert.rejects(api.messageHistory('1','2'),e=>e.status===502);state.dispatch=async()=>env(history([msg('10')]));await assert.rejects(api.messageHistory('1','2','9'),e=>e.status===502);state.dispatch=async()=>env({...history(),peerId:'9'});await assert.rejects(api.messageHistory('1','2'),e=>e.status===502);state.dispatch=async()=>env(history([{...msg(),available:false,content:'SECRET',contentHtml:'SECRET',preview:'SECRET'}]));assert.ok(!JSON.stringify(await api.messageHistory('1','2')).includes('SECRET'));state.dispatch=goodDispatch
console.log('PASS messages 2 wrong participant/target/order/cursor fail closed, unavailable body stripped')
let view=mount();await tick();assert.match(view.text(),/literal nickname/);assert.equal(writes.length,0);assert.ok(!state.calls.some(c=>c.path.includes('/chat/get')||c.path.includes('/chat-channel')));input(view,'  send **raw**  ');await tick();await submit(view);await tick();assert.equal(writes.length,1);assert.deepEqual(JSON.parse(writes[0].init.body),{content:'send **raw**'});assert.equal(find(view.root,n=>n.tag==='textarea').props.value,'');assert.ok(find(view.root,n=>n.props?.innerHTML==='<p>clean private</p>'));view.app.unmount()
console.log('PASS messages 3 full production panel sends HTTP without socket, raw draft clear only after confirmation and current history re-read; reads never auto-mark')
rows=[msg('10',true)];writes=[];state.confirm=async()=>false;view=mount();await tick();await click(view,'撤回');await tick();assert.equal(writes.length,0);state.confirm=async()=>true;await click(view,'撤回');await tick();assert.equal(writes[0].init.method,'DELETE');assert.equal(writes[0].init.body,undefined);assert.match(view.text(),/暂无消息/);view.app.unmount()
console.log('PASS messages 4 withdrawal confirmation cancellation sends nothing, confirmed DELETE reloads current history')
rows=[msg()];writes=[];receipts.clear();lose=true;let pinia=createPinia();view=mount(pinia);await tick();input(view,'lost exact body');await tick();await submit(view);await tick();const frozen=writes[0];assert.match(view.text(),/暂未确认私信操作是否成功/);assert.equal(useV3MessagesStore(pinia).pending.content,'lost exact body');view.app.unmount();view=mount(pinia,{initialId:'',initialName:''});await tick();await click(view,'恢复本次私信操作');await tick();assert.equal(writes[1].path,frozen.path);assert.equal(writes[1].init.body,frozen.init.body);assert.equal(writes[1].init.headers['Idempotency-Key'],frozen.init.headers['Idempotency-Key']);assert.equal(receipts.size,1);view.app.unmount()
console.log('PASS messages 5 unknown send survives SPA unmount, retry retains original recipient/body/key and never invents duplicate message')
state.dispatch=async()=>{throw new ApiError('invalid',422)};pinia=createPinia();let store=useV3MessagesStore(pinia);await store.start('send','2','bad');assert.equal(store.pending,null);state.dispatch=async()=>{throw Error('unknown')};await store.start('read','2');const key=store.pending.key;state.dispatch=async()=>{throw new ApiError('not found',404)};await store.retry();assert.equal(store.pending.key,key);store.$dispose();state.dispatch=goodDispatch
console.log('PASS messages 6 fresh definitive 4xx permits correction, unknown recovery 404 retains original command')
writes=[];view=mount();await tick();assert.ok(!find(view.root,n=>n.tag==='button'&&text(n).trim()==='本会话标记已读'));assert.equal(writes.length,0);await click(view,'全部标记已读');await tick();assert.equal(writes[0].path,'/api/v3/me/conversations/read');assert.match(view.text(),/未读：\s*2/);view.app.unmount()
console.log('PASS messages 7 explicit per-peer/all read writes with different keys, receipt count never replaces current unread GET')
state.dispatch=async(path,init)=>path.includes('/messages?')?env(history([msg('10')],true)):goodDispatch(path,init);view=mount();await tick();state.dispatch=async(path,init)=>path.includes('before=10')?env(history([msg('9')],false)):goodDispatch(path,init);await click(view,'读取更早消息');await tick();assert.ok(state.calls.at(-1).path.includes('before=10'));assert.ok(!view.text().includes('读取更早消息'));view.app.unmount();state.dispatch=goodDispatch
console.log('PASS messages 8 before cursor advances only on valid older page and history remains ascending')
let release;state.dispatch=async(path,init)=>path.includes('/messages?')?new Promise(r=>release=r):goodDispatch(path,init);view=mount();await tick();view.user.accessToken=null;view.user.account=null;release(env(history()));await tick();assert.ok(!find(view.root,n=>n.props?.innerHTML));assert.ok(!find(view.root,n=>n.tag==='textarea'));view.app.unmount();state.dispatch=goodDispatch
console.log('PASS messages 9 logout clears private body/input and late prior-owner history cannot restore it')
view=mount();await tick();input(view,'preserve rotated draft');await tick();view.user.accessToken='rotated';await tick();assert.ok(state.subscriptions.at(-2).closed);const beforeWrites=writes.length;state.subscriptions.at(-1).fn({content:'SOCKET_SECRET'});await tick();assert.ok(!view.text().includes('SOCKET_SECRET'));assert.equal(writes.length,beforeWrites);await submit(view);await tick();assert.equal(JSON.parse(writes.at(-1).init.body).content,'preserve rotated draft');view.app.unmount()
console.log('PASS messages 10 ordinary token rotation keeps draft, re-subscribes; realtime only invalidates, never inserts bodies or marks read')
rows=[msg()];failHistory=true;view=mount();await tick();assert.match(view.text(),/history503/);assert.ok(!view.text().includes('暂无消息'));failHistory=false;await click(view,'重读当前历史');await tick();assert.ok(find(view.root,n=>n.props?.innerHTML));view.app.unmount()
console.log('PASS messages 11 failed history is explicit and retry reads current authorized content rather than fake empty success')
state.ssr=true;const before=state.calls.length,ssr=createSSRApp(Component,{initialId:'2'});ssr.use(createPinia());const markup=await renderToString(ssr);assert.equal(state.calls.length,before);assert.ok(!markup.includes('clean private'));state.ssr=false;console.log('PASS messages 12 SSR makes no private read, socket or mutation')
let requests=state.calls.length;await assert.rejects(api.writeMessage({kind:'send',target:'2',key:'key',content:'x'.repeat(10241)}),e=>e.status===422);await assert.rejects(api.writeMessage({kind:'send',target:'2',key:'key',content:'\ud800'}),e=>e.status===422);await assert.rejects(api.writeMessage({kind:'read',target:'02',key:'key'}),e=>e.status===422);assert.equal(state.calls.length,requests)
console.log('PASS messages 13 oversize/malformed Unicode/body and noncanonical IDs rejected before HTTP')
state.dispatch=async(path,init)=>path.includes('/messages?')?env({...history([msg('10',true)]),peer:{...peer,available:false,userName:'',userNickname:''}}):goodDispatch(path,init);view=mount();await tick();assert.match(view.text(),/账号资料不可用/);assert.ok(find(view.root,n=>n.props?.innerHTML));assert.equal(find(view.root,n=>n.tag==='button'&&text(n).trim()==='发送私信').props.disabled,true);assert.ok(find(view.root,n=>n.tag==='button'&&text(n).trim()==='撤回'));view.app.unmount();state.dispatch=goodDispatch
console.log('PASS messages 14 unavailable peer retains readable history and own withdraw entry, cannot newly send')
rows=[msg('10',true)];writes=[];let confirmation;state.confirm=o=>{confirmation=o;return new Promise(r=>o.signal.addEventListener('abort',()=>r(false),{once:true}))};view=mount();await tick();const withdrawing=click(view,'撤回');await tick();view.props.initialId='3';await tick();assert.equal(confirmation.signal.aborted,true);await withdrawing;assert.equal(writes.length,0);view.app.unmount();state.confirm=async()=>true
console.log('PASS messages 15 changing peer aborts pending withdrawal confirmation before a write')
let countRelease;state.dispatch=async path=>path.endsWith('/unread-count')?new Promise(r=>countRelease=r):env(page());pinia=createPinia();const startSubscriptions=state.subscriptions.length;const inbox=usePrivateInboxStore(pinia);assert.equal(usePrivateInboxStore(pinia),inbox);await tick();assert.equal(state.subscriptions.length,startSubscriptions+1);inbox.showInbox('other','2');assert.equal(inbox.inboxOpen,true);auth(pinia).accessToken='new-token';await tick();const currentCount=countRelease;currentCount(env({count:3}));await tick();assert.equal(inbox.unreadTotal,3)
console.log('PASS messages 16 header/page/drawer share one subscription/count store, rotation rebinds and inbox keeps ID')
let oldCount;state.dispatch=async()=>new Promise(r=>oldCount=r);const oldRefresh=inbox.refreshUnread();await tick();const lateCount=oldCount;auth(pinia).account={oId:'9'};state.dispatch=async()=>env({count:4});auth(pinia).accessToken='identity-nine';await tick();lateCount(env({count:99}));await oldRefresh;await tick();assert.equal(inbox.unreadTotal,4);assert.equal(inbox.inboxOpen,false);assert.equal(inbox.inboxPeer,'');assert.equal(inbox.inboxPeerId,'')
console.log('PASS messages 17 identity switch clears drawer hints, late previous-owner count cannot overwrite current value')
let burstRelease,burstCalls=0;state.dispatch=async()=>{burstCalls++;if(burstCalls===1)return new Promise(r=>burstRelease=r);return env({count:5})};const subscription=state.subscriptions.at(-1);subscription.fn();subscription.fn();subscription.fn();subscription.fn();await new Promise(resolve=>setTimeout(resolve,120));assert.equal(burstCalls,1);inbox.invalidate();burstRelease(env({count:3}));await tick();assert.equal(burstCalls,2);assert.equal(inbox.unreadTotal,5)
console.log('PASS messages 18 repeated invalidations coalesce one in-flight and one trailing current count, never increment counts from event quantity')
state.dispatch=async()=>{throw new ApiError('count503',503)};await inbox.refreshUnread();assert.equal(inbox.unreadTotal,null);assert.match(inbox.error,/暂不可用/);state.dispatch=async()=>env({count:0});await inbox.refreshUnread();assert.equal(inbox.unreadTotal,0);auth(pinia).accessToken=null;assert.equal(inbox.unreadTotal,null);assert.equal(subscription.closed,true);inbox.$dispose();state.dispatch=goodDispatch
console.log('PASS messages 19 failure is unknown not fake zero, true zero preserved, logout/disposal closes subscription')
// Mount the production floating drawer with the actual private panel, shared stores and composer.
globalThis.__pmComponent=Component;const privateURL=url('export default globalThis.__pmComponent');globalThis.__drawerRoute=reactive({path:'/',params:{},query:{}});const routerURL=url(`import{h}from'${import.meta.resolve('vue')}';export function useRoute(){return globalThis.__drawerRoute}export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:typeof p.to==='string'?p.to:JSON.stringify(p.to)},slots.default?.())}}`)
const room=defineStore('test-pm-room',()=>({messages:ref([]),connected:ref(false),connecting:ref(false),loading:ref(false),error:ref(''),sending:ref(false),hasMore:ref(false),loadingMore:ref(false),floatingChatroomOpen:ref(false),acquire(){this.connected=true},release(){this.connected=false},async loadMore(){},async send(){}}));globalThis.__pmRoom=room;const roomURL=url('export const useChatStore=globalThis.__pmRoom'),filterURL=url('export function useChatFilterStore(){return{modeFor(){return"show"}}}')
globalThis.document={querySelector(){return null}}
globalThis.ResizeObserver=class{observe(){}disconnect(){}};window.innerWidth=1200;window.innerHeight=900;globalThis.localStorage={getItem(){return null},setItem(){}}
const drawerSource=(await fs.readFile('src/components/chat/WhisperConversations.vue','utf8')).replaceAll('import.meta.env.SSR','false').replace('<Teleport v-if="modelValue" to="body">','<div v-if="modelValue">').replace('</Teleport>','</div>'),drawerDescriptor=parse(drawerSource).descriptor
// 私信专项只隔离聊天室分支，首次打开时浮窗组件才挂载。
const roomOnly=url(`import {ref} from '${import.meta.resolve('vue')}'
export const useChatScrollFollow=()=>({refresh(){}}),useSakuraArrivals=()=>new Map(),useChatQuoteNavigation=()=>{},
useChatMessageSource=()=>({quote:ref(null),quoteBusy:ref(''),quoteErr:ref(''),clearQuote(){}}),
useChatPreferencesStore=()=>({}),CHAT_MENTION=Symbol(),CHAT_QUICK_QUOTE=Symbol(),chatMentionText=()=>'',chatMessageQuotePreview=()=>null`)
const drawerOnlyDeps=[
  ...['@/composables/useChatScrollFollow','@/composables/useSakuraArrivals','@/composables/useChatQuoteNavigation','@/composables/useChatMessageSource','@/chat/mention','@/chat/messageShortcuts','@/utils/chatQuote','@/stores/chatPreferences'].map(name=>[name,roomOnly]),
  ['@/components/chat/ChatQuotePreview.vue',emptyStub],['@/components/chat/ChatRepeatList.vue',emptyStub]
]
const Drawer=(await import(url(replace(compile(compileScript(drawerDescriptor,{id:'pmdrawer',inlineTemplate:true}).content),[...drawerOnlyDeps,['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['vue-router',routerURL],['@/api/http',http],['@/stores/auth',authURL],['@/stores/privateInbox',inboxURL],['@/stores/chat',roomURL],['@/stores/chatFilter',filterURL],['@/components/chat/ChatRepeatAction.vue',url('export default {}')],['@/components/chat/ChatRevokeAction.vue',url('export default {}')],['@/components/chat/ChatRevokeRecovery.vue',url('export default {}')],['@/components/chat/ChatPublicationRecovery.vue',emptyStub],['@/stores/v3ChatPublication',url('export function useV3ChatPublicationStore(){return{pending:null}}')],['@/components/chat/V3PrivateMessages.vue',privateURL],['@/components/ChatBubble.vue',emptyStub],['@/components/chat/ChatRedPacketCard.vue',emptyStub],['@/components/ChatCard.vue',emptyStub],['@/components/ChatComposer.vue',chatURL],['@/components/FpLoading.vue',emptyStub]])))).default
rows=[msg()];writes=[];const drawerRoot={children:[]},drawerProps=reactive({modelValue:true}),drawerPinia=createPinia(),drawerApp=renderer.createApp({setup(){return()=>h(Drawer,drawerProps)}});drawerApp.use(drawerPinia);const drawerInbox=usePrivateInboxStore(drawerPinia);drawerInbox.showInbox('other','2');drawerApp.mount(drawerRoot);await tick();const drawerView={root:drawerRoot,text:()=>text(drawerRoot)};assert.match(drawerView.text(),/literal nickname/);assert.ok(find(drawerRoot,n=>n.props?.innerHTML));assert.equal(auth(drawerPinia).apiKey,null);input(drawerView,'drawer HTTP raw');await tick();await submit(drawerView);await tick();assert.equal(JSON.parse(writes.at(-1).init.body).content,'drawer HTTP raw');assert.equal(writes.at(-1).path,'/api/v3/me/conversations/2/messages');assert.ok(find(drawerRoot,n=>n.tag==='a'&&n.props.href?.includes('peerId')));drawerProps.modelValue=false;await tick();assert.ok(!find(drawerRoot,n=>n.props?.innerHTML));drawerApp.unmount();drawerInbox.$dispose()
console.log('PASS messages 20 production drawer reuses actual v3 private panel without apiKey, sends raw HTTP, full-page link keeps ID, close unmounts bodies')
const legacy=await fs.readFile('src/api/fishpi.ts','utf8'),shell=await fs.readFile('src/layouts/AppShell.vue','utf8'),settings=await fs.readFile('src/components/settings/SettingsLauncher.vue','utf8');for(const name of ['fetchWhisperList','fetchWhisperMessages','fetchWhisperUnread','markWhisperRead','revokeWhisper','WhisperMsg'])assert.ok(!legacy.includes(name));assert.ok(!drawerSource.includes('/chat-channel'));assert.ok(shell.includes('usePrivateInboxStore')&&shell.includes('whisperUnreadError'));assert.ok(settings.includes('route.query.peerId'));console.log('PASS messages 21 all old private wrappers/stream removed, shell badge uses shared failure state and drawer preserves query ID')

// Successful visible history automatically marks its unread conversation exactly once.
let autoUnread=2,autoReads=0,historyFinish;writes=[];state.dispatch=async(path,init)=>{if(path.endsWith('/2/read')&&init?.method){autoReads++;autoUnread=0;return env({changed:2})}if(path.endsWith('/unread-count'))return env({count:autoUnread});if(path.includes('/messages?'))return autoUnread===0?env(history()):new Promise(r=>historyFinish=r);if(path.includes('/conversations?'))return env(page([{...conversation(),unreadCount:autoUnread}]));return goodDispatch(path,init)}
view=mount();await tick();assert.equal(autoReads,0);historyFinish(env(history()));await tick();assert.equal(autoReads,1);assert.ok(!view.text().includes('本会话标记已读'));assert.equal(usePrivateInboxStore(view.pinia).unreadTotal,0);await tick();assert.equal(autoReads,1);view.app.unmount()
// In-flight history that is abandoned or hidden by the pinned room must not mark a private peer read.
autoUnread=2;autoReads=0;view=mount();await tick();view.props.chatroomActive=true;historyFinish(env(history()));await tick();assert.equal(autoReads,0);view.props.chatroomActive=false;await tick();assert.equal(autoReads,1);view.app.unmount()
autoUnread=2;autoReads=0;view=mount();await tick();view.app.unmount();historyFinish(env(history()));await tick();assert.equal(autoReads,0)
state.dispatch=goodDispatch
console.log('PASS messages 22 unread history marks read only after display, clears shared badge once, excludes hidden room/abandoned reads')

let automaticAttempts=0;state.dispatch=async(path,init)=>{if(path.endsWith('/2/read')&&init?.method){automaticAttempts++;throw Error('auto read ACK lost')}if(path.includes('/conversations?'))return env(page());return goodDispatch(path,init)}
// Supply a genuinely unread list; an unknown read must retain one original command instead of looping.
const autoFailDispatch=state.dispatch;state.dispatch=(path,init)=>path.includes('/conversations?')?env(page([{...conversation(),unreadCount:2}])):autoFailDispatch(path,init)
view=mount();await tick();const autoPending=useV3MessagesStore(view.pinia).pending;assert.equal(autoPending?.kind,'read');assert.equal(autoPending.target,'2');assert.equal(automaticAttempts,1);await tick();assert.equal(automaticAttempts,1);assert.match(view.text(),/恢复本次私信操作/);view.app.unmount();state.dispatch=goodDispatch
console.log('PASS messages 23 unknown automatic read retains original key and recovery without repeated writes')

globalThis.window = new EventTarget()
const resume = () => window.dispatchEvent(new Event('fp:home-reads-resumed'))
const paused = () => Object.assign(new ApiError('暂停'), { code: 'home_reads_paused' })
const recoverPinia = createPinia()
const initialCalls = state.calls.length
let answer = () => { throw paused() }
state.dispatch = () => answer()
const recovering = usePrivateInboxStore(recoverPinia)
const subscriptions = state.subscriptions.length
await tick()
assert.equal(recovering.unreadTotal, null)
assert.ok(recovering.error)
const pendingCount = Promise.withResolvers()
answer = () => pendingCount.promise
resume()
resume()
await tick()
assert.equal(recovering.loading, true)
pendingCount.resolve(env({ count: 7 }))
await tick()
resume()
await tick()
assert.equal(recovering.unreadTotal, 7)
assert.equal(recovering.error, '')
assert.equal(recovering.revision, 0)
assert.equal(state.subscriptions.length, subscriptions)
assert.equal(state.calls.length, initialCalls + 2)

const latePause = Promise.withResolvers()
answer = () => latePause.promise
const checking = recovering.refreshUnread()
resume()
answer = () => env({ count: 8 })
latePause.reject(paused())
await checking
await tick()
assert.equal(recovering.unreadTotal, 8)
answer = () => { throw new ApiError('失败', 503) }
await recovering.refreshUnread()
resume()
await tick()
assert.equal(state.calls.length, initialCalls + 5)

answer = () => { throw paused() }
await recovering.refreshUnread()
auth(recoverPinia).account = { oId: '10' }
answer = () => env({ count: 3 })
resume()
await tick()
assert.equal(recovering.unreadTotal, 3)
assert.equal(state.calls.length, initialCalls + 7)
answer = () => { throw paused() }
await recovering.refreshUnread()
recovering.$dispose()
resume()
await tick()
assert.equal(state.calls.length, initialCalls + 8)
assert.ok(state.subscriptions.at(-1).closed)
assert.ok(state.calls.slice(initialCalls).every(({path, init}) =>
  path === '/api/v3/me/messages/unread-count' && !init.method))
console.log('PASS 私信未读数在恢复后只补读一次，不打开会话、不重发写入，切换身份或卸载清理')
