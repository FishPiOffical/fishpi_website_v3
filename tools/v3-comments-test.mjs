import { articlePinFixtureImports } from './helpers/article-pin-fixture.mjs'
import { nicknameFixtureURL, nicknameFixtureCalls, nicknameFixtureStyles } from './helpers/v3-nickname-fixture.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc'
import { createRenderer, createSSRApp, h, nextTick, ref, reactive, computed } from 'vue'
import { createPinia, defineStore } from 'pinia'
import { renderToString } from '@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const url=s=>`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`
const avatarStyleURL=url(compile(await fs.readFile('src/utils/avatar.ts','utf8')))
const timeURL=url(compile(await fs.readFile('src/utils/time.ts','utf8')))
// 使用当前可见性提示组件，避免源码新增依赖后父级交互测试在导入阶段中断。
const visibilitySource=parse(await fs.readFile('src/components/comments/CommentVisibilityNotice.vue','utf8')).descriptor.template.content
const visibilityURL=url(compileTemplate({source:visibilitySource,id:'comment-visibility-test'}).code.replaceAll('from "vue"',`from '${import.meta.resolve('vue')}'`)+ '\nexport default {render}')
globalThis.__comments={context:1,requests:[],responses:[],dispatch:null,confirmations:[],confirmWork:async()=>true,balanceFails:false};const state=__comments
const http=url(`export class ApiError extends Error{constructor(message,status=0,code){super(message);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__comments.context}export async function request(path,init){const s=globalThis.__comments;s.requests.push({path,init});if(s.dispatch)return s.dispatch(path,init);const value=s.responses.shift();if(value instanceof Error)throw value;return value}`)
const replace=(source,pairs)=>{for(const [from,to]of [...articlePinFixtureImports, ...pairs])source=source.replaceAll(`from '${from}'`,`from '${to}'`).replaceAll(`from "${from}"`,`from '${to}'`).replaceAll(`import('${from}')`,`import('${to}')`);return source}
const contentSource=compile(await fs.readFile('src/api/v3-content.ts','utf8')).replace("from './http'",`from '${http}'`),contentURL=url(contentSource)
const apiURL=url(replace(compile(await fs.readFile('src/api/v3-comments.ts','utf8')),[['./http',http],['./v3-content',contentURL]])),api=await import(apiURL),{ApiError}=await import(http),env=data=>({code:0,data})
globalThis.__commentsAPI=api
const contentWithParagraphs=await import(url(contentSource.replace("import('./v3-comments')",'Promise.resolve(globalThis.__commentsAPI)')))
const auth=defineStore('comments-auth',()=>{const accessToken=ref('A'),account=ref({oId:'1',userName:'owner'});return{accessToken,account,apiKey:ref(null),isLoggedIn:computed(()=>!!accessToken.value&&!!account.value),async reloadAccount(){if(state.balanceFails)throw Error('balance failed')}}})
globalThis.__commentsAuth=auth
const authURL=url('export const useAuthStore=globalThis.__commentsAuth'),keys=url(`let n=0;export function profileOperationKey(){return 'comment-key-'+(++n)}`),dialogURL=url('export async function fpConfirm(options){const s=globalThis.__comments;s.confirmations.push(options);return s.confirmWork(options)}')
const storeSource=compile((await fs.readFile('src/stores/v3Comments.ts','utf8')).replaceAll('import.meta.env.SSR','false'))
const {useV3CommentsStore}=await import(url(replace(storeSource,[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-comments',apiURL],['@/api/v3-profile',keys],['@/composables/useDialog',dialogURL],['@/stores/auth',authURL]])))
globalThis.__commentsStore=useV3CommentsStore
const storeURL=url('export const useV3CommentsStore=globalThis.__commentsStore'),noopURL=url('export default {render(){return null}}')
function sfc(source,pairs){return url(replace(compile(compileScript(parse(source).descriptor,{id:'comments-test',inlineTemplate:true}).content),[['@/utils/time',timeURL],['@/components/comments/CommentVisibilityNotice.vue',visibilityURL],['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],...pairs]))}
const markdownURL=url(`import {h} from '${import.meta.resolve('vue')}';export default{props:['modelValue'],emits:['update:modelValue','submit'],setup(props,{emit,expose}){expose({flush:()=>props.modelValue});return()=>h('textarea',{value:props.modelValue,'onUpdate:modelValue':v=>emit('update:modelValue',v)})}}`)
const chatShortcutURL=url(compile(await fs.readFile('src/utils/chatSendShortcut.ts','utf8')))
const chatURL=sfc(await fs.readFile('src/components/ChatComposer.vue','utf8'),[['@/components/EmojiPicker.vue',noopURL],['@/components/MarkdownEditor.vue',markdownURL],['@/utils/chatSendShortcut',chatShortcutURL]])
const component=(await import(sfc(await fs.readFile('src/components/articles/CommentComposer.vue','utf8'),[['@/api/http',http],['@/api/v3-comments',apiURL],['@/stores/auth',authURL],['@/stores/v3Comments',storeURL],['@/components/ChatComposer.vue',chatURL]]))).default
const insert=(node,parent,anchor)=>{if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}const i=anchor?parent.children.indexOf(anchor):-1;parent.children.splice(i<0?parent.children.length:i,0,node);node.parent=parent}
const renderer=createRenderer({patchProp(el,k,old,v){el.props[k]=v},insert,remove(node){if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}},createElement(tag){return{tag,tagName:tag.toUpperCase(),get options(){return this.children.filter(c=>c.tag==='option')},children:[],props:{},value:'',addEventListener(){},removeEventListener(){},getRootNode(){return{activeElement:null}},getAttribute(k){return this.props[k]??null},querySelectorAll(){return[]},scrollIntoView(){}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const s=n.parent?.children||[];return s[s.indexOf(n)+1]||null},insertStaticContent(text,parent,anchor){const n={text,children:[]};insert(n,parent,anchor);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' ')
const find=(n,fn)=>fn(n)?n:(n.children||[]).map(c=>find(c,fn)).find(Boolean)
const tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();await nextTick()}

function mount(pinia=createPinia(),props={articleId:'2'}){const config=reactive({...props}),root={children:[]},app=renderer.createApp({render:()=>h(component,{...config})});app.use(pinia);const user=auth(pinia);app.mount(root);return{root,app,user,props:config,text:()=>text(root)}}
const click=(view,label)=>{const button=find(view.root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(button,'Missing '+label+' actual '+view.text());assert.ok(!button.props.disabled,'Disabled '+label);button.props.onClick()}
const input=(view,value)=>{const node=find(view.root,n=>n.tag==='textarea');assert.ok(node);node.props['onUpdate:modelValue'](value)}
const page=(list,p=1,size=50,total=list.length)=>({list,pagination:{p,size,total,pageCount:Math.ceil(total/size)}})
const anchor='a'.repeat(64),author={id:'1',userName:'owner',userNickname:'Owner',userAvatarURL:''},comment={id:'3',articleId:'2',parentId:'',content:'  Markdown original  ',contentHtml:'<p>rendered</p>',contentVisible:true,createdAt:1,anonymous:false,author,type:1,paragraph:{id:anchor,state:'active',kind:'paragraph',index:0}}
for(const value of ['', ' '.repeat(2),'x'.repeat(4097),String.fromCharCode(1),String.fromCharCode(0xd800),'　'])assert.throws(()=>api.commentContent(value),e=>e.status===422)
assert.equal(api.commentContent('  **原文**\n'), '  **原文**\n');assert.equal(api.commentContent('😀'.repeat(2048)).length,4096)
for(const bad of [{content:'x',visible:'false'},{content:'x',parentId:0},{content:'x',paragraphId:'bad'},{content:'x',extra:1}])assert.throws(()=>api.commentInput('create',bad))
for(const [operation,method]of [['create','POST'],['update','PUT'],['delete','DELETE']]){state.responses.push(env(operation==='delete'?{id:'3',removed:true}:{id:'3',permalink:'/article/2#comment3'}));await api.writeV3Comment({operation,articleId:'2',id:operation==='create'?'':'3',input:{content:'  raw  '},key:'same-key'});const req=state.requests.at(-1);assert.equal(req.init.method,method);assert.equal(req.path,operation==='create'?'/api/v3/articles/2/comments':'/api/v3/comments/3');assert.equal(req.init.headers['Idempotency-Key'],'same-key');if(operation!=='delete')assert.equal(JSON.parse(req.init.body).content,'  raw  ')}
console.log('PASS comments 1 raw Markdown/UTF16/control validation, exact POST/PUT/DELETE and no implicit trimming')
state.responses.push(env(comment));assert.equal(await api.readV3CommentSource('3','2'),comment.content)
for(const bad of [{...comment,articleId:'4'},{...comment,contentVisible:false}, {...comment,id:'4'}]){state.responses.push(env(bad));await assert.rejects(api.readV3CommentSource('3','2'))}
state.responses.push(env({...page([{id:anchor,state:'active',commentCount:2}]),contentHtml:'<p data-long-paragraph-id="'+anchor+'">body</p>'}))
const anchored = await api.v3ParagraphContent('2')
assert.match(anchored.html, /data-long-paragraph-id/)
const beforeSummary = state.requests.length
assert.deepEqual(await api.fetchV3ParagraphSummary('2', anchored.firstPage), [{ paragraphId: anchor, commentCount: 2 }])
await assert.rejects(api.fetchV3ParagraphSummary('3', anchored.firstPage), e => e.status === 502)
assert.equal(state.requests.length, beforeSummary)
state.responses.push(env(page([{id:anchor,state:'active',commentCount:2}])));assert.deepEqual(await api.fetchV3ParagraphSummary('2'),[{paragraphId:anchor,commentCount:2}])
state.responses.push(env(page([{...comment,contentVisible:false,contentHtml:'SECRET',content:'SECRET',anonymous:true,author:{...author,id:'real-hidden'}}],1,20)));const flat=await api.fetchV3ParagraphComments('2',anchor);assert.equal(flat.commentThreadParents[0].commentContent,'');assert.equal(flat.commentThreadParents[0].commentAuthorId,'');assert.equal(flat.commentThreadParents[0].commentContentVisible,false)
state.responses.push(env(page([{...comment,articleId:'9'}],1,20)));await assert.rejects(api.fetchV3ParagraphComments('2',anchor))
console.log('PASS comments 2 source/paragraph binding, anchored HTML, flat pages and hidden/anonymous projection')
let pinia=createPinia(),owner=auth(pinia),store=useV3CommentsStore(pinia);state.responses.push(Error('lost'));assert.equal(await store.save('2',{content:'raw',anonymous:true,visible:true,parentId:'3',paragraphId:anchor}),false);const original=JSON.stringify(store.pending);owner.accessToken='B';assert.equal(JSON.stringify(store.pending),original);assert.equal(await store.save('2',{content:'other'}),false)
state.responses.push(new ApiError('denied',403));await store.retry();assert.equal(JSON.stringify(store.pending),original);state.responses.push(env({id:'4',permalink:'/article/2#comment4'}));await store.retry();assert.equal(store.pending,null);assert.equal(store.completed.input.anonymous,true);assert.equal(state.requests.at(-1).init.headers['Idempotency-Key'],JSON.parse(original).key);assert.deepEqual(JSON.parse(state.requests.at(-1).init.body),JSON.parse(original).input)
console.log('PASS comments 3 real Pinia preserves original full input/key across rotation/recovery 4xx and blocks competing command')
let release;state.dispatch=()=>new Promise(resolve=>release=resolve);const flight=store.save('2',{content:'late'});await tick();state.context++;owner.accessToken=null;owner.account=null;release(env({id:'5',permalink:'/article/2#comment5'}));await flight;assert.equal(store.pending,null);assert.equal(store.completed,null);state.dispatch=null
console.log('PASS comments 4 logout clears private input; late completion cannot revive previous identity')
let writes=[],receipts=new Map(),lose=true;state.dispatch=async(path,init)=>{if(init?.method){writes.push({path,init});const key=init.headers['Idempotency-Key'];if(receipts.has(key))return env(receipts.get(key));const result={id:'4',permalink:'/article/2#comment4'};receipts.set(key,result);if(lose){lose=false;throw Error('响应丢失')}return env(result)}return env(comment)};pinia=createPinia();let view=mount(pinia);await tick();input(view,'  actual SFC draft  ');await tick();click(view,'发表评论');await tick();assert.match(view.text(),/结果待确认/);const body=writes[0].init.body,key=writes[0].init.headers['Idempotency-Key'];view.app.unmount();view=mount(pinia,{articleId:'9'});await tick();assert.match(view.text(),/所属文章 2/);click(view,'恢复本次评论操作');await tick();assert.equal(writes[1].init.body,body);assert.equal(writes[1].init.headers['Idempotency-Key'],key);assert.equal(writes[1].path,'/api/v3/articles/2/comments');assert.equal(receipts.size,1);view.app.unmount()
console.log('PASS comments 5 actual composer/ChatComposer restore unknown publication at original article/body/key across SPA')
writes=[];state.confirmWork=async()=>false;view=mount();await tick();input(view,'cancel');await tick();click(view,'发表评论');await tick();assert.equal(writes.length,0);state.confirmWork=async()=>true;view.app.unmount()
state.dispatch=async(path,init)=>{if(init?.method){writes.push({path,init});return env({id:'3',permalink:'/article/2#comment3'})}return env(comment)};view=mount(createPinia(),{articleId:'2',editId:'3'});await tick();assert.equal(find(view.root,n=>n.tag==='textarea').props.value,comment.content);input(view,' edited raw ');await tick();click(view,'保存修改');await tick();assert.deepEqual(JSON.parse(writes[0].init.body),{content:' edited raw '});assert.equal(writes[0].init.method,'PUT');view.app.unmount()
console.log('PASS comments 6 cancelled confirmation sends nothing; editing reads raw source and omits visibility by default')
pinia=createPinia();store=useV3CommentsStore(pinia);let accept;state.confirmWork=options=>new Promise(resolve=>{accept=resolve;options.signal.addEventListener('abort',()=>resolve(false),{once:true})});const origin=Symbol('owner'),foreign=Symbol('other'),confirmation=store.save('2',{content:'cancel'},'',origin);await tick();const opts=state.confirmations.at(-1);store.cancelConfirmation(foreign);assert.equal(opts.signal.aborted,false);store.cancelConfirmation(origin);assert.equal(opts.signal.aborted,true);accept(true);assert.equal(await confirmation,false);assert.equal(store.pending,null)
state.confirmWork=async()=>true;state.dispatch=null;state.responses.push(Error('delete ACK lost'));await store.remove('2','3',origin);const deleteKey=store.pending.key;state.responses.push(env({id:'3',removed:true}));await store.retry();assert.equal(state.requests.at(-1).init.method,'DELETE');assert.equal(state.requests.at(-1).init.headers['Idempotency-Key'],deleteKey)
console.log('PASS comments 7 confirmation belongs to initiating form; unknown delete uses original DELETE/key without a new confirmation')
let ssrReads=0;state.dispatch=()=>{ssrReads++;throw Error('SSR')};const ssr=createSSRApp(component,{articleId:'2',editId:'3'});ssr.use(createPinia());await renderToString(ssr);assert.equal(ssrReads,0);const guest=createPinia();auth(guest).accessToken=null;view=mount(guest,{articleId:'2',editId:'3'});await tick();assert.equal(ssrReads,0);view.app.unmount()
console.log('PASS comments 8 SSR/anonymous composer never reads private source or writes')
state.dispatch=null;const detail={id:'2',title:'long',preview:'preview',tags:'',type:6,anonymous:false,author,createdAt:1,viewCount:1,commentCount:0,contentFormat:'markdown',content:'body',contentHtml:'unanchored',rewardPoint:0,rewarded:false,rewardContentHtml:''};state.responses.push(env(detail),env(page([],1,20)),env({...page([]),contentHtml:'<p data-long-paragraph-id="'+anchor+'">anchored</p>'}));assert.match((await contentWithParagraphs.v3Article('2')).articleContent,/data-long-paragraph-id/)
const article=await fs.readFile('src/views/ArticleView.vue','utf8'),long=await fs.readFile('src/components/articles/LongArticleReader.vue','utf8'),legacy=await fs.readFile('src/api/fishpi.ts','utf8');assert.ok(article.includes('ref="composerRef"')&&article.includes('commentWrites.remove(')&&article.includes('commentRefreshError')&&article.includes('if(force)'));assert.ok(long.includes('fetchV3ParagraphComments')&&long.includes('重读段评'));for(const name of ['postComment','removeComment','updateComment','fetchCommentContent','fetchParagraphComments','fetchParagraphCommentSummary'])assert.ok(!legacy.includes(`function ${name}(`))
console.log('PASS comments 9 real long article adapter gets anchored HTML, ordinary/long integration and legacy wrapper removal')

const route=reactive({params:{id:'2'},fullPath:'/article/2'});globalThis.__commentRoute=route
const routerURL=url(`import {h} from '${import.meta.resolve('vue')}';export function useRoute(){return globalThis.__commentRoute}export function useRouter(){return {replace:async target=>{if(globalThis.__ownerNavigationFail)throw Error('navigation failed');globalThis.__commentNavigation=target}}}export const RouterLink={props:['to'],setup(_,{slots}){return()=>h('a',slots.default?.())}}`)
const itemURL=sfc(await fs.readFile('src/components/CommentItem.vue','utf8'),[['@/components/articles/RevisionHistory.vue',noopURL],['@/components/articles/ArticleInteraction.vue',noopURL],['@/components/user/VipNickname.vue',nicknameFixtureURL],['vue-router',routerURL],['@/components/V3ReactionBar.vue',noopURL],['@/components/ReportDialog.vue',noopURL],['@/components/ImageLightbox.vue',noopURL],['@/components/medal/MedalList.vue',noopURL]])
const composerURL=sfc(await fs.readFile('src/components/articles/CommentComposer.vue','utf8'),[['@/api/http',http],['@/api/v3-comments',apiURL],['@/stores/auth',authURL],['@/stores/v3Comments',storeURL],['@/components/ChatComposer.vue',chatURL]])
const fishpiURL=url(`export const fetchArticle=(...a)=>globalThis.__parentFetch(...a);export async function fetchArticleHeat(){return 0}export async function fetchRandomArticles(){return []}export async function fetchArticleRevision(){return{}}export async function fetchArticleRevisions(){return []}export async function previewMarkdown(){return ''}export async function thankComment(){}export async function toggleReaction(){}export async function acceptComment(){}export async function voteComment(){}export function applyReactionPayload(){}`)
const seoURL=url(`export const SITE_DEFAULT_DESC='';export function absoluteUrl(value){return 'http://local'+value}export function stripHtml(value){return value||''}`),pageSeoURL=url('export function usePageSeo(){}'),payloadURL=url('export function consumeArticlePayload(){return null}'),textURL=url("export function articleTitle(a){return a.articleTitle||''}")
const layoutURL=url(`import {defineStore} from '${import.meta.resolve('pinia')}';import {ref} from '${import.meta.resolve('vue')}';export const useLayoutStore=defineStore('test-comment-layout',()=>({immersive:ref(false)}))`)
const reusableURL=url(replace(compile(await fs.readFile('src/utils/reusableTemplate.ts','utf8')),[['@/utils/avatar',avatarStyleURL],['vue',import.meta.resolve('vue')]])),cacheURL=url(compile((await fs.readFile('src/utils/swr.ts','utf8')).replaceAll('import.meta.env.SSR','false')))
const parentSource=(await fs.readFile('src/views/ArticleView.vue','utf8')).replaceAll('import.meta.env.SSR','false')
const reactionStoreURL=url('export function useV3ReactionsStore(){return {invalidate(){}}}');
const articleRealtimeURL=url('export function subscribeArticleChanges(id,changed){globalThis.__articleSubscription={id,changed,closed:false};return()=>{globalThis.__articleSubscription.closed=true}}'),articleHeatURL=url('export async function articleHeat(){return 3}')
// The fixture supplies a snapshot of both resources. Exercise the production
// parent with separate body and comment projections, including page-only reads.
const splitContentURL=url(`
  export async function v3ArticleBody(id, interactions) {
    const {articleComments, pagination, ...body} = await globalThis.__parentFetch(id, 1, interactions)
    return body
  }
  export async function v3ArticleComments(id, page) {
    const {articleComments, pagination} = await (globalThis.__commentPageFetch ?? globalThis.__parentFetch)(id, page)
    return {articleComments, pagination}
  }
  export async function v3ArticleAnchors() { throw Error('unexpected long article') }
`)
const parentPairs=[['@/api/v3-content',splitContentURL],['@/api/v3-realtime',articleRealtimeURL],['@/api/v3-article-heat',articleHeatURL],['@/api/http',http],['@/stores/v3Reactions',reactionStoreURL],['@/components/user/VipNickname.vue',nicknameFixtureURL],['vue-router',routerURL],['@/utils/text',textURL],['@/api/fishpi',fishpiURL],['@/stores/auth',authURL],['@/stores/v3Comments',storeURL],['@/seo/site',seoURL],['@/composables/usePageSeo',pageSeoURL],['@/seo/payload',payloadURL],['@/stores/layout',layoutURL],['@/utils/reusableTemplate',reusableURL],['@/utils/swr',cacheURL],['@/components/CommentItem.vue',itemURL],['@/components/articles/CommentComposer.vue',composerURL]]
parentPairs.push(['@/composables/useArticleViewActivity',url('export function useArticleViewActivity() {}')])
parentPairs.push(['@/utils/markdownEditorAssets',url(compile(await fs.readFile('src/utils/markdownEditorAssets.ts','utf8')))])
for(const name of ['articles/ArticleCommentLocation','discovery/RandomArticles','articles/ArticleOwnerActions','articles/RevisionHistory','articles/ContentRelationButton','articles/ArticleInteraction','medal/MedalList','V3ReactionBar','ReportDialog','FpLoading','ArticleSkeleton','ImageLightbox','articles/LongArticleReader'])parentPairs.push(['@/components/'+name+'.vue',noopURL])
// 浏览器验证弹窗和焦点。这里仅替代自定义渲染器不支持的 body Teleport。
const quickReplyURL=url("export default { props: ['open', 'modalOnly'], emits: ['close'], setup(_, { slots }) { return () => slots.default?.() } }")
parentPairs.push(['@/components/articles/QuickReplyPanel.vue',quickReplyURL])
const threadRepliesURL=sfc(await fs.readFile('src/components/articles/ArticleThreadReplies.vue','utf8'),[['@/api/http',http],['@/api/v3-content',contentURL]])
parentPairs.push(['@/components/articles/ArticleThreadReplies.vue',threadRepliesURL],['@/utils/articleCode',url('export const vArticleCode = {}')])
const parent=(await import(sfc(parentSource,parentPairs))).default
const actualWebSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};globalThis.location={protocol:'http:',host:'local'}
const actualWindow=globalThis.window
globalThis.window={addEventListener(){},removeEventListener(){}}
let records=[],parentReadFail=false,reads=0;globalThis.__parentFetch=async()=>{reads++;if(parentReadFail)throw Error('列表503');return{oId:'2',articleTitle:'实际文章页联动',articleCommentable:true,articleStatement:0,articleType:0,articleContent:'<p>正文</p>',articleTags:'',articleAuthorId:'9',articleAuthorName:'other',articleRewardPoint:0,articleCommentCount:records.length,articleComments:records.map(x=>({...x})),pagination:{paginationCurrentPageNum:1,paginationPageCount:1}}}
state.confirmWork=async()=>true;writes=[];state.dispatch=async(path,init)=>{if(init?.method){writes.push({path,init});if(init.method==='POST'){records=[{oId:'3',commentAuthorId:'1',commentAuthorName:'owner',commentContent:'<p>已发布</p>',commentContentVisible:true}];parentReadFail=true;return env({id:'3',permalink:'/article/2#comment3'})}if(init.method==='PUT'){records[0].commentContent='<p>已编辑</p>';return env({id:'3',permalink:'/article/2#comment3'})}records=[];return env({id:'3',removed:true})}return env(comment)}
function mountParent(){const root={children:[]},app=renderer.createApp(parent),pinia=createPinia();app.use(pinia);app.mount(root);return{root,app,user:auth(pinia),text:()=>text(root)}}
view=mountParent();await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));click(view,'写回复');await tick();input(view,'实际联动发布');await tick();click(view,'发表评论');await tick();assert.equal(writes.length,1);assert.match(view.text(),/操作已确认，评论重新读取失败：列表503/);const afterWriteReads=reads;parentReadFail=false;click(view,'重读评论');await tick();assert.equal(writes.length,1);assert.ok(reads>afterWriteReads);assert.ok(find(view.root,n=>n.props?.innerHTML==='<p>已发布</p>'))
console.log('PASS comments 10 actual ArticleView + CommentItem + Composer + ChatComposer: committed post/read503 exposes GET-only recovery and current server comment')
click(view,'编辑');await tick();input(view,'实际联动编辑');await tick();click(view,'保存修改');await tick();assert.equal(writes.at(-1).init.method,'PUT');assert.ok(find(view.root,n=>n.props?.innerHTML==='<p>已编辑</p>'));click(view,'删除');await tick();assert.equal(writes.at(-1).init.method,'DELETE');assert.match(view.text(),/暂无回帖/);assert.equal(writes.length,3);view.app.unmount();globalThis.WebSocket=actualWebSocket
console.log('PASS comments 11 actual article owner edit/source/PUT/current GET and confirmed delete/current list, no optimistic receipt content')
function findAll(node,predicate){return [...(predicate(node)?[node]:[]),...(node.children||[]).flatMap(c=>findAll(c,predicate))]}
writes=[];state.dispatch=async(path,init)=>{writes.push({path,init});return env({id:'4',permalink:'https://untrusted.example/no-navigation',userPhone:'private'})};view=mount(createPinia(),{articleId:'2',parentId:'3',paragraphId:anchor,replyLabel:'<b>literal label</b>'});await tick();const checks=findAll(view.root,n=>n.tag==='input'&&n.props.type==='checkbox');assert.equal(checks.length,2);checks[0].props['onUpdate:modelValue'](true);checks[1].props['onUpdate:modelValue'](true);input(view,'<img onerror=literal> **Markdown**');await tick();click(view,'发表评论');await tick();assert.deepEqual(JSON.parse(writes[0].init.body),{content:'<img onerror=literal> **Markdown**',anonymous:true,visible:true,parentId:'3',paragraphId:anchor});assert.ok(!view.text().includes('untrusted.example'));assert.ok(!find(view.root,n=>n.props?.innerHTML));view.app.unmount()
console.log('PASS comments 12 actual anonymous/private/reply/paragraph form fields, literal text and no navigation to receipt-supplied URL')
let sourceFail=true;writes=[];state.dispatch=async(path,init)=>{if(init?.method){writes.push({path,init});return env({id:'3',permalink:'/article/2'})}if(sourceFail)throw new ApiError('原文503',503);return env(comment)};view=mount(createPinia(),{articleId:'2',editId:'3'});await tick();assert.match(view.text(),/原文503/);assert.ok(!find(view.root,n=>n.tag==='textarea'));sourceFail=false;click(view,'重读评论原文');await tick();const select=find(view.root,n=>n.tag==='select');select.props['onUpdate:modelValue']('all');input(view,'explicit public');await tick();click(view,'保存修改');await tick();assert.deepEqual(JSON.parse(writes[0].init.body),{content:'explicit public',visible:false});view.app.unmount()
console.log('PASS comments 13 source failure never supplies fake edit text; explicit retry/edit visibility change sends only intended fields')
let sourceRelease;state.dispatch=()=>new Promise(resolve=>sourceRelease=resolve);view=mount(createPinia(),{articleId:'2',editId:'3'});await tick();assert.ok(sourceRelease);state.context++;view.user.accessToken=null;view.user.account=null;sourceRelease(env({...comment,content:'旧账号私密原文'}));await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));assert.ok(!view.text().includes('旧账号私密原文'));view.app.unmount()
console.log('PASS comments 14 delayed raw edit source is discarded on logout/identity change')
writes=[];state.dispatch=async(path,init)=>{writes.push({path,init});return env({id:'4',permalink:'/article/2'})};state.confirmWork=options=>new Promise(resolve=>options.signal.addEventListener('abort',()=>resolve(false),{once:true}));view=mount(createPinia(),{articleId:'2',parentId:'3',paragraphId:anchor});await tick();input(view,'target bound');await tick();click(view,'发表评论');await tick();const targetProof=state.confirmations.at(-1);view.props.parentId='4';await tick();assert.equal(targetProof.signal.aborted,true);assert.equal(writes.length,0);view.app.unmount();state.confirmWork=async()=>true
console.log('PASS comments 15 changing the reply/paragraph target aborts the pending confirmation and cannot post to the prior target')
state.dispatch=null;state.responses.push(env(page([{id:anchor,state:'active',commentCount:0}],1,50,2)));await assert.rejects(api.fetchV3ParagraphSummary('2'),e=>e.status===502)
const fifty=Array.from({length:50},(_,i)=>({id:i.toString(16).padStart(64,'0'),state:'active',commentCount:0}));state.responses.push(env(page(fifty,1,50,51)),env(page([],2,50,50)));await assert.rejects(api.fetchV3ParagraphSummary('2'),e=>e.status===503)
state.responses.push(env({ ...page(fifty, 1, 50, 51), contentHtml: '<p>长篇</p>' }),
  env(page([{ id: 'f'.repeat(64), state: 'active', commentCount: 6 }], 2, 50, 51)))
const longPage = await api.v3ParagraphContent('2')
const pageCalls = state.requests.length
assert.equal((await api.fetchV3ParagraphSummary('2', longPage.firstPage)).length, 51)
assert.equal(state.requests.length, pageCalls + 1)
assert.match(state.requests.at(-1).path, /paragraphs\?p=2&size=50$/)
await assert.rejects(api.fetchV3ParagraphSummary('2', longPage.firstPage, AbortSignal.abort()), { name: 'AbortError' })
assert.equal(state.requests.length, pageCalls + 1)
const itemComponent=(await import(itemURL)).default,privateSSR=createSSRApp(itemComponent,{comment:{oId:'3',commentAuthorName:'匿名用户',commentAuthorId:'',commentContent:'SECRET PRIVATE HTML',commentContentVisible:false}});const privateMarkup=await renderToString(privateSSR);assert.match(privateMarkup,/class="comment-visibility-notice" role="note" aria-label="系统提示：评论正文当前不可见"/);assert.match(privateMarkup,/>评论正文当前不可见<\/span>/);assert.ok(!privateMarkup.includes('SECRET'));assert.ok(!privateMarkup.includes('<a'))
console.log('PASS comments 16 inconsistent/incomplete paragraph directories fail explicitly; actual anonymous/private CommentItem never emits hidden HTML or a fake member link')
// User-facing ArticleView never exposes or fetches revision history, including after token rotation.
const savedSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};records=[];parentReadFail=false;reads=0;(await import(cacheURL)).clearCache();let historyRequests=0;state.dispatch=path=>{if(path.includes('/revisions'))historyRequests++;return env({})}
const historyRoot={children:[]},historyPinia=createPinia(),historyApp=renderer.createApp(parent);historyApp.use(historyPinia);historyApp.mount(historyRoot);const historyView={root:historyRoot,text:()=>text(historyRoot)};await tick();assert.ok(!historyView.text().includes('修订历史'));assert.ok(!historyView.text().includes('读取最新内容'));const priorParentReads=reads;auth(historyPinia).accessToken='normally-rotated';await tick();assert.ok(reads>priorParentReads);assert.ok(!historyView.text().includes('修订历史'));assert.equal(historyRequests,0);historyApp.unmount();globalThis.WebSocket=savedSocket
console.log('PASS comments 17 actual signed-in ArticleView hides revision/update controls and never reads history across normal token rotation')

// Exercise owner outcomes through the production parent, keeping the independent owner state machine in its own runner.
const ownerStub=url(`import {h} from '${import.meta.resolve('vue')}';export default {props:['articleId'],emits:['changed','deleted'],setup(p,{emit}){return()=>h('div',[h('button',{onClick:()=>emit('changed',p.articleId)},'fixture owner changed'),h('button',{onClick:()=>emit('deleted',p.articleId)},'fixture owner deleted')])}}`)
const ownerPairs=parentPairs.filter(([name])=>name!=='@/components/articles/ArticleOwnerActions.vue');ownerPairs.push(['@/components/articles/ArticleOwnerActions.vue',ownerStub]);const ownerParent=(await import(sfc(parentSource,ownerPairs))).default
const beforeOwnerSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};globalThis.__ownerNavigationFail=true;let ownerReads=0,ownerReadFail=false;
globalThis.__parentFetch=async()=>{ownerReads++;if(ownerReadFail)throw Error('read failed');return{oId:'2',articleTitle:'Owner article',articleType:0,articleContent:'<p>owner body marker</p>',articleTags:'',articleAuthorId:'9',articleAuthorName:'owner',isMyArticle:true,articleRewardPoint:0,articleCommentCount:0,articleComments:[],stick:{active:ownerReads>1,permanent:false,expiresAt:123},pagination:{paginationCurrentPageNum:1,paginationPageCount:1}}}
;(await import(cacheURL)).clearCache();const ownerRoot={children:[]},ownerApp=renderer.createApp(ownerParent);ownerApp.use(createPinia());ownerApp.mount(ownerRoot);const ownerView={root:ownerRoot,text:()=>text(ownerRoot)};await tick();assert.ok(!find(ownerRoot,n=>n.tag==='a'&&text(n)==='编辑'));ownerReadFail=true;click(ownerView,'fixture owner changed');await tick();assert.match(ownerView.text(),/置顶已确认，文章状态重新读取失败/);assert.ok(find(ownerRoot,n=>n.props?.innerHTML==='<p>owner body marker</p>'));const readAttempts=ownerReads;ownerReadFail=false;click(ownerView,'重读文章状态');await tick();assert.ok(ownerReads>readAttempts);assert.ok(!ownerView.text().includes('状态重新读取失败'));click(ownerView,'fixture owner deleted');await tick();assert.ok(!find(ownerRoot,n=>n.props?.innerHTML==='<p>owner body marker</p>'));assert.match(ownerView.text(),/文章已删除/);assert.ok(find(ownerRoot,n=>n.tag==='a'&&text(n).trim()==='返回首页'));assert.ok(!find(ownerRoot,n=>n.tag==='button'&&text(n)==='重新加载'));ownerApp.unmount();globalThis.WebSocket=beforeOwnerSocket;delete globalThis.__ownerNavigationFail
console.log('PASS comments 18 production article owner outcome: GET-only stick recovery, strict author ID, confirmed deletion removes body even if navigation fails')

// Real parent only consumes the invalidation; socket-supplied content cannot enter its article model.
globalThis.WebSocket=class{close(){}};let changedReads=0,denyChanged=false;
globalThis.__parentFetch=async()=>{changedReads++;if(denyChanged)throw new ApiError('not readable',404);return{oId:'2',articleTitle:'Changed article',articleType:0,articleContent:'<p>authorized current body</p>',articleTags:'',articleAuthorId:'9',articleAuthorName:'other',articleRewardPoint:0,articleCommentCount:0,articleComments:[],pagination:{paginationCurrentPageNum:1,paginationPageCount:1}}}
;(await import(cacheURL)).clearCache();view=mountParent();await tick();assert.equal(globalThis.__articleSubscription.id,'2');const beforeChanged=changedReads;globalThis.__articleSubscription.changed({commentContent:'SOCKET_SECRET'});await tick();assert.equal(changedReads,beforeChanged);assert.ok(!view.text().includes('SOCKET_SECRET'));assert.ok(!view.text().includes('文章或评论有更新'));assert.ok(!view.text().includes('读取最新内容'));denyChanged=true;view.user.accessToken='rotation-rechecks-visibility';await tick();assert.ok(!find(view.root,n=>n.props?.innerHTML==='<p>authorized current body</p>'));assert.match(view.text(),/当前已无权阅读/);view.app.unmount();globalThis.WebSocket=actualWebSocket
console.log('PASS comments 19 article invalidation never appends socket bodies; no user refresh prompt; credential revalidation removes inaccessible prior content')

// Events arriving during a credential refresh never restore the removed user-facing banner.
globalThis.WebSocket=class{close(){}};denyChanged=false;let readRelease;
globalThis.__parentFetch=async()=>({oId:'2',articleTitle:'Race article',articleCommentable:true,articleStatement:0,articleType:0,articleContent:'<p>race body</p>',articleTags:'',articleAuthorId:'9',articleAuthorName:'other',articleRewardPoint:0,articleCommentCount:0,articleComments:[],pagination:{paginationCurrentPageNum:1,paginationPageCount:1}})
;(await import(cacheURL)).clearCache();view=mountParent();await tick();const originalRead=globalThis.__parentFetch;globalThis.__commentPageFetch=originalRead;globalThis.__parentFetch=()=>new Promise(r=>readRelease=r);globalThis.__articleSubscription.changed();await tick();view.user.accessToken='rotation-inflight';await tick();assert.ok(readRelease);globalThis.__articleSubscription.changed();readRelease(await originalRead());delete globalThis.__commentPageFetch;await tick();assert.ok(!view.text().includes('文章或评论有更新'));assert.ok(!view.text().includes('读取最新内容'));view.app.unmount();globalThis.WebSocket=actualWebSocket
console.log('PASS comments 20 article events during credential refresh keep the update banner hidden')

// Generic SWR must never restore an article body after a current authorization failure.
const sharedCache=await import(cacheURL);sharedCache.writeCache('article:2:1',{oId:'2',articleContent:'POISONED_OLD_BODY',articleComments:[]});globalThis.__parentFetch=async()=>{throw new ApiError('not readable',403)};view=mountParent();await tick();assert.match(view.text(),/当前已无权阅读/);assert.ok(!view.text().includes('POISONED_OLD_BODY')&&!find(view.root,n=>n.props?.innerHTML==='POISONED_OLD_BODY'));view.app.unmount();sharedCache.clearCache();console.log('PASS comments 21 full ArticleView ignores generic SWR article cache and shows current 403 without old content')
// A current-reader refresh must keep the actual comment composer instance and unsent draft.
globalThis.WebSocket=class{close(){}};globalThis.__parentFetch=originalRead;view=mountParent();await tick();click(view,'写回复');await tick();input(view,'UNSENT_AFTER_ROTATION');await tick();let rotatedReads=0;globalThis.__parentFetch=async()=>{rotatedReads++;return originalRead()};view.user.accessToken='same-owner-rotation';await tick();assert.ok(rotatedReads>0);assert.equal(find(view.root,n=>n.tag==='textarea').props.value,'UNSENT_AFTER_ROTATION');view.app.unmount();globalThis.WebSocket=actualWebSocket;console.log('PASS comments 22 full ArticleView and actual CommentComposer retain unsent draft while ordinary token rotation refreshes content')

// Current visibility can shrink while browsing later comment pages.
globalThis.document={getElementById:()=>null}
globalThis.WebSocket=class{close(){}};globalThis.__parentFetch=async(id,p)=>({...await originalRead(),articleCommentCount:p===1?21:0,pagination:{paginationCurrentPageNum:p,paginationPageCount:p===1?2:0}});view=mountParent();await tick();click(view,'下一页');await tick();assert.match(view.text(),/2 \/ 0/);assert.ok(find(view.root,n=>n.tag==='button'&&text(n).trim()==='返回第一页'));assert.ok(find(view.root,n=>n.tag==='button'&&text(n).trim()==='下一页').props.disabled);click(view,'返回第一页');await tick();assert.match(view.text(),/1 \/ 2/);view.app.unmount();globalThis.WebSocket=actualWebSocket;console.log('PASS comments 23 full ArticleView keeps actual zero page count and gives page-one recovery after comment visibility shrinks')
state.dispatch=async()=>env(page([],2,20,0));const emptyParagraph=await api.fetchV3ParagraphComments('2',anchor,2);assert.equal(emptyParagraph.pagination.paginationPageCount,0);assert.equal(emptyParagraph.pagination.paginationRecordCount,0);state.dispatch=null
console.log('PASS comments 24 paragraph pagination preserves true zero pages and total records for out-of-range recovery')

// Actual CommentItem forwards the interaction confirmation; the actual article parent must re-read status.
const acceptanceActionStub=url(`import{h}from'${import.meta.resolve('vue')}';export default{props:['kind'],emits:['accepted'],setup(p,{emit}){return()=>p.kind==='accept'?h('button',{onClick:()=>emit('accepted')},'fixture confirmed acceptance'):null}}`)
const acceptedItemURL=sfc(await fs.readFile('src/components/CommentItem.vue','utf8'),[['@/components/articles/RevisionHistory.vue',noopURL],['@/components/articles/ArticleInteraction.vue',acceptanceActionStub],['@/components/user/VipNickname.vue',nicknameFixtureURL],['vue-router',routerURL],['@/components/V3ReactionBar.vue',noopURL],['@/components/ReportDialog.vue',noopURL],['@/components/ImageLightbox.vue',noopURL],['@/components/medal/MedalList.vue',noopURL]])
const acceptedParentPairs=parentPairs.filter(([name])=>name!=='@/components/CommentItem.vue');acceptedParentPairs.push(['@/components/CommentItem.vue',acceptedItemURL])
const acceptedParent=(await import(sfc(parentSource,acceptedParentPairs))).default
const acceptanceSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}}
let questionAccepted=false,questionFail=false,questionReads=0,questionMissing=false
const questionBase={oId:'2',articleTitle:'Question status',articleType:5,articleContent:'<p>Question body</p>',articleTags:'',articleAuthorId:'1',articleAuthorName:'owner',articleRewardPoint:0,articleCommentCount:1,articleComments:[{oId:'3',commentAuthorId:'9',commentAuthorName:'answerer',commentContent:'<p>Answer</p>',commentContentVisible:true}],pagination:{paginationCurrentPageNum:1,paginationPageCount:1}}
globalThis.__parentFetch=async()=>{questionReads++;if(questionFail)throw Error('question read failed');return{...questionBase,...(questionMissing?{}:{articleQnAOfferPoint:20,offered:questionAccepted})}}
const questionRoot={children:[]},questionApp=renderer.createApp(acceptedParent);questionApp.use(createPinia());questionApp.mount(questionRoot);const questionView={root:questionRoot,text:()=>text(questionRoot)};await tick();assert.match(questionView.text(),/悬赏 20 积分/)
questionAccepted=true;const beforeAcceptanceRead=questionReads;click(questionView,'fixture confirmed acceptance');await tick();assert.ok(questionReads>beforeAcceptanceRead);assert.match(questionView.text(),/已采纳/);assert.ok(!questionView.text().includes('悬赏 20 积分'))
questionFail=true;click(questionView,'fixture confirmed acceptance');await tick();assert.match(questionView.text(),/操作已确认，评论重新读取失败/);const readsAfterFailure=questionReads;questionFail=false;click(questionView,'重读评论');await tick();assert.ok(questionReads>readsAfterFailure);assert.match(questionView.text(),/已采纳/);questionApp.unmount()
console.log('PASS comments 19 actual CommentItem acceptance event reaches ArticleView, GET refreshes question status and failed refresh offers read-only recovery')
questionMissing=true;const missingQuestionRoot={children:[]},missingQuestionApp=renderer.createApp(acceptedParent);missingQuestionApp.use(createPinia());missingQuestionApp.mount(missingQuestionRoot);await tick();assert.match(text(missingQuestionRoot),/问答状态暂不可用/);assert.ok(!text(missingQuestionRoot).includes('悬赏 0 积分'));missingQuestionApp.unmount();globalThis.WebSocket=acceptanceSocket
console.log('PASS comments 20 older article without question metadata displays unknown status instead of a fabricated reward or accepted state')

nicknameFixtureStyles.set('1',{class:'host-article-author',style:{color:'#123456'}});nicknameFixtureCalls.length=0
const hostNicknameSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}}
globalThis.__parentFetch=async()=>({...questionBase,articleComments:[],articleCommentCount:0,articleAuthorNickname:'Article display nickname',articleAnonymous:0,articleQnAOfferPoint:20,offered:false})
const nicknameRoot={children:[]},nicknameApp=renderer.createApp(parent);nicknameApp.use(createPinia());nicknameApp.mount(nicknameRoot);await tick()
assert.ok(text(nicknameRoot).includes('Article display nickname'));assert.ok(nicknameFixtureCalls.some(x=>x.id==='1'&&x.name==='owner'))
const countStyled=n=>Number(String(n.props?.class).includes('host-article-author'))+(n.children||[]).reduce((sum,c)=>sum+countStyled(c),0);assert.equal(countStyled(nicknameRoot),2);nicknameApp.unmount()
nicknameFixtureCalls.length=0;globalThis.__parentFetch=async()=>({...questionBase,articleComments:[],articleCommentCount:0,articleAuthorNickname:'PRIVATE_NICK',articleAnonymous:1})
const anonymousNicknameRoot={children:[]},anonymousNicknameApp=renderer.createApp(parent);anonymousNicknameApp.use(createPinia());anonymousNicknameApp.mount(anonymousNicknameRoot);await tick();assert.ok(!text(anonymousNicknameRoot).includes('PRIVATE_NICK'));assert.deepEqual(nicknameFixtureCalls,[]);anonymousNicknameApp.unmount();globalThis.WebSocket=hostNicknameSocket
console.log('PASS comments 24 actual ArticleView header and author card use the shared nickname SFC with current ID/username; anonymous article never mounts style identity')

const perfectHostSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};let currentPerfect=1
const perfectHostBase={...questionBase,articleType:0,articleComments:[],articleCommentCount:0,articleAnonymous:0}
globalThis.__parentFetch=async()=>({...perfectHostBase,articlePerfect:currentPerfect})
const perfectHostRoot={children:[]},perfectHostApp=renderer.createApp(parent),perfectHostPinia=createPinia();perfectHostApp.use(perfectHostPinia);perfectHostApp.mount(perfectHostRoot);await tick();assert.ok(find(perfectHostRoot,n=>n.props?.title==='优选'))
currentPerfect=0;auth(perfectHostPinia).accessToken='normal-perfect-token-rotation';await tick();assert.ok(!find(perfectHostRoot,n=>n.props?.title==='优选'));perfectHostApp.unmount();globalThis.WebSocket=perfectHostSocket
console.log('PASS comments 25 actual article detail renders current perfect badge and removes it after refreshed server metadata, without a local selection cache')

// A policy change cancels confirmation, but cannot discard an unresolved original command.
writes=[];state.confirmWork=options=>new Promise(resolve=>options.signal.addEventListener('abort',()=>resolve(false),{once:true}));state.dispatch=async(path,init)=>{writes.push({path,init});return env({id:'4',permalink:'/article/2'})};
view=mount(createPinia(),{articleId:'2',writable:true});await tick();input(view,'policy-bound draft');await tick();click(view,'发表评论');await tick();const closingConfirmation=state.confirmations.at(-1);view.props.writable=false;await tick();assert.equal(closingConfirmation.signal.aborted,true);assert.equal(writes.length,0);assert.ok(!find(view.root,n=>n.tag==='textarea'));view.props.writable=true;await tick();assert.equal(find(view.root,n=>n.tag==='textarea').props.value,'policy-bound draft');view.app.unmount();state.confirmWork=async()=>true;
console.log('PASS comments 26 actual composer closing policy aborts confirmation before transport and retains unsent draft for reopening')
let policyLost=true;writes=[];state.dispatch=async(path,init)=>{writes.push({path,init});if(policyLost)throw Error('lost');return env({id:'4',permalink:'/article/2'})};view=mount(createPinia(),{articleId:'2',writable:true});await tick();input(view,'original policy command');await tick();click(view,'发表评论');await tick();assert.equal(writes.length,1);const policyKey=writes[0].init.headers['Idempotency-Key'];view.props.writable=false;await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));policyLost=false;click(view,'恢复本次评论操作');await tick();assert.equal(writes.length,2);assert.equal(writes[1].init.headers['Idempotency-Key'],policyKey);assert.equal(writes[1].init.body,writes[0].init.body);assert.ok(!find(view.root,n=>n.tag==='textarea'));view.app.unmount();
console.log('PASS comments 27 closed composer retains original unknown command and retries exact key/body without exposing new editor')
const policyBase=await originalRead();globalThis.WebSocket=class{close(){}};
for(const flag of [false,null,undefined]){globalThis.__parentFetch=async()=>({...policyBase,articleCommentable:flag,articleStatement:null,articleComments:[{oId:'3',commentAuthorId:'1',commentAuthorName:'owner',commentContent:'<p>existing readable comment</p>',commentContentVisible:true}],stick:{active:false,permanent:false,expiresAt:0},articleStickRemains:999});view=mountParent();await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));assert.ok(!find(view.root,n=>n.tag==='button'&&['回复','编辑'].includes(text(n).trim())));assert.ok(find(view.root,n=>n.props?.innerHTML==='<p>existing readable comment</p>'));assert.match(view.text(),/创作声明：状态暂不可用/);assert.ok(!view.text().includes('剩余 999'));assert.ok(find(view.root,n=>n.tag==='button'&&text(n).trim()==='删除'));view.app.unmount()}
globalThis.WebSocket=actualWebSocket;
console.log('PASS comments 28 full ordinary article closed/unknown policy blocks new reply/edit, preserves readable comments/delete and shows unknown declaration; obsolete pin minutes ignored')

let editSourceReads=0;state.dispatch=async(path,init)=>{assert.ok(!init?.method);editSourceReads++;return env(comment)};
view=mount(createPinia(),{articleId:'2',editId:'3',writable:true});await tick();input(view,'unsaved edit must survive temporary closure');await tick();view.props.writable=false;await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));view.props.writable=true;await tick();assert.equal(find(view.root,n=>n.tag==='textarea').props.value,'unsaved edit must survive temporary closure');assert.equal(editSourceReads,1);view.app.unmount();
console.log('PASS comments 29 actual edit composer retains loaded unsaved edit across temporary closure without replacing it from source')
const policyDraftSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};let parentWritable=true,parentSourceReads=0;
globalThis.__parentFetch=async()=>({...policyBase,articleCommentable:parentWritable,articleStatement:1,articleComments:[{oId:'3',commentAuthorId:'1',commentAuthorName:'owner',commentContent:'<p>existing comment</p>',commentContentVisible:true}],articleCommentCount:1});
state.dispatch=async(path,init)=>{assert.ok(!init?.method,'policy reread must not write');parentSourceReads++;return env(comment)};view=mountParent();await tick();click(view,'编辑');await tick();input(view,'parent edit survives closure');await tick();parentWritable=false;view.user.accessToken='policy-close-token-rotation';await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));assert.match(view.text(),/作者已关闭回帖/);parentWritable=true;view.user.accessToken='policy-open-token-rotation';await tick();assert.equal(find(view.root,n=>n.tag==='textarea').props.value,'parent edit survives closure');assert.equal(parentSourceReads,1);view.app.unmount();globalThis.WebSocket=policyDraftSocket;
console.log('PASS comments 30 full ArticleView keeps the edit composer mounted while current policy changes and preserves loaded draft across close/reopen GETs')
let policySourceResolvers=[];state.dispatch=()=>new Promise(resolve=>policySourceResolvers.push(resolve));view=mount(createPinia(),{articleId:'2',editId:'3',writable:true});await tick();assert.equal(policySourceResolvers.length,1);view.props.writable=false;await tick();view.props.writable=true;await tick();assert.equal(policySourceResolvers.length,2);policySourceResolvers[0](env({...comment,content:'stale closed source'}));await tick();assert.ok(!find(view.root,n=>n.tag==='textarea'));policySourceResolvers[1](env({...comment,content:'current reopened source'}));await tick();assert.equal(find(view.root,n=>n.tag==='textarea').props.value,'current reopened source');view.app.unmount();
console.log('PASS comments 31 source loading interrupted by closure drops late original response and reopens only from the current authorized read')
// Production parent + production locator + current article/comment SFCs, controlled transport only.
route.query={comment:'3'};route.hash='#comment3';
const locationApiURL=url(compile(await fs.readFile('src/api/v3-comment-location.ts','utf8')).replace("from './http'",`from '${http}'`));
const locationComponentURL=sfc(await fs.readFile('src/components/articles/ArticleCommentLocation.vue','utf8'),[['vue-router',routerURL],['@/api/http',http],['@/stores/auth',authURL],['@/api/v3-comment-location',locationApiURL]]);
const locationParentPairs=parentPairs.filter(([name])=>name!=='@/components/articles/ArticleCommentLocation.vue');locationParentPairs.push(['@/components/articles/ArticleCommentLocation.vue',locationComponentURL]);const locationParent=(await import(sfc(parentSource,locationParentPairs))).default;
const locationSocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};const targetedPages=[],targetedScrolls=[];const locationPage=2;
const priorDocument=globalThis.document
globalThis.document={getElementById(id){
  const node=find(targetRoot,n=>n.props?.id===id)
  if(!node)return null
  node.scrollIntoView=()=>targetedScrolls.push(id)
  return node
}}
state.dispatch=async path=>{assert.equal(path,'/api/v3/comments/3/location?view=threads');return env({id:'3',articleId:'2',type:0,page:locationPage,size:20,paragraph:null,rootId:'3',replyPage:0})};
globalThis.__parentFetch=async(id,p)=>{targetedPages.push(p);return{...policyBase,articleCommentable:true,articleComments:p===locationPage?[{oId:'3',commentAuthorId:'1',commentAuthorName:'owner',commentContent:'<p>targeted actual comment</p>',commentContentVisible:true}]:[],articleCommentCount:41,pagination:{paginationCurrentPageNum:p,paginationPageCount:3}}};
const targetRoot={children:[]},targetApp=renderer.createApp(locationParent);targetApp.use(createPinia());targetApp.mount(targetRoot);const targetView={root:targetRoot,text:()=>text(targetRoot)};await tick();assert.ok(targetedPages.includes(2));assert.ok(find(targetRoot,n=>n.props?.id==='comment3'));assert.ok(targetedScrolls.includes('comment3'));assert.doesNotMatch(targetView.text(),/评论位置已读取|重新定位评论/);targetApp.unmount();globalThis.document=priorDocument;globalThis.WebSocket=locationSocket;delete route.query;delete route.hash;
console.log('PASS comments 32 full production ArticleView + locator + comment DOM: current location selects page two, scrolls actual comment ID with no success banner or retry button')

route.query={};route.hash='';
const replySocket=globalThis.WebSocket;globalThis.WebSocket=class{close(){}};
const rootComment={oId:'20',commentAuthorName:'other',commentAuthorId:'9',commentContent:'<p>原评论</p>',commentContentVisible:true};
let sentReply=false;
globalThis.__parentFetch=async()=>({
  ...policyBase,articleCommentable:true,articleComments:[{...rootComment,commentThreadReplyCount:sentReply?1:0,commentThreadReplies:sentReply
    ? [{oId:'21',commentOriginalCommentId:'20',commentAuthorName:'owner',commentAuthorId:'1',commentContent:'<p>跨页回复</p>',commentContentVisible:true}] : []}],
  pagination:{paginationCurrentPageNum:1,paginationPageCount:1}
});
state.confirmWork=async()=>true;
state.dispatch=async(path,init)=>{
  assert.equal(path,'/api/v3/articles/2/comments');
  assert.equal(init.method,'POST');
  assert.equal(JSON.parse(init.body).parentId,'20');
  sentReply=true;
  return env({id:'21',permalink:'/article/2#comment21'});
};
globalThis.__commentNavigation=null;
const replyRoot={children:[]},replyApp=renderer.createApp(parent);
replyApp.use(createPinia());replyApp.mount(replyRoot);
view={root:replyRoot,app:replyApp,text:()=>text(replyRoot)};
await tick();click(view,'回复');await tick();input(view,'跨页回复');await tick();click(view,'发表评论');await tick();
assert.ok(sentReply);
assert.deepEqual(globalThis.__commentNavigation,{query:{comment:'21'},hash:'#comment21'});
const renderedRoot=find(view.root,n=>n.props?.id==='comment20');
assert.ok(find(renderedRoot,n=>n.props?.id==='comment21'),'已确认回复从新的服务端线程快照挂在原评论下');
view.app.unmount();globalThis.WebSocket=replySocket;
console.log('PASS ordinary reply sends the direct parent, reloads its thread and updates the comment link to the receipt ID')


globalThis.window=actualWindow


// Exercise real rendered states while the two independent GETs settle in either order.
const splitSocket = globalThis.WebSocket
globalThis.WebSocket = class { close(){} }
let rejectComments, detailRequests = 0, pageRequests = 0
globalThis.__parentFetch = async () => { detailRequests++; return originalRead() }
globalThis.__commentPageFetch = () => {
  pageRequests++
  return new Promise((_, reject) => { rejectComments = reject })
}
view = mountParent()
await tick()
const visibleBody = () => find(view.root, node => node.props?.innerHTML === '<p>race body</p>')
assert.ok(visibleBody())
assert.match(view.text(), /正在加载回帖/)
assert.doesNotMatch(view.text(), /暂无回帖/)
rejectComments(new ApiError('comment outage', 503))
await tick()
assert.ok(visibleBody())
assert.match(view.text(), /评论读取失败/)
assert.doesNotMatch(view.text(), /暂无回帖|正在加载回帖/)
globalThis.__commentPageFetch = async () => { pageRequests++; return originalRead() }
click(view, '重读评论')
await tick()
assert.equal(detailRequests, 1)
assert.equal(pageRequests, 2)
assert.match(view.text(), /暂无回帖/)
assert.doesNotMatch(view.text(), /评论读取失败/)
view.app.unmount()
delete globalThis.__commentPageFetch
globalThis.WebSocket = splitSocket
console.log('PASS real article paints while comments load, keeps body on 503 and retries only the failed page')

globalThis.WebSocket = class { close(){} }
let settleOldPage, invalidatedPages = 0
globalThis.__parentFetch = originalRead
globalThis.__commentPageFetch = async () => {
  if (++invalidatedPages === 1) return new Promise(resolve => { settleOldPage = resolve })
  return { ...await originalRead(), articleComments: [rootComment] }
}
view = mountParent()
await tick()
assert.ok(visibleBody())
globalThis.__articleSubscription.changed()
await new Promise(resolve => setTimeout(resolve, 350))
await tick()
assert.equal(invalidatedPages, 2)
assert.ok(find(view.root, node => node.props?.id === 'comment20'))
settleOldPage(await originalRead())
await tick()
assert.ok(find(view.root, node => node.props?.id === 'comment20'))
view.app.unmount()
delete globalThis.__commentPageFetch
globalThis.WebSocket = splitSocket
console.log('PASS realtime invalidation during initial comment loading replaces the pending page and ignores its late response')
