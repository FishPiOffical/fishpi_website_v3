import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';import{computed,createRenderer,createSSRApp,h,ref,reactive,nextTick}from'vue';import{createPinia,defineStore}from'pinia';import{renderToString}from'@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__publicMedals={context:1,calls:[],dispatch:null,ssr:false}
const http=url(`export class ApiError extends Error{constructor(m,status=0){super(m);this.status=status}}export function getAuthContextVersion(){return globalThis.__publicMedals.context}export async function request(path,init){globalThis.__publicMedals.calls.push({path,init});return globalThis.__publicMedals.dispatch(path,init)}`),{ApiError}=await import(http),apiURL=url(replace(compile(await fs.readFile('src/api/v3-medals.ts','utf8')),[['./http',http]])),api=await import(apiURL)
const auth=defineStore('public-medals-auth',()=>{
  const accessToken=ref('A'),account=ref({oId:'1'})
  return{accessToken,account,initialized:ref(true),isLoggedIn:computed(()=>Boolean(accessToken.value&&account.value))}
});globalThis.__publicMedalsAuth=auth
const feedURL=url(replace(compile((await fs.readFile('src/composables/usePublicMedals.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__publicMedals.ssr')),[['vue',import.meta.resolve('vue')],['@/api/http',http],['@/api/v3-medals',apiURL],['@/stores/auth',url('export const useAuthStore=globalThis.__publicMedalsAuth')]])),route=globalThis.__publicMedalsRoute=reactive({hash:'#member-medals',params:{userName:'target'}}),routerURL=url(`import{h}from '${import.meta.resolve('vue')}';export function useRoute(){return globalThis.__publicMedalsRoute};export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:p.to},slots.default?.())}}`)
const artwork = url("import {h} from '"+import.meta.resolve('vue')+"';export default{props:['productId','small','animated'],setup:p=>()=>h('span',{'data-art':p.productId,'data-animated':p.animated})}")
const d=parse(await fs.readFile('src/components/member/MemberProfileBadges.vue','utf8')).descriptor,Page=(await import(url(replace(compile(compileScript(d,{id:'public-medals',inlineTemplate:true}).content),[['@/components/limited/LimitedArtwork.vue',artwork],['@/components/medal/V3MedalImage.vue',url('export default {render(){return null}}')],['vue',import.meta.resolve('vue')],['vue-router',routerURL],['@/composables/usePublicMedals',feedURL],['@/api/v3-profession-public',url('export async function fetchV3ProfessionSummary(){return null}')],['@/stores/auth',url('export const useAuthStore=globalThis.__publicMedalsAuth')],['@/utils/avatar',url(compile(await fs.readFile('src/utils/avatar.ts','utf8')))],['@/utils/time',url('export const formatDateTime=String')],['@/components/profession/PublicProfessions.vue',url('export default {render(){return null}}')]])))).default
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,props:{},children:[]}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),all=(n,f)=>[...(f(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,f))],tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve();await nextTick()}
const env=data=>({code:0,data}),medal={id:'annual / one',name:'name <b>literal</b>',type:'rare',description:'description <script>literal</script>',order:0,expiresAt:0},page=(p=1,total=21)=>({list:Array.from({length:Math.max(0,Math.min(20,total-(p-1)*20))},()=>({...medal})),pagination:{p,size:20,total,pageCount:Math.ceil(total/20)}});let fail=false;const dispatch=async path=>{if(fail)throw new ApiError('publicMedals503',503);return env(page(Number(new URL(path,'https://x').searchParams.get('p'))))};state.dispatch=dispatch
function mount(pinia=createPinia(), moonrise=false){const root={children:[]},app=renderer.createApp({render:()=>h(Page,{userName:route.params.userName, moonrise})});app.use(pinia);app.mount(root);return{app,root,user:auth(pinia),text:()=>text(root)}}
const click=(v,label)=>{const b=find(v.root,n=>(n.tag==='button'||n.props?.role==='button')&&(text(n).trim()===label||n.props['aria-label']===label));assert.ok(b,'Missing '+label+' '+v.text());assert.ok(!b.props.disabled);return b.props.onClick()}
let result=await api.fetchV3PublicMedals('target',2);assert.equal(state.calls.at(-1).path,'/api/v3/users/target/medals?p=2&size=20');assert.equal(state.calls.at(-1).init.cache,'no-store');assert.equal(result.total,21);assert.equal(result.list.length,1);for(const [name,p]of [['',1],['target\n',1],['a/b',1],['x'.repeat(65),1],['target',0],['target',1.5]])await assert.rejects(api.fetchV3PublicMedals(name,p),e=>e.status===422)
console.log('PASS public medals 1 exact existing public endpoint, real pagination and bounded target/page input')
state.dispatch=async()=>env({...page(),list:[{...medal,data:'PRIVATE',displayed:false,userPhone:'PRIVATE'},{...medal,name:'duplicate definition grant'}]});result=await api.fetchV3PublicMedals('target');assert.equal(result.list.length,2);assert.ok(!JSON.stringify(result).includes('PRIVATE')&&!('displayed'in result.list[0]));for(const data of [{...page(),pagination:{p:2,size:20,total:21,pageCount:2}},{...page(),pagination:{p:1,size:20,total:21,pageCount:1}},{...page(),list:[{...medal,expiresAt:-1}]},{...page(),list:[{...medal,name:5}]}]){state.dispatch=async()=>env(data);await assert.rejects(api.fetchV3PublicMedals('target'))}state.dispatch=dispatch
console.log('PASS public medals 2 public field whitelist, duplicate grants retained and malformed metadata rejected')
let v=mount();await tick();assert.equal(all(v.root,n=>n.props?.class==='medal-entry').length,20);await click(v,`${medal.name}，查看勋章说明`);await tick();assert.match(v.text(),/name <b>literal/);assert.match(v.text(),/description <script>literal/);assert.match(v.text(),/永久有效/);assert.ok(!find(v.root,n=>n.props?.innerHTML));await click(v,'下一页');await tick();assert.equal(all(v.root,n=>n.props?.class==='medal-entry').length,1);assert.match(v.text(),/2\s*\/\s*2/);assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页').props.disabled);v.app.unmount()
console.log('PASS public medals 3 authenticated page reads, plain labels and true final-page navigation')
v=mount();await tick();fail=true;await click(v,'下一页');await tick();assert.match(v.text(),/publicMedals503/);assert.equal(all(v.root,n=>n.props?.class==='medal-entry').length,0);assert.ok(!v.text().includes('共21'));fail=false;await click(v,'重试勋章');await tick();assert.ok(state.calls.at(-1).path.includes('p=2'));v.app.unmount()
console.log('PASS public medals 4 failed page clears stale records/total and retry keeps the original page')
let release;v=mount();await tick();state.dispatch=()=>new Promise(r=>release=r);click(v,'下一页');await tick();const finish=release;state.dispatch=dispatch;route.params.userName='second';await tick();const stale=page();stale.list[0].name='STALE PRIOR TARGET';finish(env(stale));await tick();assert.ok(!v.text().includes('STALE PRIOR TARGET'));assert.ok(state.calls.at(-1).path.includes('/second/'));v.app.unmount();route.params.userName='target'
console.log('PASS public medals 5 target changes reset page and reject stale earlier-user medals')
v=mount();await tick();await click(v,'下一页');await tick();v.user.accessToken='B';await tick();assert.ok(state.calls.at(-1).path.includes('p=2'));state.dispatch=()=>new Promise(r=>release=r);click(v,'上一页');await tick();const late=release,beforeLogout=state.calls.length;state.dispatch=dispatch;state.context++;v.user.accessToken=null;v.user.account=null;await tick();const staleReader=page(2);staleReader.list[0].name='STALE PRIOR READER';late(env(staleReader));await tick();assert.ok(!v.text().includes('STALE PRIOR READER'));assert.equal(state.calls.length,beforeLogout);assert.ok(!find(v.root,n=>n.props?.id==='member-medals'));v.app.unmount()
console.log('PASS public medals 6 ordinary rotation retains page; logout hides medals, stops reads and rejects late data')
state.dispatch=async()=>env(page(1,0));v=mount();await tick();assert.match(v.text(),/暂无公开勋章/);assert.ok(!find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页'));v.app.unmount();state.dispatch=dispatch
console.log('PASS public medals 7 valid empty page uses real zero and has no false next page')
state.ssr=true;const app=createSSRApp(Page,{userName:'target'});app.use(createPinia());const before=state.calls.length,html=await renderToString(app);assert.equal(state.calls.length,before);assert.ok(!html.includes('name &lt;b&gt;literal'));assert.ok(!html.includes('id="member-medals"'));state.ssr=false
console.log('PASS public medals 8 SSR issues no profile/session/image requests and no false empty total')
const source=await fs.readFile('src/components/member/MemberProfileBadges.vue','utf8');assert.ok(!source.includes('fetchUserProfile')&&!source.includes('fetchUserMedals')&&!source.includes('apiKey')&&!source.includes('MedalIcon')&&!source.includes('createSwrLoader'));assert.ok(source.includes('lang="scss"'));assert.ok(!source.includes('class="card"'))
console.log('PASS public medals 9 old full-user merge, legacy medal image/session and cached API-key path removed; sibling cards use SCSS')
state.dispatch=()=>new Promise(r=>release=r);v=mount();await tick();v.app.unmount();release(env(page()));await tick();assert.equal(v.root.children.length,0);state.dispatch=dispatch
console.log('PASS public medals 10 unmount rejects late results')
// 游客从挂载前就没有认证，不能先读取再隐藏公开勋章列表。
const guestPinia=createPinia(),guest=auth(guestPinia)
guest.accessToken=null;guest.account=null
const beforeGuest=state.calls.length
v=mount(guestPinia);await tick()
assert.equal(state.calls.length,beforeGuest)
assert.ok(!find(v.root,n=>n.props?.id==='member-medals'))
v.app.unmount()
console.log('PASS public medals 11 guests neither request nor mount the medal section')

// 限定章来自独立公开资料，游客无须请求任何私有勋章接口。
v=mount(guestPinia,true);await tick()
assert.equal(state.calls.length,beforeGuest)
assert.ok(!find(v.root,n=>n.props?.id==='member-medals'))
assert.equal(find(v.root,n=>n.props?.['data-art']==='moonrise').props['data-animated'],false)
await click(v,'放大月下鲸跃纪念章');await tick()
assert.equal(find(v.root,n=>n.props?.['data-art']==='moonrise').props['data-animated'],true)
await click(v,'收起月下鲸跃纪念章');await tick()
assert.equal(find(v.root,n=>n.props?.['data-art']==='moonrise').props['data-animated'],false)
assert.equal(state.calls.length,beforeGuest)
v.app.unmount()
console.log('PASS 月下鲸跃在公开资料中独立展示，放大后才启用动效，不读取旧勋章接口')
