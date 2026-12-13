import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import {parse,compileScript} from '@vue/compiler-sfc'
import {createRenderer,createSSRApp,h,ref,reactive,nextTick} from 'vue'
import {createPinia,defineStore} from 'pinia'
import {renderToString} from '@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
globalThis.Document=class{};globalThis.ShadowRoot=class{}
const state=globalThis.__rankings={context:1,calls:[],dispatch:null,ssr:false,initial:null}
const http=url(`export class ApiError extends Error{constructor(m,status=0){super(m);this.status=status}}export function getAuthContextVersion(){return globalThis.__rankings.context}export async function request(path,init){globalThis.__rankings.calls.push({path,init});return globalThis.__rankings.dispatch(path,init)}`),{ApiError}=await import(http)
const petsURL=url(replace(compile(await fs.readFile('src/api/v3-pets.ts','utf8')),[['./http',http]]))
const contentURL=url(replace(compile(await fs.readFile('src/api/v3-content.ts','utf8')),[['./http',http]])),usersURL=url(replace(compile(await fs.readFile('src/api/v3-user-relations.ts','utf8')),[['./http',http]])),apiURL=url(replace(compile(await fs.readFile('src/api/v3-rankings.ts','utf8')),[['./http',http],['./v3-content',contentURL],['./v3-user-relations',usersURL],['./v3-pets',petsURL]])),api=await import(apiURL)
const auth=defineStore('ranking-auth',()=>({accessToken:ref(null),account:ref(null)}));globalThis.__rankingAuth=auth
const avatarURL=url(compile(await fs.readFile('src/utils/avatar.ts','utf8'))),snapshotsURL=url(compile(await fs.readFile('src/utils/publicSnapshots.ts','utf8')))
const feedURL=url(replace(compile((await fs.readFile('src/composables/useRankingBoard.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__rankings.ssr')),[['vue',import.meta.resolve('vue')],['@/api/http',http],['@/api/v3-rankings',apiURL],['@/utils/publicSnapshots',snapshotsURL],['@/stores/auth',url('export const useAuthStore=globalThis.__rankingAuth')]]))
const route=globalThis.__rankingRoute=reactive({path:'/top/checkin'}),routerURL=url(`import{h}from '${import.meta.resolve('vue')}';export function useRoute(){return globalThis.__rankingRoute};export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:p.to},slots.default?.())}}`),vipURL=url(`import{h}from '${import.meta.resolve('vue')}';export default{props:['text'],setup:p=>()=>h('span',p.text)}`),stub=url('export default{render(){return null}}')
let boardURL=stub
const petMediaURL=url(compile(await fs.readFile('src/components/pets/animations.ts','utf8')))
async function component(path){const d=parse(await fs.readFile(path,'utf8')).descriptor;return(await import(url(replace(compile(compileScript(d,{id:path,inlineTemplate:true}).content),[['vue',import.meta.resolve('vue')],['vue-router',routerURL],['@/utils/avatar',avatarURL],['@/components/pets/animations',petMediaURL],['@/api/v3-rankings',apiURL],['@/composables/useRankingBoard',feedURL],['@/components/RankingBoard.vue',boardURL],['@/components/user/VipNickname.vue',vipURL],['@/components/profession/ProfessionRanking.vue',stub],['@/components/ParkingRanking.vue',url("export default{render(){return '停车周榜夹具'}}")],['@/composables/usePageSeo',url('export function usePageSeo(){}')],['@/seo/payload',url('export function consumeRankingPayload(){return globalThis.__rankings.initial}')]])))).default}
const Board=await component('src/components/RankingBoard.vue');globalThis.__RankingBoard=Board;boardURL=url('export default globalThis.__RankingBoard');const Page=await component('src/views/TopView.vue')
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,tagName:tag.toUpperCase(),props:{},children:[],value:'',get options(){return this.children.filter(c=>c.tag==='option')},multiple:false,addEventListener(){},removeEventListener(){},getRootNode(){return{activeElement:null}}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),all=(n,f)=>[...(f(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,f))],tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve();await nextTick()}
const user={id:'1',userName:'rank_user',userNickname:'literal <b>name</b>',userAvatarURL:''}
function data(type='checkin',sub=api.rankingSubType(type),p=1,size=20,total=21){const fields=api.rankingMetricFields(type,sub),primary=type==='evolve'?sub:fields[0];return{type,subType:sub,list:Array.from({length:Math.max(0,Math.min(size,total-(p-1)*size))},(_,i)=>{const rank=(p-1)*size+i+1,metrics=Object.fromEntries(fields.map(key=>[key,['ancestry','gongfa'].includes(key)?'literal <b>text</b>':key==='amount'?123.45:rank]));return{rank,score:metrics[primary],metrics,...(type==='pets'?{pet:{id:String(rank),name:'摸摸獭',speciesId:'momota',level:metrics.level,experience:metrics.experience}}:{}),...(type==='links'?{link:{id:String(rank),title:'link <b>title</b>',url:'https://example.test/path?q=1'}}:{user:{...user,id:String(rank),userName:'rank_'+rank}})}}),pagination:{p,size,total,pageCount:Math.ceil(total/size)},...(type==='donate'?{summary:{amount:456.78,supportedDays:1.25}}:{})}}
const env=data=>({code:0,data}),dispatch=async path=>{const u=new URL(path,'https://local'),type=u.pathname.split('/').at(-1),p=Number(u.searchParams.get('p')),size=Number(u.searchParams.get('size')),sub=u.searchParams.get('subType')??api.rankingSubType(type);return env(data(type,sub,p,size))};state.dispatch=dispatch
function mount(type='checkin',props={},pinia=createPinia(),page=false){const root={children:[]},app=renderer.createApp({setup(){return()=>h(page?Page:Board,{type,...props})}});app.use(pinia);app.mount(root);return{app,root,user:auth(pinia),text:()=>text(root)}}
const click=(v,label)=>{const b=find(v.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(b,'Missing '+label+' '+v.text());assert.ok(!b.props.disabled);return b.props.onClick()}
for(const type of Object.keys(api.rankingTitles)){for(const sub of type==='evolve'?['achievement','know','reset','days']:type==='xiaoice'?['0','1','2','3']:['']){const page=await api.fetchRanking(type,1,sub);assert.equal(page.type,type);assert.equal(page.subType,sub);assert.equal(page.list.length,20);assert.equal(page.total,21)}}assert.equal(state.calls[0].path,'/api/v3/rankings/checkin?p=1&size=20');assert.ok(state.calls.some(c=>c.path==='/api/v3/rankings/evolve?p=1&size=20&subType=days'));assert.ok(state.calls.every(c=>c.init.cache==='no-store'&&!c.path.includes('apiKey')))
console.log('PASS rankings 1 all ranking types and all game subtypes use exact v3 endpoint and snapshot pagination')
for(const [type,p,sub,size]of [['bad',1],['toString',1],['online',0],['online',1,'bad'],['evolve',1,'all'],['xiaoice',1,'4'],['checkin',1,'',51],['online',1.5],['online',1,'',0]])await assert.rejects(api.fetchRanking(type,p,sub,size),e=>e.status===422)
console.log('PASS rankings 2 closed types/subtypes and bounded integer paging')
let row=data();row.list[0].user.userPhone='SECRET';row.list[0].metrics.secret='SECRET';row.list[0].user.userAvatarURL='javascript:alert(1)';let decoded=api.decodeRanking(row,'checkin');assert.ok(!JSON.stringify(decoded).includes('SECRET'));assert.equal(decoded.list[0].user.userAvatarURL,'');for(const edit of [d=>d.type='online',d=>d.subType='bad',d=>d.list[0].rank=2,d=>d.list[0].score=999,d=>d.list[0].metrics.streak='1',d=>d.pagination.pageCount=1,d=>d.list=[],d=>delete d.list[0].user]){const d=data();edit(d);assert.throws(()=>api.decodeRanking(d,'checkin'),e=>e.status===502)}
console.log('PASS rankings 3 whitelist, metric/score agreement, dense continuous ranks and malformed snapshots reject')
row=data('balance');row.list[0].score=row.list[0].metrics.points=-5;assert.equal(api.decodeRanking(row,'balance').list[0].score,-5);row.list[0].score=row.list[0].metrics.points=Number.MAX_SAFE_INTEGER+1;assert.throws(()=>api.decodeRanking(row,'balance'));row=data('donate');assert.equal(api.decodeRanking(row,'donate').summary.amount,456.78);assert.equal(api.decodeRanking(row,'donate').list[0].score,123.45);delete row.summary;assert.throws(()=>api.decodeRanking(row,'donate'))
console.log('PASS rankings 4 genuine signed legacy scores and decimal donation amounts preserved, missing totals not invented')
row=data('links');row.list[0].link.url='javascript:alert(1)';assert.equal(api.decodeRanking(row,'links').list[0].link.url,'');for(const value of ['//evil.test','https://u:p@example.test','/\\evil.test','https://example.test/\n']){row.list[0].link.url=value;assert.equal(api.decodeRanking(row,'links').list[0].link.url,'')}row.list[0].link.url='/article/1';assert.equal(api.decodeRanking(row,'links').list[0].link.url,'/article/1');row.list[0].link.id='1\n';assert.throws(()=>api.decodeRanking(row,'links'))
console.log('PASS rankings 5 links project only safe navigation and reject nonnumeric identities')
let v=mount();await tick();assert.match(v.text(),/本次榜单共\s*21/);assert.match(v.text(),/literal <b>name<\/b>/);assert.equal(all(v.root,n=>n.tag==='li').length,20);assert.ok(!find(v.root,n=>n.props?.innerHTML));await click(v,'下一页榜单');await tick();assert.match(v.text(),/第\s*2\s*页/);assert.equal(all(v.root,n=>n.tag==='li').length,1);assert.equal(text(find(v.root,n=>n.props?.class==='ranking-number')).trim(),'21');assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页榜单').props.disabled);v.app.unmount()
console.log('PASS rankings 6 actual board displays public users and server rank21 on true final page')
v=mount();await tick();state.dispatch=async()=>{throw new ApiError('ranking503',503)};await click(v,'下一页榜单');await tick();assert.match(v.text(),/ranking503/);assert.equal(all(v.root,n=>n.tag==='li').length,0);state.dispatch=dispatch;await click(v,'重试榜单');await tick();assert.ok(state.calls.at(-1).path.includes('p=2'));assert.equal(all(v.root,n=>n.tag==='li').length,1);v.app.unmount()
console.log('PASS rankings 7 failed page clears stale users/count and retry preserves original page')
v=mount('evolve');await tick();await click(v,'下一页榜单');await tick();find(v.root,n=>n.tag==='select').props['onUpdate:modelValue']('days');await tick();assert.ok(state.calls.at(-1).path.endsWith('p=1&size=20&subType=days'));assert.equal(all(v.root,n=>n.tag==='li').length,20);v.app.unmount();v=mount('xiaoice');await tick();assert.match(v.text(),/出身/);assert.match(v.text(),/literal <b>text<\/b>/);find(v.root,n=>n.tag==='select').props['onUpdate:modelValue']('2');await tick();assert.match(v.text(),/历练次数/);assert.ok(!v.text().includes('literal <b>text'));v.app.unmount()
console.log('PASS rankings 8 actual Evolve/Xiaoice subtype selection resets page and uses exact named public metrics')
let release;v=mount('evolve');await tick();state.dispatch=()=>new Promise(r=>release=r);const slow=click(v,'刷新榜单');await tick();const late=release;state.dispatch=dispatch;find(v.root,n=>n.tag==='select').props['onUpdate:modelValue']('know');await tick();const old=data('evolve');old.list[0].user.userNickname='STALE SUBTYPE';late(env(old));await slow;assert.ok(!v.text().includes('STALE SUBTYPE'));assert.match(v.text(),/当前知识/);v.app.unmount()
console.log('PASS rankings 9 late prior subtype result cannot replace current board')
v=mount();await tick();await click(v,'下一页榜单');await tick();v.user.accessToken='A';v.user.account={oId:'1'};await tick();assert.ok(state.calls.at(-1).path.includes('p=1&'));await click(v,'下一页榜单');await tick();v.user.accessToken='B';await tick();assert.ok(state.calls.at(-1).path.includes('p=2&'));state.dispatch=()=>new Promise(r=>release=r);const reading=click(v,'刷新榜单');await tick();const personal=release;state.dispatch=dispatch;state.context++;v.user.accessToken=null;v.user.account=null;await tick();const stale=data('checkin','',2);stale.list[0].user.userNickname='STALE OWNER';personal(env(stale));await reading;assert.ok(!v.text().includes('STALE OWNER'));assert.ok(state.calls.at(-1).path.includes('p=1&'));v.app.unmount()
console.log('PASS rankings 10 login/logout clears old pages, same-owner token rotation retains page and stale responses are isolated')
v=mount('donate');await tick();assert.match(v.text(),/456.78/);assert.match(v.text(),/1.25/);assert.match(v.text(),/赞助次数/);v.app.unmount();v=mount('links');await tick();assert.ok(find(v.root,n=>n.tag==='a'&&n.props.href==='https://example.test/path?q=1'&&n.props.rel==='noopener noreferrer'));v.app.unmount()
console.log('PASS rankings 11 donation summary and safe link board render current contract fields')
v=mount('online',{compact:true});await tick();assert.equal(all(v.root,n=>n.tag==='li').length,8);assert.ok(state.calls.at(-1).path.endsWith('p=1&size=8'));assert.match(v.text(),/预览前8条/);assert.match(v.text(),/分钟/);assert.ok(!find(v.root,n=>n.tag==='button'&&text(n).includes('下一页')));v.app.unmount()
console.log('PASS rankings 12 compact home preview requests eight real rows without fake full-board paging')
for (const [type, scores, expected, title] of [
  ['checkin', [1931,1851,731,730,365,364,1,0], ['5年 106天','5年 26天','2年 1天','2年','1年','364天','1天','0天'], '连续签到 1,931 天'],
  ['online', [1510007,525600,1500,1440,61,60,59,0], ['2年 318天','1年','1天 1小时','1天','1小时 1分','1小时','59分钟','0分钟'], '累计在线 1,510,007 分钟'],
]) {
  const raw = data(type, '', 1, 8)
  raw.list.forEach((entry, i) => {
    entry.score = scores[i]
    entry.metrics[type === 'checkin' ? 'streak' : 'minutes'] = scores[i]
  })
  const initial = api.decodeRanking(raw, type, '', 1, 8)
  v = mount(type, { compact: true, initial, initialExpires: Date.now() + 60_000 })
  await tick()
  const badges = all(v.root, n => n.props?.class === 'ranking-score')
  assert.deepEqual(badges.map(n => text(n).trim()), expected)
  assert.equal(badges[0].props.title, title)
  assert.match(find(v.root, n => n.tag === 'ol').props.class, /\bpodium\b/)
  assert.deepEqual(all(v.root, n => n.tag === 'a').map(n => n.props.href), scores.map((_, i) => '/member/rank_' + (i + 1)))
  assert.deepEqual(all(v.root, n => n.props?.class?.split(' ').includes('medal')).map(n => text(n).trim()), ['1','2','3'])
  v.app.unmount()
}
console.log('PASS compact rankings show duration units, exact totals and medals only for the first three ranks')
for (const total of [1, 2]) {
  const initial = api.decodeRanking(data('checkin', '', 1, 8, total), 'checkin', '', 1, 8)
  v = mount('checkin', { compact: true, initial, initialExpires: Date.now() + 60_000 })
  await tick()
  assert.doesNotMatch(find(v.root, n => n.tag === 'ol').props.class, /\bpodium\b/)
  assert.equal(all(v.root, n => n.tag === 'li').length, total)
  v.app.unmount()
}
console.log('PASS podium preserves ranking and profile link order, shorter boards keep only the available rows')
const compactInitial=api.decodeRanking(data('online','',1,8),'online', '',1,8)
let compactReads=state.calls.length
v=mount('online',{compact:true,initial:compactInitial,initialExpires:Date.now()+60_000})
await tick()
v.user.accessToken='A';v.user.account={oId:'1'}
await tick()
assert.equal(state.calls.length,compactReads)
v.app.unmount()
v=mount('online',{compact:true,initial:compactInitial,initialExpires:Date.now()-1})
await tick()
assert.equal(state.calls.length,compactReads+1)
assert.equal(state.calls.at(-1).init.credentials,'omit')
v.app.unmount()
console.log('PASS compact ranking reuses fresh SSR data through login and revalidates an expired snapshot once')

const initial=api.decodeRanking(data(),'checkin');state.ssr=true;const app=createSSRApp({render:()=>h(Board,{type:'checkin',initial})});app.use(createPinia());let before=state.calls.length;let html=await renderToString(app);assert.equal(state.calls.length,before);assert.match(html,/literal &lt;b&gt;name/);assert.match(html,/本次榜单共 21/);state.ssr=false;before=state.calls.length;v=mount('checkin',{initial});await tick();assert.equal(state.calls.length,before);v.app.unmount();before=state.calls.length;v=mount('online',{initial});await tick();assert.equal(state.calls.length,before+1);v.app.unmount()
console.log('PASS rankings 13 projected flat SSR page validated and reused only for matching type/size; mismatched data requires HTTP')
route.path='/top/checkin';state.initial=initial;before=state.calls.length;v=mount('checkin',{},createPinia(),true);await tick();assert.equal(state.calls.length,before);route.path='/top/online';await tick();assert.equal(state.calls.at(-1).path,'/api/v3/rankings/online?p=1&size=20');before=state.calls.length;route.path='/top/checkin';await tick();assert.equal(state.calls.length,before+1);assert.equal(state.calls.at(-1).path,'/api/v3/rankings/checkin?p=1&size=20');v.app.unmount();state.initial=null
console.log('PASS rankings 14 full TopView remounts board per route and never reuses the initial SSR page after navigating back')
route.path='/top';before=state.calls.length;v=mount('checkin',{},createPinia(),true);await tick();assert.equal(state.calls.length,before);assert.ok(find(v.root,n=>n.tag==='a'&&n.props.href==='/top/links'));assert.match(v.text(),/全部榜单/);assert.ok(find(v.root,n=>n.tag==='a'&&n.props.href==='/top/parking'));v.app.unmount();route.path='/top/profession';before=state.calls.length;v=mount('checkin',{},createPinia(),true);await tick();assert.equal(state.calls.length,before);v.app.unmount();route.path='/top/checkin'
route.path='/top/parking'
before=state.calls.length
v=mount('checkin',{},createPinia(),true)
await tick()
assert.match(v.text(),/停车周榜夹具/)
assert.equal(state.calls.length,before)
v.app.unmount()
route.path='/top/checkin'
console.log('PASS rankings 15 catalogue, profession and parking routes do not fetch unrelated legacy boards')
state.dispatch=async path=>{const u=new URL(path,'https://x');return env(data(u.pathname.split('/').at(-1),undefined,Number(u.searchParams.get('p')),Number(u.searchParams.get('size')),0))};v=mount();await tick();assert.match(v.text(),/本页暂无排名/);assert.match(v.text(),/共\s*0\s*条/);v.app.unmount();state.dispatch=dispatch
const [home,facade,server,routes]=await Promise.all(['src/views/HomeView.vue','src/api/fishpi.ts','src/entry-server.ts','src/router/index.ts'].map(p=>fs.readFile(p,'utf8')));assert.ok(home.includes('<RankingBoard type="checkin"')&&home.includes('<RankingBoard type="online"')&&!home.includes('fetchCheckinRank')&&!home.includes('safe(fetchOnlineRank'));assert.ok(!facade.includes('/api/top/')&&!facade.includes('mockCheckin')&&!facade.includes('mockOnline'));assert.ok(server.includes("fetchRanking('checkin', 1, undefined, 8, 'omit')")&&server.includes('rankingPage: await readPublicOverview'));assert.ok(routes.includes("path: '/top/links'"))
console.log('PASS rankings 16 real empty snapshot, actual home/SSR/full-route wiring and old mock/error-swallowing wrappers removed')

row=data('pets');assert.equal(api.decodeRanking(row,'pets').list[0].pet.speciesId,'momota')
row.list[0].pet.experience++
assert.throws(()=>api.decodeRanking(row,'pets'))
v=mount('pets');await tick();assert.match(v.text(),/摸摸獭/);assert.match(v.text(),/等级/);assert.match(v.text(),/经验/)
assert.ok(find(v.root,n=>n.tag==='a'&&n.props.href?.name==='ranked-pet-profile'&&n.props.href.params.petId==='1'))
v.app.unmount()
console.log('PASS pets ranking shows pet profile links and validates level and experience')

const archivedPet = {id:'80',name:'荷小豚',speciesId:'hexiaotun',level:5,experience:400,archived:true,user,
  learning:[{id:'knowledge',name:'知识',level:3}],career:[{id:'library-assistant',name:'图书助理',level:2}]}
state.dispatch=async path=>env(path.includes('/chat/messages/') ? {...archivedPet,state:'course'} : archivedPet)
const signal=new AbortController().signal
const archivedById=await api.fetchRankedPet('80',signal)
const archivedByChat=await api.fetchChatPetProfile('100',signal)
assert.equal(archivedById.archived,true)
assert.equal(archivedByChat.archived,true)
assert.equal(archivedByChat.state,'course')
assert.deepEqual(archivedByChat.learning,archivedById.learning)
assert.deepEqual(archivedByChat.career,archivedById.career)
state.dispatch=async()=>env({...archivedPet,archived:undefined})
assert.equal((await api.fetchRankedPet('80',signal)).archived,false)
state.dispatch=dispatch
console.log('PASS archived pet profiles preserve the original learning and career levels from both entries')
