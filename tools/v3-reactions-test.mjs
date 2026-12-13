import { nicknameFixtureURL } from './helpers/v3-nickname-fixture.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, createSSRApp, h, nextTick, ref, reactive } from 'vue'
import { createPinia, defineStore } from 'pinia'
import { renderToString } from '@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const url=s=>`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`
const avatarStyleURL=url(compile(await fs.readFile('src/utils/avatar.ts','utf8')))
const timeURL=url(compile(await fs.readFile('src/utils/time.ts','utf8')))
globalThis.__reactions={context:1,requests:[],responses:[],dispatch:null,confirmations:[],confirmWork:async()=>true,balanceFails:false,balanceReads:0};const state=__reactions
const http=url(`export class ApiError extends Error{constructor(message,status=0,code){super(message);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__reactions.context}export async function request(path,init){const s=globalThis.__reactions;s.requests.push({path,init});if(s.dispatch)return s.dispatch(path,init);const value=s.responses.shift();if(value instanceof Error)throw value;return value}`)
const api=await import(url(compile(await fs.readFile('src/api/v3-reactions.ts','utf8')).replace("from './http'",`from '${http}'`))),{ApiError}=await import(http),env=data=>({code:0,data})
const auth=defineStore('reaction-auth',()=>({accessToken:ref('A'),account:ref({oId:'1',userName:'owner'}),apiKey:ref('legacy-fixture-key'),initialized:ref(true)}));globalThis.__reactionAuth=auth;globalThis.__reactionAPI=api
const authURL=url('export const useAuthStore=globalThis.__reactionAuth'),apiURL=url('export const reactionOptions=(...a)=>globalThis.__reactionAPI.reactionOptions(...a);export const readReactions=(...a)=>globalThis.__reactionAPI.readReactions(...a);export const writeReaction=(...a)=>globalThis.__reactionAPI.writeReaction(...a)'),keys=url("let n=0;export function profileOperationKey(){return 'reaction-key-'+(++n)}")
const replace=(source,pairs)=>{for(const [from,to]of pairs)source=source.replaceAll(`from '${from}'`,`from '${to}'`).replaceAll(`from "${from}"`,`from '${to}'`);return source}
const storeSource=compile((await fs.readFile('src/stores/v3Reactions.ts','utf8')).replaceAll('import.meta.env.SSR','false'))
const {useV3ReactionsStore}=await import(url(replace(storeSource,[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/stores/auth',authURL],['@/api/v3-profile',keys],['@/api/v3-reactions',apiURL]])))
globalThis.__reactionStore=useV3ReactionsStore
const storeURL=url('export const useV3ReactionsStore=globalThis.__reactionStore')
const descriptor=parse(await fs.readFile('src/components/V3ReactionBar.vue','utf8')).descriptor
const component=(await import(url(replace(compile(compileScript(descriptor,{id:'reactions-test',inlineTemplate:true}).content),[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-reactions',apiURL],['@/stores/auth',authURL],['@/stores/v3Reactions',storeURL]])))).default
const insert=(node,parent,anchor)=>{if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}const i=anchor?parent.children.indexOf(anchor):-1;parent.children.splice(i<0?parent.children.length:i,0,node);node.parent=parent}
const portalRoot={children:[]}
const renderer=createRenderer({querySelector:()=>portalRoot,patchProp(el,k,old,v){el.props[k]=v},insert,remove(node){if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}},createElement(tag){return{tag,children:[],props:{},style:{}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const s=n.parent?.children||[];return s[s.indexOf(n)+1]||null},insertStaticContent(text,parent,anchor){const n={text,children:[]};insert(n,parent,anchor);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' ')
const findTree=(n,fn)=>fn(n)?n:(n.children||[]).map(c=>findTree(c,fn)).find(Boolean)
const find=(n,fn)=>findTree(n,fn)||findTree(portalRoot,fn)
const tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();await nextTick()}

const click=(view,label)=>{const button=find(view.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(button,'Missing '+label+'; actual '+view.text());assert.ok(!button.props.disabled,'Disabled '+label);button.props.onClick()}
const vote=(choice=null)=>({id:'2',vote:choice,upCount:choice==='up'?1:0,downCount:choice==='down'?1:0}),thanks=(thanked=false)=>({id:'2',thanked,thankCount:thanked?1:0,thankPoint:20}),reward=(rewarded=false)=>({id:'2',rewarded,rewardPoint:50})
function mount(pinia=createPinia(),kind='article',targetId='2',readonly=false,initial={}){const props=reactive({kind,targetId,readonly,...initial}),root={children:[]},app=renderer.createApp({render:()=>h(component,{...props})});app.use(pinia);const user=auth(pinia);app.mount(root);return{root,app,user,props,text:()=>text(root)}}
const options=[{value:'heart',emoji:'❤️'},{value:'fire',emoji:'🔥'},{value:'star',emoji:'⭐'}]
const result=(choice='',kind='article',id='2')=>({targetId:id,targetType:kind,groupType:'emoji',currentUserReaction:choice,summary:choice?[{value:choice,emoji:'UNTRUSTED',count:1,selected:true,users:['<b>reader</b>'],userDetails:[{userPassword:'PRIVATE'}]}]:[]})
const response=(choice='',kind='article',id='2')=>env(result(choice,kind,id)),receipt=(choice='',kind='article',id='2')=>env({...result(choice,kind,id),changed:true})
const catalogPath='/api/v3/reactions/emojis'
const setup=handler=>{state.dispatch=(path,init)=>path===catalogPath?env({list:options}):handler(path,init)}
state.responses.push(env({list:options.map(o=>({...o,userPassword:'PRIVATE'}))}));assert.deepEqual(await api.reactionOptions(),options);assert.equal(state.requests.at(-1).init.cache,'no-store')
for(const kind of ['article','comment','chat']){state.responses.push(response('heart',kind));const current=await api.readReactions(kind,'2',options);assert.equal(current.summary[0].emoji,'❤️');assert.ok(!JSON.stringify(current).includes('PRIVATE'));const path=`/api/v3/${kind==='chat'?'chat/messages':kind+'s'}/2/reactions`;assert.equal(state.requests.at(-1).path,path);for(const choice of ['heart',null]){state.responses.push(receipt(choice??'',kind));await api.writeReaction(kind,'2',choice,'original-key',options);const req=state.requests.at(-1);assert.equal(req.path,path);assert.equal(req.init.method,choice===null?'DELETE':'PUT');assert.equal(req.init.headers['Idempotency-Key'],'original-key');assert.equal(req.init.body,choice===null?undefined:JSON.stringify({value:choice}))}}
console.log('PASS reactions 1 actual catalog and all three resources use exact GET/PUT/DELETE, original key, projection and catalog emoji')
for(const list of [[],[options[0],options[0]],[{value:' heart ',emoji:'x'}],[{value:'heart',emoji:''}]]){state.responses.push(env({list}));await assert.rejects(api.reactionOptions())}
for(const bad of [{...result('heart'),targetType:'comment'},{...result('heart'),targetId:'3'},{...result('heart'),currentUserReaction:'unknown'},{...result('heart'),summary:[{...result('heart').summary[0],selected:false}]},{...result('heart'),summary:[{...result('heart').summary[0],count:-1}]},{...result('heart'),summary:[...result('heart').summary,...result('heart').summary]}]){state.responses.push(env(bad));await assert.rejects(api.readReactions('article','2',options))}
for(const id of ['0','2/3','2?x=1',2,'99999999999999999999'])await assert.rejects(api.readReactions('article',id,options),e=>e.status===422);await assert.rejects(api.writeReaction('article','2','unknown','key',options),e=>e.status===422)
console.log('PASS reactions 2 invalid catalog/target/duplicate/count/selection fails explicitly; invalid inputs never form a request')
let pinia=createPinia(),store=useV3ReactionsStore(pinia);setup(()=>{throw Error('lost ACK')});await store.loadOptions();for(const kind of ['article','comment','chat'])await assert.rejects(store.set(kind,'2','heart'));const key=store.commands['comment:2'].key;assert.equal(Object.keys(store.commands).length,3);assert.equal(new Set(Object.values(store.commands).map(c=>c.key)).size,3);auth(pinia).accessToken='B';assert.equal(store.commands['comment:2'].key,key);await assert.rejects(store.set('comment','2','fire'),e=>e.status===409);setup(()=>{throw new ApiError('scope',403)});await assert.rejects(store.set('comment','2','heart'));assert.equal(store.commands['comment:2'].key,key);setup(()=>receipt('heart','comment'));await store.set('comment','2','heart');assert.equal(state.requests.at(-1).init.headers['Idempotency-Key'],key);assert.ok(store.commands['article:2']);assert.ok(store.commands['chat:2']);assert.equal(store.lastChange.kind,'comment')
console.log('PASS reactions 3 target types cannot collide; unknown choice/key survives rotation and recovery403, other choices blocked')
let actual='',writes=[];setup((path,init)=>{if(init?.method){writes.push(init);actual=init.method==='DELETE'?'':JSON.parse(init.body).value;return receipt(actual)}return response(actual)});let view=mount();await tick();click(view,'添加表情');await tick();click(view,'❤️');await tick();assert.equal(find(view.root,n=>n.props?.['aria-label']==='选择表情').style.display,'none');assert.equal(writes[0].method,'PUT');assert.match(view.text(),/❤️ 1/);click(view,'添加表情');await tick();click(view,'🔥');await tick();assert.equal(JSON.parse(writes[1].body).value,'fire');assert.match(view.text(),/🔥 1/);click(view,'🔥');await tick();assert.equal(writes[2].method,'DELETE');assert.ok(!view.text().includes('🔥 1'));view.app.unmount()
console.log('PASS reactions 4 real full SFC selects, switches and explicitly clears using current GET, palette stays mounted')
actual='';writes=[];let lose=true;setup((path,init)=>{if(init?.method){writes.push(init);actual='heart';if(lose){lose=false;throw Error('lost')}return receipt('heart')}return response(actual)});pinia=createPinia();view=mount(pinia);await tick();click(view,'添加表情');await tick();click(view,'❤️');await tick();assert.match(view.text(),/恢复本次表态/);const original=writes[0].headers['Idempotency-Key'];view.app.unmount();actual='fire';setup((path,init)=>{if(init?.method){writes.push(init);return receipt('heart')}return response(actual)});view=mount(pinia);await tick();click(view,'恢复本次表态');await tick();assert.equal(writes[1].headers['Idempotency-Key'],original);assert.equal(writes[1].body,writes[0].body);assert.match(view.text(),/🔥 1/);assert.ok(!view.text().includes('❤️ 1'));view.app.unmount()
console.log('PASS reactions 5 lost ACK remount restores original choice/key; fresh GET supersedes historical receipt')
let readFail=false;actual='heart';writes=[];setup((path,init)=>{if(init?.method){writes.push(init);actual='';readFail=true;return receipt('')}if(readFail)throw Error('GET503');return response(actual)});view=mount();await tick();click(view,'❤️ 1');await tick();assert.match(view.text(),/操作已确认，读取当前表态失败/);readFail=false;click(view,'重读当前表态');await tick();assert.equal(writes.length,1);assert.equal(writes[0].method,'DELETE');view.app.unmount()
console.log('PASS reactions 6 confirmed clear/read503 only retries current GET, never repeats mutation')
let releaseRead,reads=0;pinia=createPinia();store=useV3ReactionsStore(pinia);setup(()=>{if(++reads===1)return new Promise(r=>releaseRead=r);return response('fire')});view=mount(pinia);await tick();store.invalidate('comment','2');await tick();assert.equal(reads,1);store.invalidate('article','2');await tick();releaseRead(response('heart'));await tick();assert.equal(reads,2);assert.match(view.text(),/🔥 1/);assert.ok(!view.text().includes('❤️ 1'));view.app.unmount()
console.log('PASS reactions 7 realtime invalidation reauthorizes current GET, ignores same-ID other type and discards stale reads')
let release;setup(()=>new Promise(r=>release=r));view=mount();await tick();const previousRead=release;state.context++;view.user.accessToken=null;view.user.account=null;await tick();previousRead(response('heart'));await tick();assert.ok(!view.text().includes('❤️ 1'));view.app.unmount();pinia=createPinia();store=useV3ReactionsStore(pinia);setup(()=>new Promise(r=>release=r));await store.loadOptions();const pending=store.set('chat','2','heart');state.context++;auth(pinia).accessToken=null;auth(pinia).account=null;release(receipt('heart','chat'));await pending;assert.deepEqual(store.commands,{});assert.deepEqual(store.options,[])
console.log('PASS reactions 8 logout clears private intent/catalog and late reads/writes cannot restore prior identity')
setup(()=>response(''));pinia=createPinia();auth(pinia).accessToken=null;view=mount(pinia);await tick();assert.ok(!view.text().includes('添加表情'));assert.ok(!find(view.root,n=>n.tag==='button'&&text(n).trim()==='❤️'));view.app.unmount();setup(()=>response('heart'));pinia=createPinia();auth(pinia).accessToken=null;view=mount(pinia);await tick();click(view,'查看表态');await tick();assert.match(view.text(),/游客表态状态不正确/);assert.ok(!view.text().includes('❤️ 1'));view.app.unmount();let calls=0;state.dispatch=()=>{calls++;throw Error('private SSR')};for(const kind of ['article','comment','chat']){const ssr=createSSRApp(component,{kind,targetId:'2'});ssr.use(createPinia());await renderToString(ssr)}assert.equal(calls,0);pinia=createPinia();auth(pinia).accessToken=null;view=mount(pinia,'chat');await tick();assert.equal(calls,0);view.app.unmount()
console.log('PASS reactions 9 guests cannot write or receive selected state; chat guests/SSR issue no interaction reads')
let catalogCalls=0,failCatalog=true;state.dispatch=(path)=>{if(path===catalogPath){catalogCalls++;if(failCatalog)throw Error('catalog503');return env({list:options})}return response('heart')};view=mount();await tick();assert.match(view.text(),/catalog503/);failCatalog=false;click(view,'重读当前表态');await tick();assert.match(view.text(),/❤️ 1/);assert.equal(catalogCalls,2);view.app.unmount();let finishCatalog;catalogCalls=0;state.dispatch=(path)=>{if(path===catalogPath){catalogCalls++;return new Promise(r=>finishCatalog=r)}return response('')};pinia=createPinia();const first=mount(pinia),second=mount(pinia);await tick();assert.equal(catalogCalls,1);finishCatalog(env({list:options}));await tick();first.app.unmount();second.app.unmount()
console.log('PASS reactions 10 failed catalog is explicit/retryable and mounted components share a per-Pinia catalog flight')
setup(()=>response('heart'));view=mount(createPinia(),'article','2',true);await tick();assert.match(view.text(),/❤️ 1/);assert.ok(!find(view.root,n=>n.tag==='button'&&text(n).includes('添加表情')));view.app.unmount()
console.log('PASS reactions 11 authenticated readonly content shows current counts without mutation controls')
pinia=createPinia()
const beforeUnavailable=state.requests.length
view=mount(pinia,'chat','2',false,{reactionsUnavailable:true})
await tick()
assert.match(view.text(),/表态暂不可用/)
assert.ok(!view.text().includes('暂无表态'))
useV3ReactionsStore(pinia).invalidate('chat','2')
await tick()
assert.equal(state.requests.length,beforeUnavailable)
view.props.initialState=result('heart','chat')
view.props.reactionsUnavailable=false
await tick()
assert.match(view.text(),/UNTRUSTED 1/)
assert.ok(!view.text().includes('表态暂不可用'))
assert.equal(state.requests.length,beforeUnavailable)
view.app.unmount()
console.log('PASS 聊天表态组件明确显示故障，恢复快照前后均不逐条补查')
// Actual CommentItem includes the full production reaction component; unrelated interactions are isolated.
globalThis.__reactionComponent=component;const componentURL=url('export default globalThis.__reactionComponent'),noopURL=url('export default {render(){return null}}'),routerURL=url(`import {h} from '${import.meta.resolve('vue')}';export const RouterLink={props:['to'],setup(_,{slots}){return()=>h('a',slots.default?.())}}`);const itemDescriptor=parse(await fs.readFile('src/components/CommentItem.vue','utf8')).descriptor;const item=(await import(url(replace(compile(compileScript(itemDescriptor,{id:'reaction-comment-item',inlineTemplate:true}).content),[['@/utils/avatar',avatarStyleURL],['@/utils/time',timeURL],['vue',import.meta.resolve('vue')],['@/components/user/VipNickname.vue',nicknameFixtureURL],['vue-router',routerURL],['@/components/V3ReactionBar.vue',componentURL],['@/components/articles/RevisionHistory.vue',noopURL],['@/components/articles/ArticleInteraction.vue',noopURL],...['ReportDialog','ImageLightbox','medal/MedalList','comments/CommentVisibilityNotice'].map(n=>['@/components/'+n+'.vue',noopURL])])))).default
writes=[];actual='';setup((path,init)=>{assert.equal(path,'/api/v3/comments/2/reactions');if(init?.method){writes.push(init);actual='fire';return receipt(actual,'comment')}return response(actual,'comment')});const root={children:[]},app=renderer.createApp(item,{comment:{oId:'2',commentAuthorId:'3',commentAuthorName:'reader',commentContent:'<p>body</p>',reactionSummary:[{value:'heart',count:99,selected:true}]},loggedIn:true});app.use(createPinia());app.mount(root);await tick();view={root,text:()=>text(root)};assert.ok(!view.text().includes('99'));click(view,'添加表情');await tick();click(view,'🔥');await tick();assert.match(view.text(),/🔥 1/);assert.equal(writes.length,1);assert.equal(writes[0].method,'PUT');app.unmount()
console.log('PASS reactions 12 actual CommentItem ignores stale legacy snapshots and executes current v3 reaction set/read')
// Production timeline metadata invalidation re-reads actual reaction state; the transport is separately protocol-tested.
const fishpiURL=url('export async function fetchChatOnlineUsers(){return{users:[]}}export async function fetchMutes(){return[]}export async function openRedPacket(){}export async function revokeChat(){}export async function sendChat(){}')
const timelineApiURL=url('export const isNightSakuraMessage=()=>false;export async function chatMessagePage(){return{list:[],hasMore:false,nextBefore:"",nextAfter:""}}export async function chatTopic(){return""}export async function chatMessageDetail(){}'),timelineTransportURL=url('export function subscribeChatChanges(fn,state){globalThis.__rxChatEvent=fn;state("ready");return()=>{}}')
const timelineURL=url(replace(compile((await fs.readFile('src/stores/v3ChatTimeline.ts','utf8')).replaceAll('import.meta.env.SSR','false')),[['@/utils/avatar',avatarStyleURL],['@/utils/time',timeURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-chat-messages',timelineApiURL],['@/api/v3-realtime',timelineTransportURL],['@/stores/auth',authURL],['@/stores/v3Reactions',storeURL]]))
const chatSource=compile(await fs.readFile('src/stores/chat.ts','utf8'));const {useChatStore}=await import(url(replace(chatSource,[['@/utils/chatConnectionOwners',url(compile(await fs.readFile('src/utils/chatConnectionOwners.ts','utf8')))],['@/utils/avatar',avatarStyleURL],['@/utils/time',timeURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/fishpi',fishpiURL],['./auth',authURL],['./v3ChatOnline',url('export function useV3ChatOnlineStore(){return{users:[],total:null,connect:async()=>{},disconnect(){},refresh:async()=>{}}}')],['./v3ChatTimeline',timelineURL],['./v3ChatPublication',url('export function useV3ChatPublicationStore(){return{busy:false,currentMessage:null,completed:null}}')]])))
pinia=createPinia();store=useV3ReactionsStore(pinia);let chatReads=0;setup(()=>{chatReads++;return response('fire','chat')});view=mount(pinia,'chat');await tick();const chat=useChatStore(pinia);chat.acquire('room');await tick();const before=chatReads;globalThis.__rxChatEvent({type:'reactions',id:'2',actorReaction:'heart',summary:[{value:'heart',count:999,selected:true}]});await tick();assert.equal(chatReads,before+1);assert.match(view.text(),/🔥 1/);assert.ok(!view.text().includes('999'));chat.release('room');chat.$dispose();view.app.unmount()
const article=await fs.readFile('src/views/ArticleView.vue','utf8'),long=await fs.readFile('src/components/articles/LongArticleReader.vue','utf8'),chatView=await fs.readFile('src/views/ChatroomView.vue','utf8'),legacy=await fs.readFile('src/api/fishpi.ts','utf8');assert.ok(article.includes("reactionEvents.invalidate('article'")&&article.includes("reactionEvents.invalidate('comment'"));assert.ok(long.includes('kind="article" :target-id="article.oId"')&&long.includes('kind="comment" :target-id="comment.oId"'));assert.equal((chatView.match(/V3ReactionBar kind="chat"/g)||[]).length,2);for(const name of ['toggleReaction','applyReactionPayload'])assert.ok(!legacy.includes('function '+name+'(')&&!article.includes(name));assert.ok(!chatSource.includes('async function react('))
console.log('PASS reactions 13 actual v3 chat timeline treats event metadata only as invalidation; all UI entry points and legacy wrapper removal checked')
let finishWrite,finishRead,readNumber=0;writes=[];setup((path,init)=>{if(init?.method){writes.push(init);return new Promise(r=>finishWrite=r)}if(++readNumber===1)return response('');return new Promise(r=>finishRead=r)});view=mount();await tick();click(view,'添加表情');await tick();const option=find(view.root,n=>n.tag==='button'&&text(n).trim()==='❤️');click(view,'❤️');await tick();assert.equal(option,find(view.root,n=>n.tag==='button'&&text(n).trim()==='❤️'));assert.equal(option.props['aria-disabled'],true);option.props.onClick();await tick();assert.equal(writes.length,1);finishWrite(receipt('heart'));await tick();assert.equal(option.props['aria-disabled'],true);finishRead(response('heart'));await tick();assert.equal(option,find(view.root,n=>n.tag==='button'&&text(n).trim()==='❤️'));assert.equal(option.props['aria-pressed'],true);assert.equal(option.props['aria-disabled'],false);view.app.unmount()
console.log('PASS reactions 14 actual palette DOM survives deferred write/GET, duplicate clicks blocked and current selection confirmed')
pinia=createPinia();store=useV3ReactionsStore(pinia);let oldCatalog,newCatalog,catalogNumber=0;state.dispatch=()=>new Promise(r=>{if(++catalogNumber===1)oldCatalog=r;else newCatalog=r});const staleCatalog=store.loadOptions().catch(e=>e);state.context++;auth(pinia).accessToken='new-identity';const freshCatalog=store.loadOptions();newCatalog(env({list:[options[1]]}));await freshCatalog;oldCatalog(env({list:options}));assert.equal((await staleCatalog).status,409);assert.deepEqual(store.options,[options[1]])
console.log('PASS reactions 15 late catalog from a prior identity cannot populate or replace the new reader catalog')
// No fan-out of anonymous state reads before restored identity or without the guest's explicit request.
let guestCalls=0;const requestIndex=state.requests.length;setup(()=>{guestCalls++;return response('')});pinia=createPinia();auth(pinia).accessToken=null;auth(pinia).account=null;auth(pinia).initialized=false;view=mount(pinia);await tick();assert.equal(guestCalls,0);assert.equal(state.requests.length,requestIndex);assert.ok(!view.text().includes('查看表态'));view.user.initialized=true;await tick();assert.equal(guestCalls,0);assert.equal(state.requests.length,requestIndex);click(view,'查看表态');await tick();assert.equal(guestCalls,1);assert.match(view.text(),/刷新表态/);useV3ReactionsStore(pinia).invalidate('article','2');await tick();assert.equal(guestCalls,1);assert.match(view.text(),/查看表态/);view.app.unmount()
console.log('PASS reactions 16 anonymous reads wait for restored identity and explicit request; realtime cannot trigger guest request fan-out')

const slowPinia = createPinia()
const slowStore = useV3ReactionsStore(slowPinia)
let releaseCatalog
const articleReads = []
state.dispatch = path => path === '/api/v3/reactions/emojis'
  ? new Promise(resolve => { releaseCatalog = resolve })
  : new Promise(resolve => { articleReads.push(resolve) })
const firstReader = mount(slowPinia, 'article', '2')
const secondReader = mount(slowPinia, 'article', '2')
await tick()
assert.equal(articleReads.length, 1, 'same article shares a request while the catalog is pending')
slowStore.invalidate('article', '2')
await tick()
assert.equal(articleReads.length, 2, 'invalidation starts a current request even while the old one is pending')
releaseCatalog(env({list: options}))
articleReads[1](response('fire'))
await tick()
articleReads[0](response('heart'))
await tick()
for (const reader of [firstReader, secondReader]) {
  assert.match(reader.text(), /🔥 1/)
  assert.doesNotMatch(reader.text(), /❤️ 1/)
  reader.app.unmount()
}
console.log('PASS article reactions fetch state alongside the catalog, share the in-flight read and reject stale updates')

// A populated catalog must not multiply hidden palettes and global listeners.
const listeners = new Map()
globalThis.document = globalThis.window = {
  addEventListener(type, fn, capture) {
    assert.ok(!listeners.has(type))
    listeners.set(type, { fn, capture })
  },
  removeEventListener(type, fn, capture) {
    assert.deepEqual(listeners.get(type), { fn, capture })
    listeners.delete(type)
  },
}
globalThis.Node = class {}
pinia = createPinia()
useV3ReactionsStore(pinia).options = options
const bars = ['article', 'comment', 'chat'].map(kind => mount(pinia, kind, '2', false, { initialState: result('', kind) }))
await tick()
const panel = () => findTree(portalRoot, node => node.props?.['aria-label'] === '选择表情')
assert.ok(!panel())
assert.equal(listeners.size, 0)
const chatBar = bars[2]
const toggle = () => findTree(chatBar.root, node => node.props?.['aria-label'] === '添加表情').props.onClick()
findTree(chatBar.root, node => node.tag === 'section').contains = () => false
let originalPanel
for (const type of ['keydown', 'pointerdown', 'scroll', 'resize']) {
  toggle()
  await tick()
  assert.equal(listeners.size, 4)
  assert.equal(listeners.get('scroll').capture, true)
  originalPanel ??= panel()
  assert.equal(panel(), originalPanel)
  panel().contains = node => node === panel()
  listeners.get(type).fn({ key: 'Escape', preventDefault() {}, target: new Node() })
  await tick()
  assert.equal(panel().style.display, 'none')
  assert.equal(listeners.size, 0)
}
toggle()
await tick()
for (const bar of bars) bar.app.unmount()
assert.equal(listeners.size, 0)
assert.ok(!panel())
delete globalThis.Node
delete globalThis.document
delete globalThis.window
console.log('PASS reaction palettes mount on first use, retain nodes and listen only while open')
