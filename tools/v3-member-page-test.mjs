import { pageReadImport } from './fixtures/list-ui.mjs'
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript,compileTemplate}from'@vue/compiler-sfc';import{createRenderer,createSSRApp,h,ref,reactive,nextTick}from'vue';import{createPinia,defineStore}from'pinia';import{renderToString}from'@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
const state=globalThis.__memberPage={context:1,calls:[],dispatch:null,ssr:false,boot:null,snapshot:null,saved:null}
const http=url(`export class ApiError extends Error{constructor(m,status=0){super(m);this.status=status}}export function getAuthContextVersion(){return globalThis.__memberPage.context}export async function request(path,init){globalThis.__memberPage.calls.push({path,init});return globalThis.__memberPage.dispatch(path,init)}`)
const maps=[['./http',http]],mods={};for(const name of ['v3-comment-location','v3-user-relations','v3-public-user','v3-content','v3-breezemoon-data','v3-breezemoons','v3-member-content']){const content=compile(await fs.readFile(`src/api/${name}.ts`,'utf8'));mods[name]=url(replace(content,maps));maps.push(['./'+name,mods[name]])}
const api=await import(mods['v3-member-content'])
const auth=defineStore('member-page-auth',()=>({accessToken:ref(null),account:ref(null),isLoggedIn:ref(false)}));globalThis.__memberPageAuth=auth
const snapshots = url(`const state=globalThis.__memberPage;
export const PUBLIC_LIST_TTL=300000, memberSnapshotKey=name=>name, removePublicSnapshot=()=>{}, shouldInvalidatePublicSnapshot=()=>false;
export async function readPublicSnapshot(key, ttl, decode) {
  return state.snapshot ? {value:decode(state.snapshot),expires:Date.now()+ttl} : null
}
export function savePublicSnapshot(key, value) {state.saved=value}`)
const time = url(compile(await fs.readFile('src/utils/time.ts','utf8')))
const profileURL=url(replace(compile((await fs.readFile('src/composables/useMemberProfile.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__memberPage.ssr')),[['vue',import.meta.resolve('vue')],['@/api/http',http],['@/api/v3-public-user',mods['v3-public-user']],['@/utils/publicSnapshots',snapshots],['@/stores/auth',url('export const useAuthStore=globalThis.__memberPageAuth')],['@/seo/payload',url('export function consumeMemberPayload(){return globalThis.__memberPage.boot}')]]))
const feedURL=url(replace(compile((await fs.readFile('src/composables/useMemberPage.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__memberPage.ssr')),[['vue',import.meta.resolve('vue')],['@/api/http',http],await pageReadImport(),['@/composables/useMemberProfile',profileURL],['@/api/v3-member-content',mods['v3-member-content']],['@/stores/auth',url('export const useAuthStore=globalThis.__memberPageAuth')]]))
const route=globalThis.__memberPageRoute=reactive({params:{userName:'target'},meta:{memberTab:'home'},path:'/member/target'}),routerURL=url(`import{h}from '${import.meta.resolve('vue')}';export function useRoute(){return globalThis.__memberPageRoute};export const RouterLink={props:['to'],setup(p,{slots}){return()=>h('a',{href:p.to},slots.default?.())}}`)
const stub=url(`import{h}from '${import.meta.resolve('vue')}';export default {props:['items','text'],setup(p,{slots}){return()=>h('div',p.text||JSON.stringify(p.items)||slots.default?.())}}`)
const source=await fs.readFile('src/views/MemberView.vue','utf8'),d=parse(source).descriptor
const replacements=[['vue',import.meta.resolve('vue')],['@/utils/time',time],['vue-router',routerURL],['@/api/v3-comment-location',mods['v3-comment-location']],['@/composables/useMemberPage',feedURL],['@/stores/auth',url('export const useAuthStore=globalThis.__memberPageAuth')],['@/composables/usePageSeo',url('export function usePageSeo(){}')],['@/utils/avatar',url(compile(await fs.readFile('src/utils/avatar.ts','utf8')))]]
for(const match of source.matchAll(/import \w+ from '(@\/components\/[^']+)'/g))replacements.push([match[1],stub])
const noticePath = '@/components/comments/CommentVisibilityNotice.vue'
const notice = parse(await fs.readFile('src/components/comments/CommentVisibilityNotice.vue','utf8')).descriptor
const noticeTemplate = compileTemplate({source:notice.template.content,filename:'CommentVisibilityNotice.vue',id:'comment-visibility'}).code + '\nexport default {render}'
replacements.splice(replacements.findIndex(([name])=>name===noticePath),1,[noticePath,url(replace(compile(noticeTemplate),replacements))])
const Content=(await import(url(replace(compile(compileScript(d,{id:'member-page',inlineTemplate:true}).content),replacements)))).default
const cardSource=await fs.readFile('src/components/member/MemberProfileCard.vue','utf8')
const dates = parse(await fs.readFile('src/components/member/MemberProfileDates.vue','utf8')).descriptor
const datesURL = url(replace(compile(compileScript(dates,{id:'member-dates',inlineTemplate:true}).content),replacements))
const limitedShop = globalThis.__memberLimitedShop = reactive({completed:null})
replacements.push(['@/stores/limitedShop',url('export const useLimitedShopStore=()=>globalThis.__memberLimitedShop')])
const cardReplacements=[...replacements,['@/api/http',http],['@/api/v3-partners',url('export const readPartnerCard=async()=>null,formatPartnerValue=String')],['./MemberProfileBadges.vue',stub],['./MemberProfileDates.vue',datesURL]]
for(const match of cardSource.matchAll(/import \w+ from '(@\/components\/[^']+)'/g))cardReplacements.push([match[1],stub])
const Card=(await import(url(replace(compile(compileScript(parse(cardSource).descriptor,{id:'member-profile',inlineTemplate:true}).content),cardReplacements)))).default
globalThis.__memberProfileCard=Card
const layoutSource=await fs.readFile('src/components/member/MemberLayout.vue','utf8')
const Layout=(await import(url(replace(compile(compileScript(parse(layoutSource).descriptor,{id:'member-layout',inlineTemplate:true}).content),[...replacements,await pageReadImport(),['@/composables/useMemberProfile',profileURL],['./MemberProfileCard.vue',url('export default globalThis.__memberProfileCard')],['./MemberTabs.vue',stub]])))).default
const Page={setup:()=>()=>h(Layout,null,{default:()=>h(Content)})}

const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,props:{},children:[]}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),all=(n,f)=>[...(f(n)?[n]:[]),...(n.children||[]).flatMap(c=>all(c,f))],tick=async()=>{for(let i=0;i<30;i++)await Promise.resolve();await nextTick()}
const env=data=>({code:0,data}),user={id:'9',userName:'target',userNickname:'昵称 <b>文本</b>',userAvatarURL:'https://example.test/avatar.png',userIntro:'介绍 <script>文本</script>',userURL:'https://example.test/?x=1',cardBg:'https://images.example.test/card.gif?signature=a%2Bb&x=1',userPoint:12345,onlineMinute:1501,userLatestLoginTime:1794960000000,userPhone:'DO_NOT_SHOW'},article={id:'101',title:'真实文章',preview:'摘要',tags:'tag',type:0,anonymous:false,author:user,createdAt:1700000000000,commentCount:1,viewCount:2},moon={id:'301',content:'原文',contentHtml:'<p>安全渲染清风</p>',createdAt:1700000000000,updatedAt:1700000000000,author:user},comment={id:'201',articleId:'101',parentId:'',type:1,content:'DO_NOT_SHOW',contentHtml:'DO_NOT_SHOW',contentVisible:false,anonymous:false,author:user,createdAt:1700000000000,article}
const page=(list,p=1,total=list.length)=>env({list,pagination:{p,size:20,total,pageCount:Math.ceil(total/20)}})
let fail=false;const dispatch=async path=>{if(path==='/api/v3/users/target?includeLoginTime=true'||path==='/api/v3/users/second?includeLoginTime=true')return env({...user,userName:path.split('/').at(-1).split('?')[0]});if(path.includes('/breezemoons/'))return env(moon);const p=Number(new URL(path,'http://local').searchParams.get('p'));if(fail&&p===2)throw new Error('content503');return page([path.includes('/comments?')?comment:path.includes('/breezemoons?')?moon:article],p,21)};state.dispatch=dispatch
function mount(){const root={children:[]},app=renderer.createApp(Page),pinia=createPinia();app.use(pinia);app.mount(root);return{root,app,user:auth(pinia),text:()=>text(root)}}
async function click(v,label){const b=find(v.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(b,label+' '+v.text());assert.ok(!b.props.disabled);return b.props.onClick()}
let result=await api.fetchMemberContent('target','long',2);assert.match(state.calls.at(-1).path,/articles\?p=2&size=20&sort=latest&type=long$/);assert.equal(result.total,21);assert.equal(result.articles[0].oId,'101');for(const [name,kind,p]of [['target\n','home',1],['target','invalid',1],['target','home',0]])await assert.rejects(api.fetchMemberContent(name,kind,p));console.log('PASS member 1 exact public content endpoints, long selection and bounded inputs')
state.dispatch=async()=>page([{...article,anonymous:true}]);await assert.rejects(api.fetchMemberContent('target','home'));state.dispatch=async()=>page([{...article,author:{...user,userName:'other'}}]);await assert.rejects(api.fetchMemberContent('target','home'));state.dispatch=async()=>page([article,article]);await assert.rejects(api.fetchMemberContent('target','home'));state.dispatch=dispatch;console.log('PASS member 2 rejects anonymous, wrong author and duplicate content identities')
result=await api.fetchMemberContent('target','comments');assert.equal(result.comments[0].comment.commentContent,'');assert.ok(!JSON.stringify(result).includes('DO_NOT_SHOW'));assert.equal(result.comments[0].articleId,'101');state.dispatch=async()=>page([{...comment,articleId:'102'}]);await assert.rejects(api.fetchMemberContent('target','comments'));state.dispatch=dispatch;console.log('PASS member 3 private comment content omitted and linked article identity verified')
assert.equal((await api.fetchMemberContent('target','breezemoons')).moons[0].id,'301');assert.equal((await api.fetchMemberMoon('target','301')).id,'301');await assert.rejects(api.fetchMemberMoon('second','301'));console.log('PASS member 4 paginated moons and exact deep link reject mismatched author')
let v=mount();await tick();assert.match(v.text(),/真实文章/);assert.match(v.text(),/昵称 <b>文本/);assert.ok(!v.text().includes('DO_NOT_SHOW'));assert.ok(!find(v.root,n=>n.tag==='b'));assert.ok(!v.text().includes('离线'));assert.ok(!v.text().includes('黑客'));assert.match(v.text(),/共\s*21\s*条/);v.app.unmount();console.log('PASS member 5 actual guest page uses public profile and content without fake status or sensitive fields')
v=mount();await tick();fail=true;await click(v,'下一页用户内容');await tick();assert.match(v.text(),/content503/);assert.ok(v.text().includes('真实文章'));assert.match(v.text(),/第\s*1\s*页/);assert.ok(v.text().includes('昵称'));fail=false;await click(v,'重试用户内容');await tick();assert.ok(state.calls.at(-1).path.includes('p=2'));assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页用户内容').props.disabled);v.app.unmount();console.log('PASS member 6 independent content failure keeps the confirmed rows and original-page retry reaches true last page')
route.meta.memberTab='comments';v=mount();await tick();assert.match(v.text(),/评论正文当前不可见/);assert.ok(!v.text().includes('DO_NOT_SHOW'));assert.ok(find(v.root,n=>n.props?.href==='/article/101?comment=201#comment201'));v.app.unmount();route.meta.memberTab='home';console.log('PASS member 7 actual comment page keeps article anchor and hides unauthorized private body')
let releases=[];state.dispatch=path=>new Promise(resolve=>releases.push({path,resolve}));v=mount();await tick();const old=[...releases];state.dispatch=dispatch;route.params.userName='second';await tick();for(const r of old)r.resolve(r.path.endsWith('target?includeLoginTime=true')?env({...user,userNickname:'STALE_PROFILE'}):page([{...article,title:'STALE_ARTICLE'}]));await tick();assert.ok(!v.text().includes('STALE_'));v.app.unmount();route.params.userName='target';console.log('PASS member 8 late prior-target profile and content cannot overwrite current user')
v=mount();await tick();v.user.accessToken='A';v.user.account={oId:'1'};await tick();await click(v,'下一页用户内容');await tick();v.user.accessToken='B';await tick();assert.ok(state.calls.at(-1).path.includes('p=2'));v.user.accessToken=null;v.user.account=null;state.context++;await tick();assert.ok(state.calls.at(-1).path.includes('p=1'));v.app.unmount();console.log('PASS member 9 token rotation keeps page and logout resets public resources')
state.dispatch=async path=>path.endsWith('/target?includeLoginTime=true')?env(user):page([],1,0);v=mount();await tick();assert.match(v.text(),/共\s*0\s*条/);assert.ok(find(v.root,n=>n.tag==='button'&&text(n).trim()==='下一页用户内容').props.disabled);v.app.unmount();state.dispatch=dispatch;console.log('PASS member 10 empty public list preserves true zero and no next-page loop')
state.ssr=true;state.boot={...user,userPhone:undefined};const app=createSSRApp(Page);app.use(createPinia());const before=state.calls.length,html=await renderToString(app);assert.equal(state.calls.length,before);assert.match(html,/昵称 &lt;b&gt;文本/);assert.match(html,/最后登录时间/);assert.ok(!html.includes('DO_NOT_SHOW'));state.boot=null;state.ssr=false;console.log('PASS member 11 SSR public boot renders escaped profile without private client reads')
assert.ok(!/fetchUserProfile|fetchMembership|apiKey|readCache|MedalIcon|userPoint|userRole|userOnlineFlag|userNo/.test(source));assert.ok(source.includes('lang="scss"'));const entry=await fs.readFile('src/entry-server.ts','utf8');assert.ok(entry.includes('await fetchPublicUser(decodeURIComponent(memberMatch[1]), undefined, { includeLoginTime: true })'));const payload=await fs.readFile('src/seo/payload.ts','utf8');assert.ok(payload.includes('decodePublicUser(member, userName)'));const publicUser = await import(mods['v3-public-user']);assert.equal(publicUser.decodePublicUser({...user,userLatestLoginTime:1794960000000},'target').userLatestLoginTime,1794960000000);assert.equal(publicUser.decodePublicUser({...user,userLatestLoginTime:0},'target').userLatestLoginTime,undefined);console.log('PASS member 12 legacy full-user/cache/member-image reads removed and SSR payload reprojects public whitelist')
state.dispatch=()=>new Promise(resolve=>releases.push({resolve}));releases=[];v=mount();await tick();v.app.unmount();for(const r of releases)r.resolve(env(user));await tick();assert.equal(v.root.children.length,0);console.log('PASS member 13 unmount rejects late public resources')
state.dispatch=dispatch;v=mount();await tick();const avatar=find(v.root,n=>n.tag==='img'&&n.props?.class==='member-avatar');assert.ok(avatar);assert.equal(typeof avatar.props.onError,'function','Profile avatar has no load-failure fallback');let imageSource=avatar.props.src,writes=0;const originalAvatar=user.userAvatarURL;const image={getAttribute:name=>name==='src'?imageSource:null,set src(value){imageSource=value;writes++}};avatar.props.onError({currentTarget:image});assert.equal(imageSource,'/images/user-thumbnail.png');assert.equal(writes,1);avatar.props.onError({currentTarget:image});assert.equal(writes,1);assert.equal(user.userAvatarURL,originalAvatar);v.app.unmount();console.log('PASS member 14 actual profile avatar failure selects local default once without changing the saved public URL or retrying a broken default')

state.dispatch=dispatch;v=mount();await tick();assert.match(v.text(),/12,345/);assert.match(v.text(),/1天 1小时/);const background=find(v.root,n=>String(n.props?.class||'').includes('profile-cover'));assert.equal(background.props.style.backgroundImage,'url("'+user.cardBg+'")');assert.ok(String(background.props.class).includes('has-background'));v.app.unmount();console.log('PASS member 15 actual profile card renders current public balance, online minutes and unmodified signed custom background');
state.boot={...user};const hydratedCalls=state.calls.length;v=mount();await tick();assert.ok(v.text().includes('昵称 <b>文本'));assert.ok(!state.calls.slice(hydratedCalls).some(r=>r.path==='/api/v3/users/target?includeLoginTime=true'));state.boot=null;
v.user.accessToken='reader';v.user.account={oId:'1'};await tick();let finishProfile;state.dispatch=path=>path==='/api/v3/users/target?includeLoginTime=true'?new Promise(resolve=>finishProfile=resolve):dispatch(path);v.user.accessToken='rotated';await tick();assert.ok(v.text().includes('昵称 <b>文本'));finishProfile(env({...user,userNickname:'轮换后昵称'}));await tick();assert.ok(v.text().includes('轮换后昵称'));v.app.unmount();state.dispatch=dispatch;console.log('PASS member 16 mounted guest bootstrap skips duplicate profile read and ordinary token rotation keeps visible profile while revalidating')

assert.ok(state.saved && !Object.hasOwn(state.saved,'userLatestLoginTime'))
state.snapshot={...user,userLatestLoginTime:1794960000000}
let completeSnapshotRead
state.dispatch=path=>path==='/api/v3/users/target?includeLoginTime=true'?new Promise(resolve=>{completeSnapshotRead=resolve}):dispatch(path)
v=mount();await tick()
assert.ok(!v.text().includes('最后登录时间'),'缓存中的上次登录时间不展示')
completeSnapshotRead(env(user));await tick()
assert.match(v.text(),/最后登录时间/,'有效的最新接口字段合并进缓存卡片')
v.app.unmount();state.snapshot=null;state.dispatch=dispatch
console.log('PASS member login time renders from the target profile without persisting timestamp in the public card cache')

const now = 1_800_000_000_000
const limited = {serverNow:now,aquariumUntil:now+90*86400000,nightVoyageUntil:now+86400000,moonrise:true}
const decodeLimited = value => publicUser.decodePublicUser({...user,limited:value},'target').limited
assert.deepEqual(decodeLimited({...limited,unknown:'private',url:'external'}),limited)
assert.equal(decodeLimited({serverNow:now,moonrise:1,aquariumUntil:now,nightVoyageUntil:now-1}),undefined)
assert.equal(decodeLimited({...limited,serverNow:'invalid'}),undefined)
assert.deepEqual(decodeLimited({serverNow:now,aquariumUntil:Infinity,moonrise:true}),{serverNow:now,moonrise:true})
const hasDecoration = name => !!find(v.root,n=>String(n.props?.class||'').includes('profile-'+name))
const currentProfile = '/api/v3/users/target?includeLoginTime=true'
state.snapshot={...user,limited}
state.dispatch=path=>path===currentProfile?new Promise(resolve=>{completeSnapshotRead=resolve}):dispatch(path)
v=mount();await tick()
assert.ok(!hasDecoration('voyage') && !hasDecoration('aquarium'))
completeSnapshotRead(env({...user,limited}));await tick()
assert.ok(hasDecoration('voyage') && hasDecoration('aquarium'))
v.app.unmount();state.snapshot=null
console.log('PASS 限定展示过滤无效字段和过期资格，公开缓存不得恢复旧权益')
state.dispatch=path=>path===currentProfile?env({...user,limited}):dispatch(path)
v=mount();await tick()
assert.ok(!Object.hasOwn(state.saved,'limited'))
v.user.account={oId:'9'};v.user.accessToken='authenticated';await tick()
const readsBefore=state.calls.filter(r=>r.path===currentProfile).length
state.dispatch=path=>path===currentProfile?new Promise(resolve=>{completeSnapshotRead=resolve}):dispatch(path)
limitedShop.completed={kind:'wear',productId:'aquarium',version:1}
await tick()
assert.equal(state.calls.filter(r=>r.path===currentProfile).length,readsBefore+1)
assert.ok(!hasDecoration('aquarium'))
completeSnapshotRead(env({...user,limited:{serverNow:now,nightVoyageUntil:now+30}}));await tick()
assert.ok(!hasDecoration('aquarium') && hasDecoration('voyage'))
await new Promise(resolve=>setTimeout(resolve,50));await tick()
assert.ok(!hasDecoration('voyage'))
assert.equal(state.calls.filter(r=>r.path===currentProfile).length,readsBefore+1)
v.app.unmount();state.dispatch=dispatch
console.log('PASS 佩戴完成重读公开摘要，到期自动移除，个人资料不把限定存入持久缓存')
