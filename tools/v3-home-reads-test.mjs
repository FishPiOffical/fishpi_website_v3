import { JSDOM } from 'jsdom'
import { mock } from 'node:test'
import { articlePinFixtureImports } from './helpers/article-pin-fixture.mjs'
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of [...articlePinFixtureImports, ...pairs])s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__homeReads={context:1,calls:[],dispatch:null,ssr:false,initial:null,chatConnects:0,chatOwners:[],sends:[]}
globalThis.Document=class{};globalThis.ShadowRoot=class{}
// 首页复用真实聊天预览；仅模板解析交给 DOM，页面仍由下方自定义 renderer 驱动。
const previewDocument = new JSDOM('<!doctype html><html><body></body></html>').window.document
globalThis.document={getElementById(){return null},createElement(tag){return previewDocument.createElement(tag)},activeElement:null,visibilityState:'hidden'}
const{createRenderer,createSSRApp,h,ref,reactive,computed,nextTick}=await import('vue'),{createPinia,defineStore}=await import('pinia'),{renderToString}=await import('@vue/server-renderer')
const http=url(`export class ApiError extends Error{constructor(m,status=0){super(m);this.status=status}}export function getHomeReadPause(){return globalThis.__homeReads.pause ?? null}
export function resumeHomeReads(online){
  const state = globalThis.__homeReads
  if (!state.pause || (Date.now() < state.pause.until && (!online || state.pause.rateLimited))) return false
  state.pause = null
  window.dispatchEvent(new Event('fp:home-reads-paused'))
  window.dispatchEvent(new Event('fp:home-reads-resumed'))
  return true
} export function getAuthContextVersion(){return globalThis.__homeReads.context}export async function request(path,init){globalThis.__homeReads.calls.push({path,init});return globalThis.__homeReads.dispatch(path,init)}`),{ApiError}=await import(http),content=url(replace(compile(await fs.readFile('src/api/v3-content.ts','utf8')),[['./http',http]])),columnsURL=url(replace(compile(await fs.readFile('src/api/v3-public-columns.ts','utf8')),[['./http',http],['./v3-content',content]])),listingURL=url(replace(compile(await fs.readFile('src/api/v3-article-list.ts','utf8')),[['./http',http],['./v3-content',content],['./v3-public-columns',columnsURL]])),apiURL=url(replace(compile(await fs.readFile('src/api/v3-home-reads.ts','utf8')),[['./http',http],['./v3-content',content],['./v3-public-columns',columnsURL],['./v3-article-list',listingURL]])),api=await import(apiURL)
const auth=defineStore('home-resource-auth',()=>{const accessToken=ref(null),account=ref(null);return{accessToken,account,isLoggedIn:computed(()=>!!accessToken.value&&!!account.value)}});globalThis.__homeReadsAuth=auth
const chat=defineStore('home-resource-chat',()=>({previewMessages:ref([]),onlineTotal:ref(null),discuss:ref(''),error:ref(''),loading:ref(false),floatingChatroomOpen:ref(false),connect:async()=>state.chatConnects++,disconnect(){},acquire(owner,eventsOnly=false){state.chatOwners.push([owner,eventsOnly])},release(owner){state.chatOwners.push([owner,'released'])},refreshMessages:async()=>{},send:async(content)=>{state.sends.push(content);return true}})),publication=defineStore('home-resource-publication',()=>({pending:ref(null)})),layout=defineStore('home-resource-layout',()=>({editing:ref(false),resetPositions(){},visibleRows:ref([{key:'top',columns:'1fr 1fr 1fr',cells:[{key:'a',modules:[{id:'recentA'}]},{key:'b',modules:[{id:'recentB'}]},{key:'r',modules:[{id:'contests'},{id:'rank'}]}]},{key:'long',columns:'1fr',cells:[{key:'l',modules:[{id:'long'}]}]},{key:'bottom',columns:'1fr 1fr 1fr',cells:[{key:'c',modules:[{id:'chat'}]},{key:'h',modules:[{id:'hotQna'}]},{key:'community',modules:[{id:'community'}]}]}])}));globalThis.__homeReadsChat=chat;globalThis.__homeReadsPublication=publication;globalThis.__homeReadsLayout=layout
const authURL=url('export const useAuthStore=globalThis.__homeReadsAuth'),feedURL=url(replace(compile((await fs.readFile('src/composables/useHomeRead.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__homeReads.ssr')),[['vue',import.meta.resolve('vue')],['@/api/http',http],['@/api/v3-home-reads',apiURL],['@/utils/publicSnapshots',url(compile(await fs.readFile('src/utils/publicSnapshots.ts','utf8')))],['@/stores/auth',authURL]])),routerURL=url(`import{h}from '${import.meta.resolve('vue')}';export function useRouter(){return{push(){}}};export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:p.to},slots.default?.())}}`),textURL=url(compile(await fs.readFile('src/utils/text.ts','utf8'))),avatarURL=url(compile(await fs.readFile('src/utils/avatar.ts','utf8'))),payloadURL=url(`import{decodeHomeBootstrap}from '${apiURL}';export function consumeHomeReadsPayload(){const v=globalThis.__homeReads.initial;globalThis.__homeReads.initial=null;return {...decodeHomeBootstrap(v),expires:Object.fromEntries(Object.keys(v||{}).map(k=>[k,k==='recent'&&v.recentExpires?v.recentExpires:Date.now()+300000]))}}export function consumeRepeaterPayload(){return null}export function consumeHomeRankingPayload(){return{checkin:null,online:null}}`),stub=url('export default{render(){return null}}')
async function sfc(file,extra=[]){const d=parse(await fs.readFile(file,'utf8')).descriptor;return url(replace(compile(compileScript(d,{id:file,inlineTemplate:true}).content),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['vue-router',routerURL],['@/stores/auth',authURL],['@/api/http',http],['@/utils/text',textURL],['@/utils/avatar',avatarURL],['@/utils/chatAppearance',url(compile(await fs.readFile('src/utils/chatAppearance.ts','utf8')))],['@/seo/payload',payloadURL],['@/composables/useHomeRead',feedURL],['@/composables/usePageSeo',url('export function usePageSeo(){}')],['@/seo/site',url('export const SITE_DEFAULT_DESC="测试",SITE_NAME="摸鱼派"')],...extra]))}
const homeComponents = await Promise.all(['HomeArticleList', 'HomeSectionIcon', 'HomeContestCard', 'HomeCardSwitcher'].map(async name => {
  const file = 'components/home/' + name + '.vue'
  return ['@/' + file, await sfc('src/' + file)]
}))
const statusURL=await sfc('src/components/home/HomeReadStatus.vue'),previewURL=await sfc('src/components/home/HomeChatPreview.vue',[['@/components/user/VipNickname.vue',stub]]),Page=(await import(await sfc('src/views/HomeView.vue',[...homeComponents,['@/stores/functionPreferences',url('export function useFunctionPreferencesStore(){return {blurChatImages:false}}')],['@/components/ImageLightbox.vue',stub],['@/components/home/HomeChatPreview.vue',previewURL],['@/components/home/DragGrip.vue',stub],['@/components/sidebar/ClientDownloadCard.vue',stub],['@/components/home/HomeReadStatus.vue',statusURL],['@/components/home/HomeModuleDisclosure.vue',url('export default { inheritAttrs: false, setup(_, { slots }) { return () => slots.default?.({ reportSummary() {} }) } }')],['@/components/home/HomePreferenceRedirect.vue',stub],['@/stores/chat',url('export const useChatStore=globalThis.__homeReadsChat')],['@/stores/v3ChatPublication',url('export const useV3ChatPublicationStore=globalThis.__homeReadsPublication')],['@/stores/homeLayout',url('export const useHomeLayoutStore=globalThis.__homeReadsLayout')],['@/home/useHomeDrag',url(`export function useHomeDrag(){return{dragging:null,onDragStart(){},onDragEnd(){},onModuleOver(){},onGapOver(){},onDrop(){},edgeOf(){return''},gapActive(){return false}}}`)],...['discovery/RecentMembers','RankingBoard','user/VipNickname','chat/ChatPublicationRecovery','breezemoons/BreezemoonPanel','sidebar/PersonInfoCard','home/CheckinPanel','home/HomeSideWidgets','home/HomeRepeaterStation'].map(n=>['@/components/'+n+'.vue',stub])]))).default
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,tagName:tag.toUpperCase(),props:{},children:[],value:'',addEventListener(){},removeEventListener(){},getRootNode(){return{activeElement:null}},scrollIntoView(){state.scrolls=(state.scrolls||0)+1}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),all=(n,f)=>[...(f(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,f))],tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve();await nextTick()}
const env=data=>({code:0,data}),author={id:'9',userName:'Author',userNickname:'Name',userAvatarURL:''},article=(n,hot=false)=>({id:String(n),title:(hot?'热议 ':'最新 ')+n+' &lt;b&gt;文本&lt;/b&gt;',preview:'Preview',tags:'tag',type:0,anonymous:n%2===0,author,createdAt:1,viewCount:0,commentCount:2,articleIP:'PRIVATE',rewardContentHtml:'PRIVATE_REWARD',stick:{active:n===100||n===121,permanent:n===100||n===121,expiresAt:n===100||n===121?null:0}}),column=(n,hot=false)=>({id:String(n),title:(hot?'热门专栏 ':'新专栏 ')+n+' &lt;b&gt;文本&lt;/b&gt;',coverURL:'',articleCount:8,updatedAt:1,chapters:[{id:String(n+1000),title:'真实第八章',preview:'公开摘要',chapterNo:8,createdAt:1}],ownerPhone:'PRIVATE'}),tag=n=>({id:String(n),title:'标签 '+n,description:'',iconURL:'',articleCount:0,userEmail:'PRIVATE'}),page=(list,size)=>({list,pagination:{p:1,size,total:list.length,pageCount:list.length?1:0}})
const failure=new Set;let release;const dispatch=async path=>{const u=new URL(path,'http://local'),size=Number(u.searchParams.get('size'));if(failure.has('all')||failure.has(u.pathname+':'+size+':'+(u.searchParams.get('sort')||'')))throw new ApiError('home503 '+u.pathname,503);if(u.pathname==='/api/v3/articles')return env(page(Array.from({length:size},(_,i)=>article((size===40?100:200)+i,size===12)),size));if(u.pathname==='/api/v3/tags')return env(page([tag(7)],24));return env(page([column(u.pathname.endsWith('/hot')?400:300,u.pathname.endsWith('/hot'))],8))};state.dispatch=dispatch
let clock=Date.now();Date.now=()=>clock;
function mount(initial=null,expire=true){if(expire)clock+=301_000;state.initial=initial;const root={children:[]},app=renderer.createApp(Page),pinia=createPinia();app.use(pinia);app.mount(root);return{root,app,user:auth(pinia),chat:chat(pinia),layout:layout(pinia),text:()=>text(root)}}
async function click(v,label){const b=find(v.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(b,'Missing '+label+' '+v.text());assert.ok(!b.props.disabled);await b.props.onClick();await tick()}
let result=await api.fetchHomeRead('recent');assert.equal(result.length,40);assert.ok(state.calls.at(-1).path.includes('size=40'));assert.ok(!JSON.stringify(result).includes('PRIVATE'));assert.equal(result[0].articleAuthorId,'');assert.equal(result[0].articleAuthorName,'匿名用户');assert.equal(result[0].articleViewCount,0);console.log('PASS home reads 1 exact recent40 public projection anonymous identity and legitimate zero preserved')
await api.fetchHomeRead('hot');assert.ok(state.calls.at(-1).path.includes('size=12&sort=month-comments'));result=await api.fetchHomeRead('columnsRecent');assert.ok(state.calls.at(-1).path==='/api/v3/columns?p=1&size=8');assert.equal(result[0].articleCount,8);assert.ok(!JSON.stringify(result).includes('PRIVATE'));await api.fetchHomeRead('columnsHot');assert.equal(state.calls.at(-1).path,'/api/v3/columns/hot?p=1&size=8');await api.fetchHomeRead('tags');assert.equal(state.calls.at(-1).path,'/api/v3/tags?p=1&size=24');console.log('PASS home reads 2 hot12 tag24 and two actual column8 resources never use an arbitrary long-article fallback')
failure.add('/api/v3/articles:40:latest');result=await api.fetchHomeBootstrap();assert.equal(result.recent,null);assert.equal(result.hot.length,12);assert.equal(result.columnsRecent.length,1);assert.equal(result.tags.length,1);failure.clear();console.log('PASS home reads 3 public SSR partial failure stays null and never suppresses other successful resources')
const bootstrap=await api.fetchHomeBootstrap();const empty=api.decodeHomeBootstrap({recent:[],hot:'BAD',tags:[]});assert.deepEqual(empty.recent,[]);assert.equal(empty.hot,null);assert.deepEqual(empty.tags,[]);assert.throws(()=>api.decodeHomeRead('recent',Array.from({length:41},()=>bootstrap.recent[0])));assert.throws(()=>api.decodeHomeRead('tags',[bootstrap.tags[0],bootstrap.tags[0]]));await assert.rejects(api.fetchHomeRead('unknown'),e=>e.status===422);console.log('PASS home reads 4 bootstrap distinguishes legitimate empty from invalid/failed data, bounds count and rejects duplicate identities')
let v=mount();await tick()
const voteLink = find(v.root, node => node.tag === 'a' && node.props.href === '/vote')
assert.ok(voteLink && text(voteLink).includes('进入评选'))
assert.ok(!state.calls.some(call => call.path.includes('/api/v3/contests')))
assert.ok(v.text().includes('最新 115 <b>文本</b>'));assert.ok(v.text().includes('热议 200 <b>文本</b>'));assert.ok(v.text().includes('新专栏 300 <b>文本</b>'));assert.ok(v.text().includes('标签 7'));assert.equal(state.calls.slice(-5).length,5);assert.ok(!all(v.root,n=>n.tag==='a').some(n=>String(n.props.href).includes('/member/匿名用户')));assert.equal(all(v.root,n=>String(n.props?.class||'').split(/\s+/).includes('article-pin-badge')).length,2);assert.ok(v.text().includes('永久置顶'));v.app.unmount();console.log('PASS home reads 5 actual full Home renders two 20-item previews, independent resources, no anonymous profile link and visible sticky metadata')
failure.add('/api/v3/articles:40:latest');v=mount();await tick();assert.match(v.text(),/home503/);assert.ok(!v.text().includes('最新 100'));assert.ok(v.text().includes('热议 200')&&v.text().includes('新专栏 300')&&v.text().includes('标签 7'));let calls=state.calls.length;failure.clear();await click(v,'重试最新文章');assert.equal(state.calls.length,calls+1);assert.ok(state.calls.at(-1).path.includes('size=40'));assert.ok(v.text().includes('最新 115'));v.app.unmount();console.log('PASS home reads 6 failed main feed does not hide hot/catalog/tags and retry touches only the original resource')
v=mount();await tick();failure.add('/api/v3/tags:24:');await click(v,'刷新标签');assert.ok(!v.text().includes('标签 7'));assert.ok(!v.text().includes('暂无标签'));assert.ok(v.text().includes('最新 100'));calls=state.calls.length;failure.clear();await click(v,'重试标签');assert.equal(state.calls.length,calls+1);assert.ok(v.text().includes('标签 7'));v.app.unmount();console.log('PASS home reads 7 tag failure clears stale tags instead of pretending empty and has independent recovery')
failure.add('/api/v3/columns/hot:8:');v=mount();await tick();await click(v,'热门专栏');const longPanel=find(v.root,n=>n.tag==='section'&&n.props.class==='long-zone');assert.match(text(longPanel),/home503/);assert.ok(!text(longPanel).includes('新专栏 300')&&!text(longPanel).includes('热议 200'));failure.clear();await click(v,'重试热门专栏');assert.ok(text(longPanel).includes('热门专栏 400'));await click(v,'最近更新');assert.ok(text(longPanel).includes('新专栏 300'));v.app.unmount();console.log('PASS home reads 8 failed hot catalog cannot substitute recent columns or unrelated articles, order-specific retry restores only that shelf')
v=mount();await tick();await click(v,'专栏');const hotPanel=find(v.root,n=>n.props?.['data-home-module']==='hotQna');assert.ok(text(hotPanel).includes('新专栏 300'));assert.ok(text(hotPanel).includes('8 章'));assert.ok(!text(hotPanel).includes('热议 200'));v.app.unmount();console.log('PASS home reads 9 compact column tab uses real column IDs/chapter counts and no invented heat or author')
let pending=[];state.dispatch=path=>new URL(path,'http://x').searchParams.get('size')==='40'?new Promise(r=>pending.push(r)):dispatch(path);v=mount();await tick();assert.ok(v.text().includes('正在读取最新文章'));assert.ok(v.text().includes('热议 200'));assert.ok(v.text().includes('标签 7'));pending.shift()(env(page([article(100)],40)));await tick();assert.ok(v.text().includes('最新 100'));v.app.unmount();state.dispatch=dispatch;console.log('PASS home reads 10 a stalled main feed never blocks other modules or forces an aggregate Promise result')
v=mount();await tick();calls=state.calls.length
v.user.accessToken='A';v.user.account={oId:'1'};await tick()
v.user.accessToken='B';await tick()
state.context++;v.user.accessToken=null;v.user.account=null;await tick()
assert.equal(state.calls.length,calls)
assert.ok(v.text().includes('最新 115')&&v.text().includes('新专栏 300')&&v.text().includes('标签 7'))
v.app.unmount()
console.log('PASS homepage public reads survive sign-in, rotation and logout without another fetch')
calls=state.calls.length;v=mount(bootstrap);await tick();assert.equal(state.calls.length,calls);assert.ok(v.text().includes('最新 115'));v.user.accessToken='A';v.user.account={oId:'1'};await tick();assert.equal(state.calls.length,calls);v.app.unmount();console.log('PASS fresh SSR homepage data stays visible through login without a duplicate read')
calls=state.calls.length;v=mount({recent:[],hot:[],columnsRecent:[],columnsHot:[],tags:[]});await tick();assert.equal(state.calls.length,calls);assert.ok(v.text().includes('暂无可见文章')&&v.text().includes('暂无标签'));assert.ok(v.text().includes('暂无可见专栏'));v.app.unmount();console.log('PASS home reads 14 genuine empty SSR resources are successful empty snapshots, not mistaken for failed preload')
state.ssr=true;state.initial={...bootstrap,recent:null,hot:[]};let app=createSSRApp(Page);app.use(createPinia());calls=state.calls.length;const html=await renderToString(app);assert.equal(state.calls.length,calls);assert.ok(html.includes('最新文章尚未读取'));assert.ok(html.includes('暂无可见热议文章'));assert.ok(html.includes('新专栏 300 &lt;b&gt;文本&lt;/b&gt;'));assert.ok(!html.includes('PRIVATE'));state.ssr=false;console.log('PASS home reads 15 actual Home SSR renders per-resource unknown/empty/success states without current-reader network requests')
state.dispatch=()=>new Promise(r=>pending.push(r));pending=[];v=mount();await tick();v.app.unmount();for(const done of pending)done(env(page([],20)));await tick();assert.equal(v.root.children.length,0);state.dispatch=dispatch;console.log('PASS home reads 16 unmount rejects all five pending streams and cleans up home timer/hooks')
const home=await fs.readFile('src/views/HomeView.vue','utf8'),entry=await fs.readFile('src/entry-server.ts','utf8');for(const legacy of ['HomeSnapshot','readCache','writeCache','async function safe','usingMock','activeArticlesShelf','defaultColumnCover','apiKey'])assert.ok(!home.includes(legacy));assert.ok(home.includes('lang="scss"'));assert.ok(entry.includes('homeReads: decodeHomeBootstrap(null)'));assert.ok(!entry.includes('feed: val(0, [])'));assert.ok(!home.includes('fetchRepeaterItems'));console.log('PASS home reads 17 actual Home and SSR have no legacy aggregate cache, fake empty success, mock banner or duplicated repeater fetch')

v=mount();await tick();v.user.accessToken='A';v.user.account={oId:'1'};await tick();let input=find(v.root,n=>n.tag==='input');assert.ok(input.props['onUpdate:modelValue']);input.props['onUpdate:modelValue']('UNSENT_DRAFT');await tick();assert.equal(find(v.root,n=>n.tag==='button'&&text(n).trim()==='发送').props.disabled,false);v.user.accessToken='B';await tick();await click(v,'发送');assert.equal(state.sends.at(-1),'UNSENT_DRAFT');input.props['onUpdate:modelValue']('ANOTHER_UNSENT_DRAFT');await tick();state.context++;v.user.accessToken=null;v.user.account=null;await tick();v.user.accessToken='C';v.user.account={oId:'2'};await tick();assert.equal(find(v.root,n=>n.tag==='button'&&text(n).trim()==='发送').props.disabled,true);v.app.unmount();console.log('PASS home reads 18 actual chat command preserves draft across ordinary token rotation and clears at logout/account change (fake chat send only)')

// Fresh route returns reuse only current-reader successful data; manual refresh bypasses it.
v=mount();await tick();v.app.unmount();calls=state.calls.length;clock+=59_999;v=mount(null,false);await tick();assert.equal(state.calls.length,calls);assert.ok(v.text().includes('最新 115'));v.app.unmount();
clock+=1;v=mount(null,false);await tick();assert.equal(state.calls.length,calls+1);assert.match(state.calls.at(-1).path,/size=40&sort=latest/);v.app.unmount();calls=state.calls.length
clock+=300_001;v=mount(null,false);await tick();assert.equal(state.calls.length,calls+4);calls=state.calls.length;
state.dispatch=()=>new Promise(r=>pending.push(r));pending=[];const refresh=click(v,'刷新最新文章');await tick();assert.ok(v.text().includes('最新 115'));assert.ok(!v.text().includes('正在读取最新文章'));pending.shift()(env(page([article(888)],40)));await refresh;await tick();assert.ok(v.text().includes('最新 888'));state.dispatch=dispatch;
v.user.accessToken='reader';v.user.account={oId:'new-reader'};await tick();assert.equal(state.calls.length,calls+1);v.app.unmount();console.log('PASS home reads 19 fresh public memory cache, TTL and manual revalidation without blanking or an identity-driven reread')

const imageView = mount()
const imageHtml = '<p><img src="https://example.test/user-thumbnail.png" alt="图片"></p>'
const createElement = document.createElement
let parsedTemplates = 0
document.createElement = tag => {
  if (tag === 'template') parsedTemplates++
  return createElement(tag)
}
imageView.chat.previewMessages = [{ oId:'51', userName:'sender', html:imageHtml, appearance:{ bubbleId:'paipai-orange', frameId:'paipai-orange', version:1 } }]
await tick()
// 首页已使用紧凑摘要，验证真实子组件没有重新挂载旧富文本气泡。
const imageRow = find(imageView.root, n => n.props?.class === 'home-chat-preview')
assert.ok(imageRow)
assert.ok(text(imageRow).includes('[图片]'))
assert.ok(find(imageRow, n => n.tag === 'a' && n.props?.href === '/cr#chatroom51'))
assert.ok(find(imageRow, n => n.tag === 'img' && n.props?.src === 'https://example.test/user-thumbnail.png'))
assert.ok(!find(imageRow, n => n.props?.innerHTML === imageHtml))
assert.equal(parsedTemplates, 1)
imageView.chat.previewMessages = [{ ...imageView.chat.previewMessages[0], reactions: {} }]
await tick()
assert.equal(parsedTemplates, 1)
imageView.chat.previewMessages = [{ ...imageView.chat.previewMessages[0], html: '<p>正文变更</p>' }]
await tick()
assert.equal(parsedTemplates, 2)
assert.match(text(imageRow), /正文变更/)
document.createElement = createElement
imageView.app.unmount()
console.log('PASS home reads 20 actual compact chat preview keeps current message link and explicit image preview without mounting rich HTML')

const observers = []
globalThis.IntersectionObserver = class {
  constructor(callback, options) { this.callback = callback; this.options = options; observers.push(this) }
  observe(node) { this.node = node }
  disconnect() { this.closed = true }
  notify(isIntersecting) { this.callback([{ isIntersecting, target: this.node }], this) }
}
state.chatOwners.length = 0
const chatView = mount(bootstrap)
await tick()
const observer = observers.at(-1)
assert.equal(observer.node.tag, 'section')
assert.equal(observer.options.rootMargin, '320px 0px')
observer.notify(false)
assert.deepEqual(state.chatOwners, [['home', true]])
observer.notify(true)
observer.notify(true)
assert.equal(observer.closed, true)
assert.deepEqual(state.chatOwners.at(-1), ['home-preview', false])
assert.equal(state.chatOwners.length, 2)
const bottom = chatView.layout.visibleRows.pop()
await tick()
assert.deepEqual(state.chatOwners.at(-1), ['home-preview', 'released'])
chatView.layout.visibleRows.push(bottom)
await tick()
const remounted = observers.at(-1)
assert.notEqual(remounted, observer)
observer.notify(true)
assert.equal(state.chatOwners.length, 3)
remounted.node.props.onFocusin()
assert.equal(remounted.closed, true)
assert.deepEqual(state.chatOwners.at(-1), ['home-preview', false])
chatView.app.unmount()
assert.deepEqual(state.chatOwners.slice(-2), [['home-preview', 'released'], ['home', 'released']])
delete globalThis.IntersectionObserver
console.log('PASS home chat defers reads until near viewport or focus, releases on hide and ignores old observer callbacks')

state.dispatch = path => path.includes('size=40') ? new Promise(resolve => { release = resolve }) : dispatch(path)
calls = state.calls.length
v = mount({ ...bootstrap, recentExpires: clock - 1 })
await tick()
assert.equal(state.calls.length, calls + 1)
assert.match(state.calls.at(-1).path, /size=40/)
assert.ok(v.text().includes('最新 115'))
assert.ok(!v.text().includes('正在读取最新文章'))
release(env(page([article(889)], 40)))
await tick()
assert.ok(v.text().includes('最新 889'))
v.app.unmount()
state.dispatch = dispatch
console.log('PASS expired SSR homepage snapshot stays visible during one browser revalidation and is replaced on success')

globalThis.window = new EventTarget()
const retryPublic = () => window.dispatchEvent(new Event('fp:retry-public'))
failure.add('/api/v3/tags:24:')
pending = []
state.dispatch = path => path.includes('size=40') ? new Promise(resolve => pending.push(resolve)) : dispatch(path)
calls = state.calls.length
v = mount({ ...bootstrap, recent: null, tags: null })
retryPublic() // Snapshot lookup hasn't settled yet.
await tick()
assert.equal(state.calls.length, calls + 2)
assert.match(v.text(), /home503/)
failure.clear()
retryPublic()
retryPublic()
await tick()
assert.equal(state.calls.length, calls + 3)
assert.match(state.calls.at(-1).path, /\/tags\?/)
assert.equal(pending.length, 1)
pending.shift()(env(page([article(900)], 40)))
await tick()
assert.match(v.text(), /最新 900/)
assert.match(v.text(), /标签 7/)
retryPublic()
await tick()
assert.equal(state.calls.length, calls + 3)
v.app.unmount()
state.dispatch = dispatch
console.log('PASS public recovery retries only failed homepage lists and leaves pending requests and successful SSR lists untouched')

// Exercise the real snapshot reader with a single cached empty result from a previous load.
clock += 301_000
const stored = { savedAt: clock - 1, value: [] }
function idbRequest(result) {
  const request = { result }
  queueMicrotask(() => request.onsuccess())
  return request
}
globalThis.indexedDB = {
  open: () => idbRequest({
    transaction: () => ({ objectStore: () => ({ get: key => idbRequest(key.endsWith('|home:recent') ? stored : undefined) }) }),
    close() {}
  })
}
calls = state.calls.length
v = mount({ ...bootstrap, recentExpires: clock - 2 }, false)
await tick()
assert.equal(state.calls.length, calls)
assert.match(v.text(), /暂无可见文章/)
retryPublic()
assert.equal(state.calls.length, calls)
v.app.unmount()
delete globalThis.indexedDB
delete globalThis.window
console.log('PASS expired SSR homepage data uses a fresh local public snapshot without a second revalidation')

globalThis.window = new EventTarget()
const visibility = new EventTarget()
document.addEventListener = visibility.addEventListener.bind(visibility)
document.removeEventListener = visibility.removeEventListener.bind(visibility)
const setHidden = hidden => {
  document.hidden = hidden
  visibility.dispatchEvent(new Event('visibilitychange'))
}
let recoveries = 0, publicRetries = 0
window.addEventListener('fp:home-reads-resumed', () => recoveries++)
window.addEventListener('fp:retry-public', () => publicRetries++)
const pause = (rateLimited = true) => {
  state.pause = { rateLimited, message: rateLimited ? '请求过于频繁' : '连接暂时中断', until: clock + 2000 }
  window.dispatchEvent(new Event('fp:home-reads-paused'))
}
const advance = async ms => { clock += ms; mock.timers.tick(ms); await tick() }
mock.timers.enable({ apis: ['setTimeout'] })
try {
  setHidden(false)
  pause()
  v = mount(bootstrap, false)
  await tick()
  assert.match(v.text(), /自动重试/)
  window.dispatchEvent(new Event('online'))
  await advance(1999)
  assert.equal(recoveries, 0)
  setHidden(true)
  await advance(5000)
  assert.equal(recoveries, 0)
  setHidden(false)
  await tick()
  assert.equal(recoveries, 1)
  assert.equal(publicRetries, 1)
  assert.doesNotMatch(v.text(), /请求过于频繁/)
  pause()
  await advance(5000)
  assert.equal(recoveries, 1, '再次限流不应循环补读')
  await click(v, '重试首页读取')
  assert.equal(recoveries, 2)
  assert.equal(publicRetries, 2)
  v.app.unmount()

  pause(false)
  v = mount(bootstrap, false)
  await tick()
  window.dispatchEvent(new Event('online'))
  await tick()
  assert.equal(recoveries, 3, '网络恢复可解除断线暂停')
  assert.equal(publicRetries, 3)
  v.app.unmount()
  pause()
  v = mount(bootstrap, false)
  await tick()
  v.app.unmount()
  await advance(3000)
  setHidden(false)
  assert.equal(recoveries, 3, '已离开首页不能继续触发补读')
  assert.equal(publicRetries, 3)

  state.pause = null
  clock += 301_000
  window.navigator = { onLine: true }
  calls = state.calls.length
  state.dispatch = path => {
    assert.match(path, /size=40&sort=latest/)
    return new Promise(resolve => { release = resolve })
  }
  v = mount({ ...bootstrap, recentExpires: clock + 60_000 }, false)
  await advance(59_999)
  assert.equal(state.calls.length, calls)
  setHidden(true)
  await advance(60_000)
  assert.equal(state.calls.length, calls, '隐藏时不检查')
  window.navigator.onLine = false
  setHidden(false)
  await advance(1)
  assert.equal(state.calls.length, calls, '离线时不检查')
  pause()
  window.navigator.onLine = true
  window.dispatchEvent(new Event('online'))
  await advance(1999)
  assert.equal(state.calls.length, calls, '限流时不检查')
  await advance(1)
  await advance(1)
  assert.equal(state.calls.length, calls + 1)
  setHidden(true)
  setHidden(false)
  await advance(1)
  assert.equal(state.calls.length, calls + 1, '同一次在途请求只发一次')
  const fresh = [article(901), article(902)].map(item => ({ ...item, createdAt: 2 }))
  release(env(page([...fresh, ...Array.from({length:38}, (_, i) => article(100+i))],40)))
  await tick()
  assert.match(v.text(), /有 2 条新内容/)
  assert.match(v.text(), /最新 139/)
  assert.doesNotMatch(v.text(), /最新 901/)
  const oldScrolls = state.scrolls
  await click(v,'有 2 条新内容')
  assert.equal(state.scrolls, oldScrolls)
  assert.equal(state.calls.length, calls + 1)
  assert.match(v.text(), /最新 901/)
  assert.doesNotMatch(v.text(), /条新内容|最新 139/)
  v.layout.editing = true
  await tick()
  await advance(60_000)
  assert.equal(state.calls.length, calls + 1)
  v.layout.editing = false
  await tick()
  await advance(1)
  assert.equal(state.calls.length, calls + 2)
  release(env(page([fresh[1], fresh[0], article(99)], 40)))
  await tick()
  assert.doesNotMatch(v.text(), /条新内容/, '置顶顺序变化或旧帖补位不算新内容')
  state.dispatch = dispatch
  failure.add('/api/v3/articles:40:latest')
  await advance(60_000)
  assert.match(v.text(), /home503/)
  assert.match(v.text(), /最新 901/, '失败时保留上次确认的列表')
  await advance(60_000)
  assert.equal(state.calls.length, calls + 3, '失败不循环轮询')
  failure.clear()
  await click(v,'重试最新文章')
  assert.equal(state.calls.length, calls + 4)
  v.app.unmount()
  await advance(60_000)
  assert.equal(state.calls.length, calls + 4, '卸载停止定时读取')
  console.log('PASS latest feed checks only while active, stages new posts and preserves position and data after failure')
} finally {
  mock.timers.reset()
  delete globalThis.window
}
console.log('PASS homepage defers recovery while hidden, honours 429, resumes once, offers manual retry and cleans up on leave')
