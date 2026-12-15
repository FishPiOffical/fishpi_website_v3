import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';import{createRenderer,createSSRApp,h,ref,nextTick}from'vue';import{createPinia,defineStore}from'pinia';import{renderToString}from'@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__activity={context:1,calls:[],dispatch:null,ssr:false,key:0,confirmation:async()=>true}
const http=url(`export function onConfirmedWrite(cb){globalThis.__activity.onWrite=cb;return ()=>{}} export class ApiError extends Error{constructor(m,status=0,code=''){super(m);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__activity.context}export async function request(path,init){globalThis.__activity.calls.push({path,init});return globalThis.__activity.dispatch(path,init)}`),{ApiError}=await import(http),apiURL=url(replace(compile(await fs.readFile('src/api/v3-activity.ts','utf8')),[['./http',http]])),api=await import(apiURL)
const auth=defineStore('activity-auth',()=>({accessToken:ref('A'),account:ref({oId:'1'})}));globalThis.__activityAuth=auth;const authURL=url('export const useAuthStore=globalThis.__activityAuth')
const storeURL=url(replace(compile((await fs.readFile('src/stores/v3Activity.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__activity.ssr')),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/stores/auth',authURL],['@/api/v3-activity',apiURL],['@/api/v3-profile',url('export function profileOperationKey(){return "reward-k-"+(++globalThis.__activity.key)}')]])),{useV3ActivityStore}=await import(storeURL)
const feedURL=url(replace(compile((await fs.readFile('src/composables/useActivityStatus.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__activity.ssr')),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-activity',apiURL],['@/stores/auth',authURL],['@/stores/v3Activity',storeURL]])),routerURL=url(`import{h}from '${import.meta.resolve('vue')}';export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:p.to},slots.default?.())}}`)
let recoveryComponentURL=url('export default {render(){return null}}')
async function component(path){const d=parse(await fs.readFile(path,'utf8')).descriptor;return(await import(url(replace(compile(compileScript(d,{id:path,inlineTemplate:true}).content),[['@/components/ActivityRecovery.vue',recoveryComponentURL],['vue',import.meta.resolve('vue')],['vue-router',routerURL],['@/api/http',http],['@/api/v3-activity',apiURL],['@/stores/v3Activity',storeURL],['@/composables/useActivityStatus',feedURL],['@/stores/auth',authURL],['@/composables/useDialog',url('export function fpConfirm(options){return globalThis.__activity.confirmation(options)}')]])))).default}
const Recovery=await component('src/components/ActivityRecovery.vue')
globalThis.__localRecoveryPage=Recovery
recoveryComponentURL=url('export default globalThis.__localRecoveryPage')
const Page=await component('src/components/home/CheckinPanel.vue')
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v;if(k==='value'){n.value=v;n._value=v}},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,tagName:tag.toUpperCase(),props:{},children:[],value:'',get options(){return this.children.filter(c=>c.tag==='option')},multiple:false,addEventListener(){},removeEventListener(){},getRootNode(){return{activeElement:null}}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}}),text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),all=(n,f)=>[...(f(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,f))],tick=async()=>{for(let i=0;i<5;i++)await new Promise(r=>setTimeout(r,2));await nextTick()},env=data=>({code:0,data})


const rewardPath='/api/v3/me/activity/yesterday-reward',checkinPath='/api/v3/me/checkin';let claimed=false,date='20261026',credits=0,loseAck=false,checkinFail=false,rewardFail=false,confirmationNeeded=false,receipts=new Map()
const checkin={checkedIn:false,liveness:65.25,threshold:80,streak:3},status=()=>({date,amount:50,claimed,claimable:!claimed}),dispatch=async(path,init)=>{if(path===checkinPath){if(checkinFail)throw new ApiError('checkin503',503);return env(checkin)}if(!init?.method){if(rewardFail)throw new ApiError('reward503',503);return env(status())}if(confirmationNeeded){confirmationNeeded=false;throw new ApiError('confirm',409,'confirmation_required')}const key=init.headers['Idempotency-Key'];if(receipts.has(key))return env(receipts.get(key));if(JSON.parse(init.body).expectedDate!==date)throw new ApiError('date changed',409,'reward_date_changed');if(claimed)throw new ApiError('unavailable',409,'reward_unavailable');claimed=true;credits++;const result={date,amount:50,claimed:true};receipts.set(key,result);if(loseAck)throw new ApiError('ack503',503);return env(result)};state.dispatch=dispatch
const reset=()=>{claimed=false;date='20261026';credits=0;loseAck=checkinFail=rewardFail=confirmationNeeded=false;receipts=new Map();state.dispatch=dispatch;state.confirmation=async()=>true}
function mount(pinia=createPinia(),which='both'){const root={children:[]},app=renderer.createApp({render:()=>h('div',[...(which==='recovery'?[]:[h(Page)]),...(which==='recovery'?[h(Recovery)]:[])])});app.use(pinia);app.mount(root);return{app,root,pinia,user:auth(pinia),store:useV3ActivityStore(pinia),text:()=>text(root)}}
const click=(v,label)=>{const b=find(v.root,n=>n.tag==='button'&&(n.props?.['aria-label']===label||text(n).trim()===label));assert.ok(b,'Missing '+label+' '+v.text());assert.ok(!b.props.disabled,'Disabled '+label);return b.props.onClick()}
assert.deepEqual(await api.fetchCheckinState(),checkin);assert.deepEqual(await api.fetchRewardState(),status());await api.claimYesterdayReward({date,key:'first'});assert.deepEqual(JSON.parse(state.calls.at(-1).init.body),{expectedDate:date});assert.equal(state.calls.at(-1).path,rewardPath);assert.equal(state.calls.at(-1).init.method,'POST');assert.ok(state.calls.every(c=>c.init?.cache==='no-store'&&!c.path.includes('apiKey')));reset()
console.log('PASS activity 1 exact three existing v3 resources, explicit server-date body and Bearer transport')
for(const value of ['20230229','00000101','2026101','20261026\n','２０２６１０２６','20261301'])assert.throws(()=>api.rewardDate(value),e=>e.status===422);assert.equal(api.rewardDate('20240229'),'20240229');for(const value of [{...checkin,checkedIn:'false'},{...checkin,liveness:-1},{...checkin,threshold:NaN},{...checkin,streak:1.2}]){state.dispatch=async()=>env(value);await assert.rejects(api.fetchCheckinState(),e=>e.status===502)}state.dispatch=async()=>env({...checkin,liveness:123.45,userPhone:'SECRET'});assert.equal((await api.fetchCheckinState()).liveness,123.45);assert.ok(!JSON.stringify(await api.fetchCheckinState()).includes('SECRET'));reset()
console.log('PASS activity 2 strict calendar/date/typed counts, genuine above-100 activity retained without private extras')
for(const value of [{...status(),amount:-1},{...status(),claimed:true},{...status(),date:'20230229'},{...status(),amount:0}]){state.dispatch=async()=>env(value);await assert.rejects(api.fetchRewardState(),e=>e.status===502)}state.dispatch=async()=>env({date,amount:0,claimed:false,claimable:false});assert.equal((await api.fetchRewardState()).amount,0);state.dispatch=async()=>env({date:'20261025',amount:50,claimed:true});await assert.rejects(api.claimYesterdayReward({date,key:'bad-date'}),e=>e.status===502);reset()
console.log('PASS activity 3 reward state consistency, real zero/unavailable and receipt date binding')
let dismissNotice;const realSetTimeout=globalThis.setTimeout;globalThis.setTimeout=(callback,delay,...args)=>delay===5000?(dismissNotice=callback,0):realSetTimeout(callback,delay,...args);
let v=mount();await tick();assert.ok(!v.text().includes('昨日活跃奖励已确认领取'));assert.ok(!find(v.root,n=>n.props?.class==='reward-section'));assert.match(v.text(),/65.25%/);assert.match(v.text(),/80%/);assert.match(v.text(),/连续\s*3\s*天/);assert.ok(find(v.root,n=>n.tag==='button'&&n.props?.['aria-label']==='领取昨日活跃奖励'));assert.ok(!v.text().includes('已自动签到'));state.confirmation=async()=>false;await click(v,'领取昨日活跃奖励');assert.equal(credits,0);state.confirmation=async()=>true;await click(v,'领取昨日活跃奖励');await tick();assert.equal(credits,1);assert.match(v.text(),/已确认领取\s*50/);assert.ok(!find(v.root,n=>n.tag==='button'&&n.props?.['aria-label']==='领取昨日活跃奖励'));assert.equal(typeof dismissNotice,'function');dismissNotice();await tick();assert.ok(!v.text().includes('已确认领取'));const samePinia=v.pinia;v.app.unmount();v=mount(samePinia);await tick();assert.ok(!v.text().includes('已确认领取'));v.app.unmount();v.store.$dispose();globalThis.setTimeout=realSetTimeout;reset()
console.log('PASS activity 4 actual panel renders threshold/streak and requires confirmation, then reads current claimed status')
v=mount();await tick()
let finishClaim
state.dispatch=(path,init)=>init?.method==='POST'
  ? new Promise(resolve=>{finishClaim=()=>resolve(dispatch(path,init))})
  : dispatch(path,init)
const activeClaim=click(v,'领取昨日活跃奖励')
await tick()
assert.ok(v.store.pending && v.store.busy)
assert.ok(!find(v.root,n=>n.props?.class==='activity-recovery'))
finishClaim();await activeClaim;await tick()
assert.ok(!find(v.root,n=>n.props?.class==='activity-recovery'))
assert.match(v.text(),/已确认领取\s*50/)
v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity claim in flight and success never display a page-top recovery banner')
checkinFail=true;v=mount();await tick();assert.match(v.text(),/checkin503/);assert.ok(find(v.root,n=>n.tag==='button'&&n.props?.['aria-label']==='领取昨日活跃奖励'));assert.ok(!v.text().includes('活跃度 0'));checkinFail=false;await click(v,'重试签到状态');await tick();assert.match(v.text(),/65.25%/);rewardFail=true;await click(v,'刷新签到状态');await tick();assert.match(v.text(),/reward503/);assert.match(v.text(),/65.25%/);assert.ok(!find(v.root,n=>n.tag==='button'&&n.props?.['aria-label']==='领取昨日活跃奖励'));rewardFail=false;await click(v,'重试奖励状态');await tick();v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 5 independent read failures clear stale values without fabricating zeros or claim eligibility')
v=mount();await tick();loseAck=true;await click(v,'领取昨日活跃奖励');await tick();const original=v.store.pending,pinia=v.pinia;assert.equal(credits,1);v.app.unmount();v=mount(pinia,'recovery');await tick();loseAck=false;await click(v,'恢复本次奖励领取');await tick();assert.equal(credits,1);assert.equal(v.store.receipt.date,date);const posts=state.calls.filter(c=>c.init?.method==='POST').slice(-2);assert.equal(posts[0].init.headers['Idempotency-Key'],original.key);assert.equal(posts[1].init.headers['Idempotency-Key'],original.key);assert.equal(posts[0].init.body,posts[1].init.body);v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 6 lost ACK crosses SPA route, same original date/key restores one credit only')
v=mount();await tick();state.confirmation=async()=>{date='20261027';return true};await click(v,'领取昨日活跃奖励');await tick();assert.equal(credits,0);assert.ok(!v.store.pending);assert.match(v.text(),/date changed/);state.confirmation=async options=>{assert.match(options.message,/20261027/);return false};await click(v,'领取昨日活跃奖励');v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 7 midnight after confirmation refuses old-date fresh claim, rereads and requires a new explicit decision')
v=mount();await tick();loseAck=true;await click(v,'领取昨日活跃奖励');await tick();date='20261027';claimed=false;loseAck=false;await click(v,'恢复本次奖励领取');await tick();assert.equal(credits,1);assert.equal(v.store.receipt.date,'20261026');assert.ok(find(v.root,n=>n.tag==='button'&&n.props?.['aria-label']==='领取昨日活跃奖励'));state.confirmation=async options=>{assert.match(options.message,/20261027/);return false};await click(v,'领取昨日活跃奖励');assert.equal(credits,1);v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 8 cross-day receipt replay remains historical and does not mark the new date claimed')
v=mount();await tick();state.dispatch=async(path,init)=>{if(init?.method)throw new ApiError('not committed',503);return dispatch(path,init)};await click(v,'领取昨日活跃奖励');await tick();assert.ok(v.store.pending);date='20261027';state.dispatch=dispatch;await click(v,'恢复本次奖励领取');await tick();assert.equal(credits,0);assert.ok(!v.store.pending);v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 9 definitive date-changed guard after idempotent lookup releases an uncommitted old-day command safely')
v=mount();await tick();rewardFail=true;await click(v,'领取昨日活跃奖励');await tick();assert.equal(credits,1);assert.match(v.text(),/reward503/);rewardFail=false;const before=state.calls.filter(c=>c.init?.method==='POST').length;await click(v,'重试奖励状态');await tick();assert.equal(state.calls.filter(c=>c.init?.method==='POST').length,before);assert.ok(!find(v.root,n=>n.tag==='button'&&n.props?.['aria-label']==='领取昨日活跃奖励'));v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 10 success plus failed GET retries reads only and never grants another reward')
v=mount();await tick();confirmationNeeded=true;await click(v,'领取昨日活跃奖励');await tick();assert.ok(v.store.needsConfirmation);state.confirmation=async()=>false;await click(v,'再次确认原奖励领取');assert.equal(credits,0);state.confirmation=async()=>true;await click(v,'再次确认原奖励领取');await tick();assert.equal(credits,1);v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 11 platform confirmation preserves the original date/key and cancellation does not claim')
let release;v=mount();await tick();state.dispatch=path=>new Promise(r=>release=r);const reading=click(v,'刷新签到状态');await tick();const finish=release;state.dispatch=dispatch;state.context++;v.user.accessToken=null;v.user.account=null;finish(env(checkin));await reading;await tick();assert.ok(!v.text().includes('65.25%')&&!v.text().includes('20261026'));v.app.unmount();v.store.$dispose();reset()
console.log('PASS activity 12 logout destroys current status and ignores late previous-owner reads')
v=mount();await tick();state.confirmation=opts=>new Promise(r=>opts.signal.addEventListener('abort',()=>r(false)));const pending=click(v,'领取昨日活跃奖励');await tick();v.app.unmount();await pending;assert.equal(credits,0);v.store.$dispose();reset()
console.log('PASS activity 13 route leave aborts pending confirmation before POST')
state.ssr=true;const app=createSSRApp(Page);app.use(createPinia());const calls=state.calls.length,html=await renderToString(app);assert.equal(state.calls.length,calls);assert.ok(!html.includes('65.25')&&!html.includes('领取昨日活跃奖励'));state.ssr=false
const [facade,shell,source]=await Promise.all(['src/api/fishpi.ts','src/layouts/AppShell.vue','src/components/home/CheckinPanel.vue'].map(p=>fs.readFile(p,'utf8')));assert.ok(!facade.includes('fetchCheckedIn')&&!facade.includes('LIVENESS_STORE')&&!facade.includes('yesterday-liveness-reward-api'));assert.ok(!shell.includes('<ActivityRecovery'));assert.ok((await fs.readFile('src/components/home/CheckinPanel.vue','utf8')).includes('<ActivityRecovery '));assert.ok(source.includes('lang="scss"')&&!source.includes('apiKey')&&!source.includes('readCache')&&!source.includes('v-html'));assert.ok(!source.includes('class="checkin-card"'))
console.log('PASS activity 14 SSR guards, recovery inside the check-in card and removal of legacy API/localStorage/nested-card paths')

const sharedPinia=createPinia()
const cacheStart=state.calls.length
let a=mount(sharedPinia), b=mount(sharedPinia)
await tick()
assert.equal(state.calls.length-cacheStart,2)
assert.match(a.text(),/65.25%/)
assert.match(b.text(),/65.25%/)
a.app.unmount(); b.app.unmount()
a=mount(sharedPinia)
await tick()
assert.equal(state.calls.length-cacheStart,2)
const originalNow=Date.now
try {
 const nextDay=originalNow()+86_400_000
 Date.now=()=>nextDay
 b=mount(sharedPinia)
 await tick()
 assert.equal(state.calls.length-cacheStart,4)
 await click(a,'刷新签到状态')
 await tick()
 assert.equal(state.calls.length-cacheStart,6)
 b.app.unmount()
} finally { Date.now=originalNow }
a.app.unmount()
console.log('PASS 签到与奖励合并并发、跨页面缓存命中、跨日失效和手动刷新')

reset()
const expanded = { ...checkin, liveness: 10.14, threshold: 10, points: 90, maxPoints: 888, gamePoints: 15, gameLimit: 60 }
for (const extra of [{points: -1}, {points: 1000}, {maxPoints: 0}, {gamePoints: 70}, {gameLimit: 5.5}]) {
  state.dispatch = async () => env({ ...expanded, ...extra })
  await assert.rejects(api.fetchCheckinState(), error => error.status === 502)
}
state.dispatch = async () => env({ ...expanded, actor: 'excluded' })
assert.deepEqual(await api.fetchCheckinState(), expanded)
for (const path of ['pet/activities/claim', 'pet/brawl/matches', 'pet/brawl/pvp', 'cultivation/explore',
  'cultivation/refine', 'cultivation/guild-craft', 'cultivation/guild-contribute', 'parking/collect',
  'partners/hire', 'partners/stall-serve', 'garden/commission-deliver']) {
  assert.equal(api.affectsActivity('POST', '/api/v3/me/' + path), 'game')
}
for (const path of ['garden/envelope-send', 'garden/envelope-claim', 'garden/market-buy', 'parking/buy',
  'parking/ticket', 'partners/release', 'pet/brawl/orders', 'pet/activities']) {
  assert.equal(api.affectsActivity('POST', '/api/v3/me/' + path), null)
}
assert.equal(api.affectsActivity('GET', '/api/v3/articles/41/comments'), null)
assert.equal(api.affectsActivity('POST', '/api/v3/articles/41/comments'), 'community')
assert.equal(api.affectsActivity('PUT', '/api/v3/comments/41/vote'), 'community')
assert.equal(api.affectsActivity('DELETE', '/api/v3/comments/41/vote'), null)
const proof = new AbortController()
state.dispatch = async () => env({ articleId: '41' })
await api.recordArticleView('41', 'test-article-key', proof.signal)
const view = state.calls.at(-1)
assert.equal(view.path, '/api/v3/me/activity/article-views')
assert.deepEqual(JSON.parse(view.init.body), { articleId: '41' })
assert.equal(view.init.__backgroundReport, true)
assert.equal(view.init.headers['Idempotency-Key'], 'test-article-key')
await assert.rejects(api.recordArticleView('42', 'other', proof.signal), error => error.status === 502)
console.log('PASS 活跃分与游园额度校验、旧接口兼容、游戏及互动失效范围、正文阅读单次上报')

const pendingRead = {}
let currentScore = expanded
state.dispatch = async (path, init) => {
  if (path !== checkinPath) return dispatch(path, init)
  if (pendingRead.block) return new Promise(resolve => { pendingRead.finish = resolve })
  return env(currentScore)
}
const focusWindow = globalThis.window
const callbacks = new Map()
globalThis.window = new EventTarget()
globalThis.setTimeout = (fn, delay, ...args) => {
  if (delay === 65000) { const id = Symbol('settlement'); callbacks.set(id, fn); return id }
  return realSetTimeout(fn, delay, ...args)
}
const clearTimer = globalThis.clearTimeout
globalThis.clearTimeout = id => { if (!callbacks.delete(id)) clearTimer(id) }
try {
  const same = createPinia()
  const start = state.calls.length
  const first = mount(same), second = mount(same)
  await tick()
  assert.equal(callbacks.size, 1)
  assert.equal(state.calls.length - start, 2)
  assert.match(first.text(), /90\s*\/\s*888/)
  assert.match(first.text(), /等待自动签到/)
  assert.equal(find(first.root, n => n.props?.role === 'progressbar').props['aria-valuenow'], 10.14)
  currentScore = { ...expanded, checkedIn: true, streak: 4 }
  callbacks.values().next().value()
  callbacks.clear()
  await tick()
  assert.match(second.text(), /已签到/)
  assert.equal(state.calls.length - start, 3)
  pendingRead.block = true
  click(first, '刷新签到状态')
  await tick()
  state.onWrite('POST', '/api/v3/me/parking/collect')
  currentScore = { ...currentScore, gamePoints: 30, points: 105, liveness: 11.82 }
  pendingRead.block = false
  pendingRead.finish(env(expanded))
  await tick()
  assert.match(first.text(), /11\.82%/)
  assert.match(second.text(), /30\s*\/\s*60/)
  assert.equal(state.calls.length - start, 6)
  first.app.unmount()
  second.app.unmount()
  state.onWrite('POST', '/api/v3/articles/41/comments')
  await tick()
  assert.equal(state.calls.length - start, 6)
  const opened = mount(same)
  await tick()
  assert.equal(state.calls.length - start, 7)
  opened.app.unmount()
  opened.store.$dispose()
} finally {
  globalThis.setTimeout = realSetTimeout
  globalThis.clearTimeout = clearTimer
  globalThis.window = focusWindow
}
console.log('PASS 两卡片共用一次自动签到复查、在途旧读取失效、无可见卡片时只清缓存')
