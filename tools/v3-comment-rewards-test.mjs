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
globalThis.__interaction={context:1,requests:[],responses:[],dispatch:null,confirmations:[],confirmWork:async()=>true,balanceFails:false,balanceReads:0};const state=__interaction
const http=url(`export class ApiError extends Error{constructor(message,status=0,code){super(message);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__interaction.context}export async function request(path,init){const s=globalThis.__interaction;s.requests.push({path,init});if(s.dispatch)return s.dispatch(path,init);const value=s.responses.shift();if(value instanceof Error)throw value;return value}`)
const api=await import(url(compile(await fs.readFile('src/api/v3-article-interactions.ts','utf8')).replace("from './http'",`from '${http}'`))),{ApiError}=await import(http),env=data=>({code:0,data})
const auth=defineStore('interaction-auth',()=>({accessToken:ref('A'),account:ref({oId:'1',userName:'owner'}),async reloadAccount(){state.balanceReads++;if(state.balanceFails)throw Error('balance failed')}}));globalThis.__interactionAuth=auth;globalThis.__interactionAPI=api
const authURL=url('export const useAuthStore=globalThis.__interactionAuth'),apiURL=url(`export const readArticleInteraction=(...a)=>globalThis.__interactionAPI.readArticleInteraction(...a);export const writeArticleInteraction=(...a)=>globalThis.__interactionAPI.writeArticleInteraction(...a);export const readArticleRewardHtml=(...a)=>globalThis.__interactionAPI.readArticleRewardHtml(...a);export const readArticleRewardDetail=(...a)=>globalThis.__interactionAPI.readArticleRewardDetail(...a)`),keys=url(`let n=0;export function profileOperationKey(){return 'interaction-key-'+(++n)}`)
const replace=(source,pairs)=>{for(const [from,to]of pairs)source=source.replaceAll(`from '${from}'`,`from '${to}'`).replaceAll(`from "${from}"`,`from '${to}'`);return source}
const storeSource=compile((await fs.readFile('src/stores/v3ArticleInteractions.ts','utf8')).replaceAll('import.meta.env.SSR','false'))
const {useV3ArticleInteractionsStore}=await import(url(replace(storeSource,[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/stores/auth',authURL],['@/api/v3-profile',keys],['@/api/v3-article-interactions',apiURL]])))
globalThis.__interactionStore=useV3ArticleInteractionsStore
const storeURL=url('export const useV3ArticleInteractionsStore=globalThis.__interactionStore'),dialogURL=url('export async function fpConfirm(options){const s=globalThis.__interaction;s.confirmations.push(options);return s.confirmWork(options)}'),routerURL=url(`export function useRoute(){return {fullPath:'/article/2'}};export const RouterLink={props:['to'],template:'<a><slot /></a>'}`)
const source=await fs.readFile('src/components/articles/ArticleInteraction.vue','utf8'),descriptor=parse(source).descriptor
const component=(await import(url(replace(compile(compileScript(descriptor,{id:'interaction-test',inlineTemplate:true}).content),[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/components/user/VipNickname.vue',nicknameFixtureURL],['vue-router',routerURL],['@/api/http',http],['@/api/v3-article-interactions',apiURL],['@/composables/useDialog',dialogURL],['@/stores/auth',authURL],['@/stores/v3ArticleInteractions',storeURL]])))).default
const insert=(node,parent,anchor)=>{if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}const i=anchor?parent.children.indexOf(anchor):-1;parent.children.splice(i<0?parent.children.length:i,0,node);node.parent=parent}
const renderer=createRenderer({patchProp(el,k,old,v){el.props[k]=v},insert,remove(node){if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}},createElement(tag){return{tag,children:[],props:{}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const s=n.parent?.children||[];return s[s.indexOf(n)+1]||null},insertStaticContent(text,parent,anchor){const n={text,children:[]};insert(n,parent,anchor);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' ')
const find=(n,fn)=>fn(n)?n:(n.children||[]).map(c=>find(c,fn)).find(Boolean)
const tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();await nextTick()}

function mount(pinia=createPinia(),kind='thanks',articleId='2',initialPrice=0){const root={children:[]},app=renderer.createApp(component,{kind,articleId,initialPrice,resource:'comments'});app.use(pinia);const user=auth(pinia);app.mount(root);return{root,app,user,text:()=>text(root)}}
const click=(view,label)=>{const button=find(view.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(button,'Missing '+label+'; actual '+view.text());assert.ok(!button.props.disabled,'Disabled '+label);button.props.onClick()}
const vote=(choice=null)=>({id:'2',vote:choice,upCount:choice==='up'?1:0,downCount:choice==='down'?1:0}),thanks=(thanked=false)=>({id:'2',thanked,thankCount:thanked?1:0,thankPoint:20}),reward=(rewarded=false)=>({id:'2',rewarded,rewardPoint:50})
const commentThanks=(thanked=false,canThank=!thanked)=>({...thanks(thanked),canThank}),accept=(accepted=false,canAccept=!accepted)=>({id:'2',accepted,canAccept,offerPoint:100})
state.responses.push(env(commentThanks()));assert.deepEqual(await api.readArticleInteraction('thanks','2','comments'),{kind:'thanks',...commentThanks()});assert.equal(state.requests.at(-1).path,'/api/v3/comments/2/thanks');state.responses.push(env(accept()));assert.deepEqual(await api.readArticleInteraction('accept','2','comments'),{kind:'accept',...accept()});assert.equal(state.requests.at(-1).path,'/api/v3/comments/2/accept')
for(const kind of ['thanks','accept']){state.responses.push(env({id:'2',[kind==='thanks'?'thanked':'accepted']:true}));await api.writeArticleInteraction(kind,'2',null,'original-key','comments');const r=state.requests.at(-1);assert.equal(r.path,'/api/v3/comments/2/'+kind);assert.equal(r.init.method,'POST');assert.equal(r.init.body,undefined);assert.equal(r.init.headers['Idempotency-Key'],'original-key')}
for(const bad of [{...accept(),canAccept:1},{...accept(),offerPoint:-1},{...accept(),id:'3'}]){state.responses.push(env(bad));await assert.rejects(api.readArticleInteraction('accept','2','comments'))}state.responses.push(env({...thanks(),canThank:'true'}));await assert.rejects(api.readArticleInteraction('thanks','2','comments'));await assert.rejects(api.readArticleInteraction('accept','2','articles'),e=>e.status===422)
console.log('PASS comment rewards 1 exact read/write methods, target/key and whitelist; invalid fee/eligibility cannot become actionable')
let actual=false,writes=[];state.confirmations=[];state.confirmWork=async()=>false;state.dispatch=async(path,init)=>{if(init?.method){writes.push(init);actual=true;return env({id:'2',thanked:true})}return env(commentThanks(actual))};let view=mount();await tick();click(view,'感谢（20积分） · 0');await tick();assert.equal(writes.length,0);assert.match(state.confirmations[0].message,/20 积分/);state.confirmWork=async()=>true;click(view,'感谢（20积分） · 0');await tick();assert.match(view.text(),/已感谢 · 1/);assert.equal(writes.length,1);view.app.unmount()
console.log('PASS comment rewards 2 actual thanks fee/cancel/POST and current GET state/count')
state.confirmations=[];state.dispatch=async(path,init)=>{if(init?.method){writes.push(init);return env({id:'2',thanked:true})}return env({...commentThanks(false),thankPoint:0})};writes=[];view=mount();await tick();click(view,'感谢（0积分） · 0');await tick();assert.equal(writes.length,1);assert.match(state.confirmations[0].message,/0 积分/);view.app.unmount()
state.confirmations=[];state.dispatch=()=>env(commentThanks(false,false));view=mount();await tick();const blocked=find(view.root,n=>n.tag==='button'&&text(n).includes('感谢'));assert.equal(blocked.props['aria-disabled'],true);blocked.props.onClick();await tick();assert.equal(state.confirmations.length,0);view.app.unmount()
console.log('PASS comment rewards 3 anonymous zero fee remains explicit; server canThank=false blocks self/ineligible action')
let accepted=false;writes=[];state.confirmations=[];state.dispatch=async(path,init)=>{if(init?.method){writes.push(init);accepted=true;return env({id:'2',accepted:true})}return env(accept(accepted))};view=mount(createPinia(),'accept');await tick();click(view,'采纳（100积分）');await tick();assert.equal(writes.length,1);assert.match(state.confirmations[0].message,/100 积分/);assert.match(view.text(),/已采纳/);assert.ok(!view.text().includes('采纳（'));view.app.unmount()
state.dispatch=()=>env(accept(false,false));view=mount(createPinia(),'accept');await tick();assert.ok(!find(view.root,n=>n.tag==='button'&&text(n).includes('采纳')));view.app.unmount()
console.log('PASS comment rewards 4 actual accept confirmation/current GET, no action for non-owner/self/other accepted candidate')
let lose=true;actual=false;writes=[];state.confirmations=[];state.dispatch=async(path,init)=>{if(init?.method){writes.push(init);actual=true;if(lose){lose=false;throw Error('lost ACK')}return env({id:'2',accepted:true})}return env(accept(actual))};let pinia=createPinia();view=mount(pinia,'accept');await tick();click(view,'采纳（100积分）');await tick();const key=writes[0].headers['Idempotency-Key'];assert.match(view.text(),/重试本次采纳/);view.app.unmount();view=mount(pinia,'accept');await tick();click(view,'重试本次采纳');await tick();assert.equal(writes[1].headers['Idempotency-Key'],key);assert.equal(state.confirmations.length,1);assert.match(view.text(),/已采纳/);view.app.unmount()
console.log('PASS comment rewards 5 unknown accept/remount recovers original POST/key, no new payment confirmation or optimistic result')
let readFails=false;actual=false;writes=[];state.balanceFails=true;state.dispatch=async(path,init)=>{if(init?.method){writes.push(init);actual=true;readFails=true;return env({id:'2',thanked:true})}if(readFails)throw Error('read503');return env(commentThanks(actual))};view=mount();await tick();click(view,'感谢（20积分） · 0');await tick();assert.match(view.text(),/操作已确认，读取当前状态失败/);assert.match(view.text(),/余额刷新失败/);readFails=false;click(view,'重读感谢状态');await tick();assert.equal(writes.length,1);assert.match(view.text(),/已感谢/);view.app.unmount();state.balanceFails=false
console.log('PASS comment rewards 6 committed payment plus GET/balance failures never re-pays; only current read retries')
pinia=createPinia();let store=useV3ArticleInteractionsStore(pinia);state.dispatch=null;for(const kind of ['thanks','accept']){state.responses.push(Error('lost'));await assert.rejects(store.set(kind,'2',null,'comments'))}const thanksKey=store.commands['comments:thanks:2'].key,acceptKey=store.commands['comments:accept:2'].key;assert.notEqual(thanksKey,acceptKey);auth(pinia).accessToken='rotated';state.responses.push(new ApiError('scope missing',403));await assert.rejects(store.set('accept','2',null,'comments'));assert.equal(store.commands['comments:accept:2'].key,acceptKey);state.responses.push(env({id:'2',accepted:true}));await store.set('accept','2',null,'comments');assert.ok(store.commands['comments:thanks:2']);assert.equal(store.commands['comments:accept:2'],undefined)
console.log('PASS comment rewards 7 thanks/accept commands isolated, token rotation and recovery403 retain original payment identity')
let pendingConfirm;writes=[];state.confirmWork=options=>new Promise(resolve=>{pendingConfirm=resolve;options.signal.addEventListener('abort',()=>resolve(false),{once:true})});state.dispatch=(path,init)=>{if(init?.method)writes.push(init);return env(accept())};view=mount(createPinia(),'accept');await tick();click(view,'采纳（100积分）');await tick();const dialog=state.confirmations.at(-1);view.app.unmount();assert.equal(dialog.signal.aborted,true);pendingConfirm(true);await tick();assert.equal(writes.length,0);state.confirmWork=async()=>true
console.log('PASS comment rewards 8 unmount aborts originating fee dialog and late confirmation cannot pay')
let release;state.dispatch=()=>new Promise(r=>release=r);view=mount();await tick();state.context++;view.user.accessToken=null;view.user.account=null;release(env(commentThanks(true)));await tick();assert.ok(!view.text().includes('已感谢'));view.app.unmount()
let reads=0;state.dispatch=()=>{reads++;throw Error('private SSR')};for(const kind of ['thanks','accept']){const ssr=createSSRApp(component,{kind,articleId:'2',resource:'comments'});ssr.use(createPinia());await renderToString(ssr)}assert.equal(reads,0)
console.log('PASS comment rewards 9 logout discards late private state; SSR never reads paid qualifications')
// Every mounted acceptance candidate must refresh when any candidate is accepted.
pinia=createPinia();store=useV3ArticleInteractionsStore(pinia);accepted=false;let candidateReads=0;state.dispatch=(path,init)=>{if(init?.method){accepted=true;return env({id:'2',accepted:true})}candidateReads++;return env({...accept(false,!accepted),id:'3'})};view=mount(pinia,'accept','3');await tick();assert.match(view.text(),/采纳（100积分）/);await store.set('accept','2',null,'comments');await tick();assert.equal(candidateReads,2);assert.ok(!view.text().includes('采纳（'));view.app.unmount()
console.log('PASS comment rewards 10 accepting another comment invalidates all mounted candidates, eligibility is re-read rather than inferred')
// Actual CommentItem includes all production interaction children.
globalThis.__commentRewardComponent=component;const componentURL=url('export default globalThis.__commentRewardComponent'),noopURL=url('export default {render(){return null}}');const itemDescriptor=parse(await fs.readFile('src/components/CommentItem.vue','utf8')).descriptor;const item=(await import(url(replace(compile(compileScript(itemDescriptor,{id:'rewards-comment-item',inlineTemplate:true}).content),[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['@/components/user/VipNickname.vue',nicknameFixtureURL],['@/components/comments/CommentVisibilityNotice.vue',noopURL],['vue-router',routerURL],['@/components/articles/RevisionHistory.vue',noopURL],['@/components/articles/ArticleInteraction.vue',componentURL],...['V3ReactionBar','ReportDialog','ImageLightbox','medal/MedalList'].map(n=>['@/components/'+n+'.vue',noopURL])])))).default
writes=[];let thanked=false;accepted=false;state.dispatch=async(path,init)=>{const kind=path.split('/').at(-1);if(init?.method){writes.push({path,...init});if(kind==='thanks')thanked=true;else accepted=true;return env({id:'2',[kind==='thanks'?'thanked':'accepted']:true})}return env(kind==='vote'?vote():kind==='thanks'?commentThanks(thanked):accept(accepted))};const root={children:[]},app=renderer.createApp(item,{comment:{oId:'2',commentAuthorId:'3',commentAuthorName:'reader',commentContent:'<p>body</p>'},loggedIn:true,canAcceptAnswer:true});app.use(createPinia());app.mount(root);await tick();view={root,text:()=>text(root)};click(view,'感谢（20积分） · 0');await tick();click(view,'采纳（100积分）');await tick();assert.match(view.text(),/已感谢/);assert.match(view.text(),/已采纳/);assert.deepEqual(writes.map(x=>x.path),['/api/v3/comments/2/thanks','/api/v3/comments/2/accept']);app.unmount()
for(const source of ['src/components/CommentItem.vue','src/components/articles/LongArticleReader.vue']){const s=await fs.readFile(source,'utf8');for(const kind of source.includes('LongArticleReader')?['thanks']:['thanks','accept'])assert.ok(s.includes(`resource="comments" kind="${kind}"`))}const parent=await fs.readFile('src/views/ArticleView.vue','utf8'),legacy=await fs.readFile('src/api/fishpi.ts','utf8');for(const name of ['thankComment','acceptComment'])assert.ok(!parent.includes(name)&&!legacy.includes('function '+name+'('))
console.log('PASS comment rewards 11 actual CommentItem thanks/accept/current state, ordinary and long integration, both unused legacy wrappers removed')

// The earlier cases run without IntersectionObserver. With it, activation is one-shot.
const observed = new Set()
let observerCount = 0, intersect
globalThis.IntersectionObserver = class {
  constructor(callback) { observerCount++; intersect = callback }
  observe(element) { observed.add(element) }
  unobserve(element) { observed.delete(element) }
  disconnect() { assert.equal(observed.size, 0) }
}
const eligibleReads = []
let failOnce = true
accepted = false
state.dispatch = (path, init) => {
  const id = path.split('/')[4]
  if (init?.method) { accepted = true; return env({ id, accepted }) }
  eligibleReads.push(id)
  if (failOnce) { failOnce = false; throw Error('读取中断') }
  return env({ ...accept(accepted && id === '2', !accepted), id })
}
pinia = createPinia()
const candidates = ['2', '3', '4'].map(id => mount(pinia, 'accept', id))
await tick()
assert.equal(observerCount, 1)
assert.equal(observed.size, 3)
const [near, next, far] = observed
intersect([{ target: far, isIntersecting: false }])
assert.deepEqual(eligibleReads, [])
intersect([{ target: near, isIntersecting: true }])
await tick()
assert.match(candidates[0].text(), /读取中断/)
click(candidates[0], '重读采纳状态')
await tick()
intersect([{ target: next, isIntersecting: true }])
await tick()
assert.equal(observed.size, 1)
assert.match(candidates[1].text(), /采纳（100积分）/)
auth(pinia).accessToken = 'rotated'
click(candidates[0], '采纳（100积分）')
await tick()
assert.match(candidates[0].text(), /已采纳/)
assert.doesNotMatch(candidates[1].text(), /采纳（/)
assert.deepEqual(eligibleReads, ['2', '2', '3', '2', '3'])
intersect([{ target: far, isIntersecting: true }])
await tick()
assert.equal(eligibleReads.at(-1), '4')
assert.doesNotMatch(candidates[2].text(), /采纳（/)
const staleIntersection = intersect
auth(pinia).account = { oId: '8' }
await tick()
staleIntersection([{ target: near, isIntersecting: true }])
assert.equal(eligibleReads.length, 6)
assert.doesNotMatch(candidates[0].text(), /已采纳/)
assert.equal(observed.size, 3)
for (const candidate of candidates) candidate.app.unmount()
assert.equal(observed.size, 0)
intersect([{ target: near, isIntersecting: true }])
assert.equal(eligibleReads.length, 6)
delete globalThis.IntersectionObserver
console.log('PASS 采纳资格接近视口才读，失败可重试，采纳后全部已激活候选重验，换号和卸载清理')
