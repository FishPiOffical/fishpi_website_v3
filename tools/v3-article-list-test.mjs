import { listUiImports } from './fixtures/list-ui.mjs'
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';import{createRenderer,createSSRApp,h,ref,reactive,nextTick}from'vue';import{createPinia,defineStore}from'pinia';import{renderToString}from'@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__articleListing={context:1,calls:[],dispatch:null,ssr:false,initial:null}
const http=url(`export const getHomeReadPause=()=>globalThis.__articleListing.pause;export const retryAfterAt=(_,now)=>now+60000;export class ApiError extends Error{constructor(m,status=0,code){super(m);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__articleListing.context}export async function request(path,init){globalThis.__articleListing.calls.push({path,init});return globalThis.__articleListing.dispatch(path,init)}`),{ApiError}=await import(http),content=url(replace(compile(await fs.readFile('src/api/v3-content.ts','utf8')),[['./http',http]])),contentAPI=await import(content),columnsURL=url(replace(compile(await fs.readFile('src/api/v3-public-columns.ts','utf8')),[['./http',http],['./v3-content',content]])),apiURL=url(replace(compile(await fs.readFile('src/api/v3-article-list.ts','utf8')),[['./http',http],['./v3-content',content],['./v3-public-columns',columnsURL]])),api=await import(apiURL)
const auth=defineStore('article-list-auth',()=>({accessToken:ref(null),account:ref(null)}));globalThis.__articleListingAuth=auth
const snapshotsURL = url(compile(await fs.readFile('src/utils/publicSnapshots.ts', 'utf8')))
const authURL=url('export const useAuthStore=globalThis.__articleListingAuth'),feedURL=url(replace(compile((await fs.readFile('src/composables/useArticleListing.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__articleListing.ssr')),[['vue',import.meta.resolve('vue')],['@/api/http',http],['@/api/v3-article-list',apiURL],['@/stores/auth',authURL],['@/utils/publicSnapshots',snapshotsURL]])),route=globalThis.__articleListingRoute=reactive({meta:{list:'recent',title:'最新'},params:{},query:{},path:'/recent'}),routerURL=url(`import{h}from '${import.meta.resolve('vue')}';export function useRoute(){return globalThis.__articleListingRoute};export function useRouter(){return globalThis.__articleListing.router};export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:p.to},slots.default?.())}}`),textURL=url(compile(await fs.readFile('src/utils/text.ts','utf8'))),payloadURL=url('export function consumeArticleListingPayload(){const v=globalThis.__articleListing.initial;globalThis.__articleListing.initial=null;return v}'),stub=url('export default{render(){return null}}'),articleStub=url(`import{h}from '${import.meta.resolve('vue')}';export default{props:['items','empty'],setup(p){return()=>h('ul',p.items.length?p.items.map(a=>h('li',{id:a.oId},a.articleTitle)):p.empty)}}`)
const listingQueryURL = url(compile(await fs.readFile('src/seo/listingQuery.ts','utf8')))
const listingQuery = await import(listingQueryURL)
const pushes = []
state.router = { async push({ path, query }) {
  if (state.rejectPush) return { type: 'aborted' }
  assert.equal(path, route.path)
  pushes.push(query)
  route.query = query
} }
const timeURL = url(compile(await fs.readFile('src/utils/time.ts', 'utf8')))
const avatarURL = url(compile(await fs.readFile('src/utils/avatar.ts', 'utf8')))
const headingDescriptor = parse(await fs.readFile('src/components/articles/ListPageHeading.vue', 'utf8')).descriptor
const headingURL = url(replace(compile(compileScript(headingDescriptor, { id: 'list-heading', inlineTemplate: true }).content), [['vue', import.meta.resolve('vue')]]))
const d=parse(await fs.readFile('src/views/ArticleListView.vue','utf8')).descriptor,Page=(await import(url(replace(compile(compileScript(d,{id:'article-list',inlineTemplate:true}).content),[...(await listUiImports()),['vue',import.meta.resolve('vue')],['vue-router',routerURL],['@/composables/useArticleListing',feedURL],['@/seo/payload',payloadURL],['@/seo/listingQuery',listingQueryURL],['@/composables/usePageSeo',url('export function usePageSeo(){}')],['@/seo/site',url('export const SITE_DEFAULT_DESC="测试"')],['@/utils/text',textURL],['@/utils/avatar',avatarURL],['@/utils/time',timeURL],['@/components/articles/ListPageHeading.vue',headingURL],['@/components/articles/ContentRelationButton.vue',stub],['@/components/articles/ArticleFeed.vue',articleStub],['@/components/SideBar.vue',stub],['@/components/FpLoading.vue',stub]])))).default
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,props:{},children:[],scrollIntoView(){state.scrolls=(state.scrolls||0)+1}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),all=(n,f)=>[...(f(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,f))],tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve();await nextTick()}
const env=data=>({code:0,data}),author={id:'9',userName:'Author',userNickname:'Name',userAvatarURL:''},article=n=>({id:String(n),title:'文章 '+n+' <b>文本</b>',preview:'Preview',tags:'tag',type:0,anonymous:false,author,createdAt:1,viewCount:2,commentCount:0,articleIP:'PRIVATE_CANARY',rewardContentHtml:'PRIVATE_REWARD'}),column=n=>({id:String(n),title:'专栏 '+n+' &lt;b&gt;文本&lt;/b&gt;',coverURL:'https://example.test/cover.png?signature=a%2Bb',articleCount:8,updatedAt:1,chapters:[{id:String(n+100),title:'第八章 &lt;b&gt;',preview:'公开摘要',chapterNo:8,createdAt:1}]}),page=(p=1,total=21,size=20,resource='articles')=>({list:Array.from({length:Math.max(0,Math.min(size,total-(p-1)*size))},(_,i)=>resource==='articles'?article(100+(p-1)*size+i):column(100+(p-1)*size+i)),pagination:{p,size,total,pageCount:Math.ceil(total/size)}})
let fail=false,shrink=false;const dispatch=async path=>{if(fail)throw new ApiError('listing503',503);const u=new URL(path,'https://x'),p=Number(u.searchParams.get('p')||1),size=Number(u.searchParams.get('size')||20);if(u.pathname==='/api/v3/tags')return env({list:[{id:'7',uri:'cpp',title:'C++',iconURL:'',description:'',articleCount:1}],pagination:{p:1,size:50,total:1,pageCount:1}});return env(page(p,shrink?1:size===12?13:21,size,size===12?'columns':'articles'))};state.dispatch=dispatch
function mount(initial=null,query=route.meta.list==='search'?{q:route.query.q}:{}){route.query=query;state.initial=initial;const root={children:[]},app=renderer.createApp(Page),pinia=createPinia();app.use(pinia);app.mount(root);return{root,app,user:auth(pinia),text:()=>text(root)}}
async function click(v,label){const b=find(v.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(b,'Missing '+label+' '+v.text());assert.ok(!b.props.disabled);await b.props.onClick();await tick()}
let result=await api.fetchArticleListing('recent');assert.equal(result.size,20);assert.equal(result.total,21);assert.equal(result.pageCount,2);assert.equal(result.list.length,20);assert.ok(state.calls.at(-1).path.includes('size=20&sort=latest&type=recent'));assert.equal(state.calls.at(-1).init.cache,'no-store');assert.ok(!('articleIP'in result.list[0])&&!('rewardContentHtml'in result.list[0])&&!('articleRewardContent'in result.list[0]));console.log('PASS article listing 1 typed real metadata and projected articles with explicit no-store')
for(const [kind,tail]of [['hot','sort=month-comments&type=recent'],['good','sort=hot&type=recent'],['reply','sort=active&type=recent'],['qna','sort=latest&type=qna'],['perfect','sort=latest&type=perfect']]){await api.fetchArticleListing(kind);assert.ok(state.calls.at(-1).path.endsWith(tail))}await api.fetchArticleListing('search',' x & y ');assert.ok(state.calls.at(-1).path.includes('q=x%20%26%20y'));await assert.rejects(api.fetchArticleListing('search',' '),e=>e.status===422);await assert.rejects(api.fetchArticleListing('search','x'.repeat(101)),e=>e.status===422);console.log('PASS article listing 2 all article sorts/types/search route contract and blank/oversize search rejection')
const before=state.calls.length;await api.fetchArticleListing('tag','C++');assert.equal(state.calls.length,before+2);assert.ok(state.calls.at(-1).path.startsWith('/api/v3/tags/7/articles?'));await api.fetchArticleListing('domain','8');assert.ok(state.calls.at(-1).path.startsWith('/api/v3/domains/8/articles?'));console.log('PASS article listing 3 directory aliases resolve to current IDs and already-decoded route labels are not decoded again')
let scanStart=state.calls.length
await api.fetchArticleListing('tag','announcement')
assert.equal(state.calls.length-scanStart,1)
assert.ok(state.calls.at(-1).path.startsWith('/api/v3/tags/1630398858319/articles?'))
assert.equal(await contentAPI.resolveV3TagId('announcement'),'1630398858319')
assert.equal(state.calls.length-scanStart,1)
state.dispatch=async path=>{
 const p=Number(new URL(path,'https://x').searchParams.get('p'))
 return env({list:p===1?[{id:'98',uri:'early-tag',title:'早期标签'}]:[],pagination:{p,size:50,total:2500,pageCount:50}})
}
scanStart=state.calls.length
assert.deepEqual(await Promise.all([contentAPI.resolveV3TagId('early-tag'),contentAPI.resolveV3TagId('early-tag')]),['98','98'])
assert.equal(await contentAPI.resolveV3TagId('early-tag'),'98')
assert.equal(state.calls.length-scanStart,1)
const eventTag = '年终征文2026'
const scanned = []
state.dispatch = async (path, init) => {
  assert.equal(init.credentials, 'omit')
  const url = new URL(path, 'https://x')
  if (url.pathname === '/api/v3/tags/96/articles') return env(page())
  assert.equal(url.pathname, '/api/v3/tags')
  const p = Number(url.searchParams.get('p'))
  scanned.push(p)
  const list = Array.from({length:50}, (_, i) => {
    const title = 'tag-' + p + '-' + i
    return {id:String(1000 + p * 50 + i), uri:title, title}
  })
  if (p === 6) list[0] = {id:'96', uri:encodeURIComponent(eventTag).toLowerCase(), title:eventTag}
  if (p === 10) list[0] = {id:'97', uri:'later-tag', title:'更晚的标签'}
  return env({list,pagination:{p,size:50,total:2500,pageCount:50}})
}
await api.fetchArticleListing('tag', eventTag, 'recent', 1, 'omit')
assert.equal(await contentAPI.resolveV3TagId(eventTag), '96')
assert.deepEqual(scanned, [1,2,3,4,5,6])
scanned.length = 0
await assert.rejects(contentAPI.resolveV3TagId('unresolved'), e => e.code === 'directory_alias_unresolved')
assert.deepEqual(scanned, [1,2,3,4,5,6,7,8])
scanned.length = 0
globalThis.window = {}
try {
  await assert.rejects(contentAPI.resolveV3TagId('later-tag'), e => e.code === 'directory_alias_unresolved')
  assert.deepEqual(scanned, [1,2,3,4,5,6,7,8])
  scanned.length = 0
  assert.equal(await contentAPI.resolveV3TagId('later-tag'), '97')
  assert.deepEqual(scanned, [9,10])
} finally { delete globalThis.window }
state.dispatch=dispatch
console.log('PASS article listing legacy aliases avoid a catalogue scan for announcement, share early matches and bound unknown lookups')
state.dispatch=async()=>env(page(1,1,30));await assert.rejects(api.fetchArticleListing('recent'),e=>e.status===502);state.dispatch=async()=>env({...page(),list:[article(1),article(1)]});await assert.rejects(api.fetchArticleListing('recent'),e=>e.status===502);state.dispatch=dispatch;await assert.rejects(api.fetchArticleListing('unsupported'),e=>e.status===422);await assert.rejects(api.fetchArticleListing('recent','','recent',42949673),e=>e.status===422);console.log('PASS article listing 4 wrong requested pagination duplicate IDs and invalid targets fail explicitly')
const calls=state.calls.length;result=await api.fetchArticleListing('long');assert.equal(state.calls.length,calls+1);assert.ok(state.calls.at(-1).path.startsWith('/api/v3/columns?'));assert.equal(result.size,12);assert.equal(result.total,13);assert.equal(result.list[0].articleCount,8);assert.equal(result.list[0].chapters[0].chapterNo,8);await api.fetchArticleListing('long','','hot',2);assert.ok(state.calls.at(-1).path.startsWith('/api/v3/columns/hot?p=2&size=12'));console.log('PASS article listing 5 column catalog reads only actual selected 12-item resource and preserves visible chapter counts/numbers')
let v=mount();await tick();assert.match(v.text(),/共 21 篇/);assert.equal(all(v.root,n=>n.tag==='li').length,20);await click(v,'下一页');assert.equal(all(v.root,n=>n.tag==='li').length,1);assert.match(v.text(),/第 2 页 \/ 共 2 页/);assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页').props.disabled);v.app.unmount();console.log('PASS article listing 6 actual page uses server total and short last page instead of item-count guessing')
v=mount();await tick();state.scrolls=0;fail=true;await click(v,'下一页')
assert.equal(state.scrolls,0);assert.match(v.text(),/listing503/)
assert.match(v.text(),/文章 100/);assert.match(v.text(),/共 21 篇/);assert.match(v.text(),/第 1 页 \/ 共 2 页/)
fail=false
const retryButton=()=>find(v.root,n=>n.tag==='button'&&text(n).trim()==='重试第 2 页')
const beforeRetry=retryButton()
const retryResponse=Promise.withResolvers()
state.dispatch=()=>retryResponse.promise
const retrying=click(v,'重试第 2 页')
await tick()
assert.ok(state.calls.at(-1).path.includes('p=2'))
assert.equal(retryButton(),beforeRetry)
assert.equal(beforeRetry.props.disabled,true)
assert.match(v.text(),/listing503/)
assert.match(v.text(),/正在加载第 2 页/)
assert.equal(all(v.root,n=>n.tag==='li').length,20)
assert.equal(state.scrolls,0)
retryResponse.resolve(env(page(2)))
await retrying;await tick()
state.dispatch=dispatch
assert.doesNotMatch(v.text(),/listing503/)
assert.equal(retryButton(),undefined)
assert.match(v.text(),/文章 120/);assert.equal(state.scrolls,1);v.app.unmount()
console.log('PASS article listing 7 failed page keeps old content, metadata and position until exact page retry succeeds')
v=mount();await tick();await click(v,'下一页');shrink=true;await click(v,'刷新列表');assert.match(v.text(),/共 1 篇/);assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='返回第一页'));await click(v,'返回第一页');assert.equal(all(v.root,n=>n.tag==='li').length,1);v.app.unmount();shrink=false;console.log('PASS article listing 8 shrinking visibility produces an explicit return to page one without fabricated results')
let release;v=mount();await tick();state.dispatch=()=>new Promise(r=>release=r);const refreshing=click(v,'刷新列表');await tick();const old=release;state.dispatch=dispatch;route.meta.list='qna';await tick();const stale=page();stale.list[0].title='STALE PRIOR KIND';old(env(stale));await refreshing;assert.ok(!v.text().includes('STALE PRIOR KIND'));assert.ok(state.calls.at(-1).path.endsWith('type=qna'));v.app.unmount();route.meta.list='recent';console.log('PASS article listing 9 switching categories rejects delayed responses from the previous list')
v=mount();await tick();v.user.accessToken='A';v.user.account={oId:'1'};await tick();await click(v,'下一页');v.user.accessToken='B';await tick();assert.ok(state.calls.at(-1).path.includes('p=2'));state.dispatch=()=>new Promise(r=>release=r);const reading=click(v,'刷新列表');await tick();const late=release;state.dispatch=dispatch;state.context++;v.user.accessToken=null;v.user.account=null;await tick();const staleReader=page(2);staleReader.list[0].title='STALE PRIOR READER';late(env(staleReader));await reading;assert.ok(!v.text().includes('STALE PRIOR READER'));assert.ok(state.calls.at(-1).path.includes('p=2'));assert.equal(route.query.p,'2');assert.match(v.text(),/文章 120/);v.app.unmount();console.log('PASS article listing 10 token rotation retains page, logout reloads the URL page and rejects prior-reader completions')
route.meta.list='long';route.path='/column';v=mount();await tick();assert.equal(all(v.root,n=>n.tag==='article').length,12);assert.match(v.text(),/共 13 部/);assert.ok(!v.text().includes('摸鱼派作者'));const cover=find(v.root,n=>n.tag==='img');assert.equal(cover.props.src,'https://example.test/cover.png?signature=a%2Bb');cover.props.onError();await tick();assert.ok(find(v.root,n=>n.props?.class==='cover-placeholder'));await click(v,'下一页');assert.equal(all(v.root,n=>n.tag==='article').length,1);await click(v,'热门作品');assert.ok(state.calls.at(-1).path.startsWith('/api/v3/columns/hot?p=1'));v.app.unmount();console.log('PASS article listing 11 actual column page real pagination/ordering/cover-error placeholder and no invented author')
state.dispatch=async()=>env(page(1,0,12,'columns'));v=mount();await tick();assert.match(v.text(),/共 0 部/);assert.match(v.text(),/本页暂无可见专栏/);assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页').props.disabled);v.app.unmount();state.dispatch=dispatch;route.meta.list='recent';route.path='/recent';console.log('PASS article listing 12 legitimate empty catalog is distinct from error and has no guessed next page')
const initial=await api.fetchArticleListing('recent');let count=state.calls.length;v=mount({...initial,list:initial.list.map(x=>({...x,articleIP:'PRIVATE'}))});await tick();assert.equal(state.calls.length,count);assert.ok(!v.text().includes('PRIVATE'));v.user.accessToken='A';v.user.account={oId:'1'};await tick();assert.equal(state.calls.length,count);v.user.accessToken='rotated';await tick();assert.equal(state.calls.length,count)
assert.match(v.text(), /文章 100/)
v.app.unmount()
v=mount({...initial, expires:Date.now()-1});await tick()
assert.equal(state.calls.length,count+1);assert.equal(state.calls.at(-1).init.credentials,'omit')
v.app.unmount()
route.meta.list='search';route.query={q:'test'}
v=mount();await tick();count=state.calls.length;v.user.accessToken='A';v.user.account={oId:'1'};await tick()
assert.ok(state.calls.length>count);assert.notEqual(state.calls.at(-1).init.credentials,'omit')
v.app.unmount();route.meta.list='recent';route.query={}
console.log('PASS article listing 13 session restoration reuses projected public SSR, expired pages refresh and search follows identity')
state.ssr=true;state.initial=initial;const app=createSSRApp(Page);app.use(createPinia());count=state.calls.length;const html=await renderToString(app);assert.equal(state.calls.length,count);assert.ok(html.includes('文章 100 &lt;b&gt;文本&lt;/b&gt;'));assert.ok(html.includes('共 21 篇'));state.ssr=false;console.log('PASS article listing 14 SSR renders real first-page metadata and escaped content with no current-reader network requests')
state.dispatch=()=>new Promise(r=>release=r);v=mount();await tick();v.app.unmount();release(env(page()));await tick();assert.equal(v.root.children.length,0);state.dispatch=dispatch;console.log('PASS article listing 15 unmount rejects late list results')
const source=await fs.readFile('src/views/ArticleListView.vue','utf8'),entry=await fs.readFile('src/entry-server.ts','utf8');for(const old of ['createSwrLoader','writeCache','fetchHomeColumns','DEFAULT_COLUMN_COVER','groups = new Map','items.length < 20'])assert.ok(!source.includes(old));assert.ok(source.includes('lang="scss"')&&source.includes('class="list-content"')&&!source.includes('class="module"'));assert.ok(entry.includes('articleListing: await publicListing(kind, query)'));console.log('PASS article listing 16 live entry and SSR use real page contracts, no aggregate fallback/cache or nested outer card')

route.meta.list='recent';route.meta.title='最新';route.path='/recent';route.query={};route.params={};fail=false;shrink=false;state.dispatch=dispatch;v=mount();await tick();assert.ok(v.text().includes('文章 100'));state.dispatch=()=>{throw Object.assign(new ApiError('network unavailable',0),{code:'offline'})};await click(v,'刷新列表');assert.match(v.text(),/network unavailable/);assert.ok(v.text().includes('文章 100'));assert.equal(find(v.root,n=>n.props?.['data-public-content']==='ready')!==undefined,true);state.dispatch=()=>{throw new ApiError('permission revoked',403)};await click(v,'重试当前页');assert.ok(!v.text().includes('文章 100'));assert.ok(!find(v.root,n=>n.props?.['data-public-content']==='ready'));v.app.unmount();state.dispatch=dispatch
console.log('PASS article listing network refresh retains mounted public data but current403 clears content and public marker')

const nextButton = v => find(v.root, n => n.tag === 'button' && text(n).trim() === '下一页')
const waitIntent = () => new Promise(resolve => setTimeout(resolve, 180))
v = mount(initial)
await tick()
state.scrolls = 0
count = state.calls.length
state.dispatch = () => new Promise(resolve => { release = resolve })
nextButton(v).props.onPointerenter({pointerType:'mouse'})
await waitIntent()
assert.equal(state.calls.length, count+1)
assert.equal(state.calls.at(-1).init.credentials, 'omit')
assert.match(state.calls.at(-1).path, /p=2/)
assert.equal(state.scrolls, 0)
assert.match(v.text(), /第 1 页 \/ 共 2 页/)
const waiting = click(v, '下一页')
await tick()
assert.equal(state.calls.length, count+1)
assert.equal(state.scrolls, 0)
assert.match(v.text(), /文章 100/)
assert.match(v.text(), /正在加载第 2 页/)
assert.ok(nextButton(v).props.disabled)
release(env(page(2)))
await waiting
await tick()
assert.match(v.text(), /文章 120/)
assert.equal(state.scrolls, 1)
state.dispatch = dispatch
await click(v, '上一页')
assert.match(v.text(), /文章 100/)
await click(v, '下一页')
assert.match(v.text(), /文章 120/)
assert.equal(state.calls.length, count+1)
v.app.unmount()
console.log('PASS article listing 17 hover and navigation share one public request, with SSR and subsequent pages retained in memory')

v=mount(initial);await tick()
count=state.calls.length
nextButton(v).props.onFocus()
nextButton(v).props.onBlur()
await waitIntent()
assert.equal(state.calls.length,count)
const priorConnection=Object.getOwnPropertyDescriptor(navigator,'connection')
Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}})
nextButton(v).props.onFocus()
await waitIntent()
assert.equal(state.calls.length,count)
if(priorConnection) Object.defineProperty(navigator,'connection',priorConnection)
else delete navigator.connection
v.app.unmount()
route.meta.list='search';route.query={q:'test'}
v=mount();await tick();count=state.calls.length
nextButton(v).props.onFocus()
await waitIntent()
assert.equal(state.calls.length,count)
await click(v,'下一页')
assert.equal(state.calls.length,count+1)
assert.notEqual(state.calls.at(-1).init.credentials,'omit')
v.app.unmount();route.meta.list='recent';route.query={}
console.log('PASS article listing 18 transient focus, data saver and search never trigger speculative requests')

const { KeepAlive }=await import('vue')
const visible=ref(true)
const root={children:[]}
const kept=renderer.createApp({setup(){return ()=>h(KeepAlive,null,{default:()=>visible.value?h(Page):null})}})
state.initial=initial
kept.use(createPinia());kept.mount(root);await tick()
v={root,text:()=>text(root)}
state.scrolls=0
state.dispatch=()=>new Promise(resolve=>{release=resolve})
const pendingPage=click(v,'下一页')
await tick()
visible.value=false;await tick()
release(env(page(2)));await pendingPage;await tick()
count=state.calls.length
visible.value=true;await tick()
assert.equal(state.calls.length,count)
assert.equal(state.scrolls,0)
assert.match(v.text(),/文章 100/)
assert.ok(!nextButton(v).props.disabled)
state.dispatch=()=>{throw new ApiError('denied',403)}
await click(v,'下一页')
assert.equal(state.calls.length,count+1)
assert.match(v.text(),/denied/)
assert.doesNotMatch(v.text(),/文章 100/)
state.dispatch=dispatch
await click(v,'返回第一页')
assert.equal(state.calls.length,count+2)
assert.match(v.text(),/文章 100/)
kept.unmount()
console.log('PASS article listing 19 back restores confirmed page without scroll or late writes, permission changes clear all pages')

const originalNow = Date.now
let now = originalNow()
Date.now = () => now
try {
  v = mount({...initial, expires:now+100})
  await tick()
  state.dispatch = async () => env(page(1))
  await click(v, '下一页')
  assert.match(v.text(), /响应格式不正确/)
  assert.match(v.text(), /文章 100/)
  assert.match(v.text(), /第 1 页 \/ 共 2 页/)
  state.dispatch = dispatch
  await click(v, '重试第 2 页')
  count = state.calls.length
  now += 101
  await click(v, '上一页')
  assert.equal(state.calls.length, count+1)
  assert.match(state.calls.at(-1).path, /p=1/)
  assert.match(v.text(), /文章 100/)
  v.app.unmount()
} finally {
  Date.now = originalNow
  state.dispatch = dispatch
}
console.log('PASS article listing 20 mismatched response cannot replace visible page, SSR expiry is never extended')

for (const invalid of [undefined, null, '', '0', '01', '-2', '2.5', '2e1', ' 2', '2 ', ['2'], ['1', '2'], '42949673', '9'.repeat(100)]) {
  assert.equal(listingQuery.listingPage(invalid), 1)
}
assert.equal(listingQuery.listingPage('42949672'), 42949672)
assert.equal(listingQuery.listingOrder('long', ['hot', 'hot']), 'recent')
assert.equal(listingQuery.listingOrder('recent', 'hot'), 'recent')
const secondPage = await api.fetchArticleListing('recent', '', 'recent', 2)
count = state.calls.length
v = mount(secondPage, { p: '2', source: 'shared' })
await tick()
assert.equal(state.calls.length, count)
assert.match(v.text(), /文章 120/)
await click(v, '上一页')
assert.deepEqual(route.query, { source: 'shared' })
assert.match(v.text(), /文章 100/)
await click(v, '下一页')
assert.deepEqual(route.query, { p: '2', source: 'shared' })
assert.equal(state.calls.length, count + 1)
const visits = pushes.length
state.scrolls = 0
route.query = { source: 'shared' }
await tick()
assert.match(v.text(), /文章 100/)
route.query = { p: '2', source: 'shared' }
await tick()
assert.match(v.text(), /文章 120/)
assert.equal(pushes.length, visits)
assert.equal(state.calls.length, count + 1)
assert.equal(state.scrolls, 0, 'history scroll belongs to the router')
v.app.unmount()
console.log('PASS article listing 21 a shared non-first SSR page hydrates without a fetch, round trips through history and keeps unrelated query keys')

v = mount(initial, { p: '2' })
await tick()
assert.match(v.text(), /文章 120/)
assert.match(state.calls.at(-1).path, /p=2/)
fail = true
await click(v, '上一页')
assert.deepEqual(route.query, { p: '2' })
assert.match(v.text(), /文章 120/)
fail = false
state.rejectPush = true
await click(v, '重试第 1 页')
assert.match(v.text(), /切换页码失败/)
assert.deepEqual(route.query, { p: '2' })
assert.match(v.text(), /文章 120/)
state.rejectPush = false
await click(v, '重试第 1 页')
assert.deepEqual(route.query, {})
assert.match(v.text(), /文章 100/)
assert.equal(pushes.length, visits + 1)
v.app.unmount()
console.log('PASS article listing 22 payload mismatch, upstream failures and rejected navigations never replace the confirmed page or its address')

route.meta.list = 'search'
route.path = '/search'
v = mount(null, { q: 'C++ & fish', p: '2' })
await tick()
assert.match(state.calls.at(-1).path, /p=2/)
assert.match(state.calls.at(-1).path, /q=C%2B%2B%20%26%20fish/)
await click(v, '上一页')
assert.deepEqual(route.query, { q: 'C++ & fish' })
v.app.unmount()
route.meta.list = 'long'
route.path = '/column'
v = mount(null, { order: 'hot', p: '2' })
await tick()
assert.match(state.calls.at(-1).path, /columns\/hot\?p=2/)
count = state.calls.length
await click(v, '最近更新')
assert.deepEqual(route.query, {})
assert.match(state.calls.at(-1).path, /columns\?p=1/)
assert.equal(state.calls.length, count + 1)
route.query = { order: 'hot', p: '2' }
await tick()
assert.match(state.calls.at(-1).path, /columns\/hot\?p=2/)
assert.equal(state.calls.length, count + 2)
v.app.unmount()
console.log('PASS article listing 23 search preserves the real keyword and columns restore their order and page together')

{
  const { useArticleListing } = await import(feedURL)
  const originalConnection = Object.getOwnPropertyDescriptor(navigator, 'connection')
  const originalOnline = Object.getOwnPropertyDescriptor(navigator, 'onLine')
  const connection = { saveData: false, effectiveType: '4g' }
  Object.defineProperty(navigator, 'connection', { configurable: true, value: connection })
  Object.defineProperty(navigator, 'onLine', { configurable: true, writable: true, value: true })
  const win = globalThis.window = Object.assign(new EventTarget(), { scrollY: 0, innerHeight: 800 })
  globalThis.document = { hidden: false }
  let observer
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; observer = this }
    observe() { this.active = true }
    disconnect() { this.active = false }
    near(value) { this.callback([{ isIntersecting: value }]) }
  }
  const scroll = y => { win.scrollY = y; win.dispatchEvent(new Event('scroll')) }
  async function listing(seed = initial) {
    const panel = ref(null), active = ref(true)
    win.scrollY = 0
    const app = renderer.createApp({
      setup() {
        return useArticleListing(ref(seed.kind), ref(''), ref(seed.order), seed, active, ref(1), async () => {}, panel)
      },
      render() { return h('div') },
    })
    app.use(createPinia())
    const vm = app.mount({ children: [] })
    panel.value = { querySelector: () => ({}) }
    await tick()
    assert.ok(observer.active)
    return { vm, active, app }
  }
  let fixture = await listing(await api.fetchArticleListing('long', '', 'hot'))
  observer.near(true)
  scroll(500)
  await waitIntent()
  const columnRequest = state.calls.at(-1)
  assert.equal(columnRequest.path, '/api/v3/columns/hot?p=2&size=12')
  assert.equal(columnRequest.init.priority, 'low')
  assert.equal(columnRequest.init.credentials, 'omit')
  assert.equal(columnRequest.init.__backgroundReport, true)
  assert.ok(columnRequest.init.signal instanceof AbortSignal)
  const columnCount = state.calls.length
  await fixture.vm.read(2, true)
  assert.equal(fixture.vm.p, 2)
  assert.equal(state.calls.length, columnCount)
  fixture.app.unmount()
  console.log('PASS article listing column shelf uses the same low priority and adopts the matching order')

  fixture = await listing()
  const prior = state.calls.length
  observer.near(true)
  scroll(80)
  await waitIntent()
  scroll(450)
  scroll(200)
  await waitIntent()
  scroll(500)
  observer.near(false)
  await waitIntent()
  assert.equal(state.calls.length, prior, 'short visits and reversing direction must not prefetch')
  observer.near(true)
  connection.saveData = true
  await waitIntent()
  connection.saveData = false
  connection.effectiveType = '2g'
  scroll(600)
  await waitIntent()
  connection.effectiveType = '4g'
  document.hidden = true
  scroll(650)
  await waitIntent()
  document.hidden = false
  navigator.onLine = false
  scroll(660)
  await waitIntent()
  navigator.onLine = true
  state.pause = { until: Date.now() + 5000 }
  scroll(670)
  await waitIntent()
  assert.equal(state.calls.length, prior)
  state.pause = null
  state.dispatch = () => new Promise(resolve => { release = resolve })
  scroll(700)
  await waitIntent()
  assert.equal(state.calls.length, prior + 1)
  const { init } = state.calls.at(-1)
  assert.equal(init.credentials, 'omit')
  assert.equal(init.priority, 'low')
  assert.equal(init.__backgroundReport, true)
  assert.equal(observer.active, false)
  const adopted = fixture.vm.read(2, true)
  assert.equal(fixture.vm.p, 1)
  assert.equal(init.signal.aborted, false)
  assert.equal(state.calls.length, prior + 1)
  release(env(page(2)))
  await adopted
  assert.equal(fixture.vm.p, 2)
  fixture.app.unmount()
  console.log('PASS article listing 24 scroll direction, proximity, network budget and in-flight handoff for touch readers')

  fixture = await listing()
  observer.near(true)
  scroll(500)
  await waitIntent()
  const speculative = state.calls.at(-1)
  assert.equal(state.calls.length, prior + 2)
  fixture.active.value = false
  assert.equal(speculative.init.signal.aborted, true)
  release(env(page(2)))
  await tick()
  assert.equal(fixture.vm.p, 1)
  fixture.app.unmount()
  fixture = await listing()
  state.dispatch = async () => { throw new ApiError('limited', 429) }
  observer.near(true)
  scroll(400)
  await waitIntent()
  assert.equal(fixture.vm.error, '')
  assert.equal(state.calls.length, prior + 3)
  fixture.vm.prefetch(2)
  await waitIntent()
  assert.equal(state.calls.length, prior + 3)
  fixture.app.unmount()
  state.dispatch = dispatch
  if (originalConnection) Object.defineProperty(navigator, 'connection', originalConnection)
  else delete navigator.connection
  if (originalOnline) Object.defineProperty(navigator, 'onLine', originalOnline)
  else delete navigator.onLine
  delete globalThis.window
  delete globalThis.document
  delete globalThis.IntersectionObserver
  console.log('PASS article listing 25 leaving aborts unused work and a speculative 429 triggers quiet cooldown')
}
