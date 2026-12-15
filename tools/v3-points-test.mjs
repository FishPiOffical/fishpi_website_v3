import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, createSSRApp, h, nextTick, ref } from 'vue'
import { createPinia, defineStore } from 'pinia'
import { renderToString } from '@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
const url=s=>`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`
globalThis.__points={context:1,requests:[],responses:[]};const state=__points
const http=url(`export class ApiError extends Error{constructor(message,status=0,code){super(message);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__points.context}export async function request(path){globalThis.__points.requests.push(path);const r=globalThis.__points.responses.shift();if(r instanceof Error)throw r;if(!r)throw Error('Missing fixture '+path);return r}`)
const api=await import(url(compile(await fs.readFile('src/api/v3-points.ts','utf8')).replace("from './http'",`from '${http}'`).replace("from '@/utils/time'",`from '${url('export const formatDateTime=String')}'`))),{ApiError}=await import(http)
const entry={time:1792800000000,amount:100,operation:'-',balance:9900,type:55,displayType:'转账',descriptionHtml:'<a href="/member/Alice">Alice</a> 备注',fromId:'PRIVATE',toBalance:123,internalKey:'PRIVATE'}
const page=(p=1,total=21,list=[entry])=>({list,pagination:{p,size:20,total,pageCount:Math.ceil(total/20)}}),env=data=>({code:0,data})
state.responses.push(env(page()));const result=await api.fetchV3PointPage();assert.equal(state.requests.at(-1),'/api/v3/me/points?p=1&size=20');assert.deepEqual(Object.keys(result.list[0]),['time','amount','operation','balance','type','displayType','descriptionHtml']);assert.equal(result.total,21);assert.equal(result.pageCount,2)
assert.equal(api.pointChange(result.list[0]),'-100');assert.equal(api.pointChange({operation:'+',amount:0}),'+0');assert.equal(api.pointChange({operation:'-',amount:-5}),'+5');assert.equal(api.pointChange({operation:'+',amount:5}),'+5')
for(const [p,size] of [[0,20],[42949673,20],[1,51],[1.5,20]])await assert.rejects(api.fetchV3PointPage(p,size),e=>e.status===422)
for(const change of [{pagination:{p:2,size:20,total:21,pageCount:2}},{pagination:{p:1,size:20,total:21,pageCount:1}},{list:[{...entry,operation:'income'}]},{list:[{...entry,time:9e15}]},{list:[{...entry,balance:'9900'}]},{list:[{...entry,amount:Number.MAX_SAFE_INTEGER+1}]}]){state.responses.push(env({...page(),...change}));await assert.rejects(api.fetchV3PointPage(),e=>e.status===502)}
state.responses.push(env({id:'1',userPoint:0,userPhone:'private'}));assert.equal(await api.fetchV3PointBalance(),0);assert.equal(state.requests.at(-1),'/api/v3/me');state.responses.push(env({userPoint:'100'}));await assert.rejects(api.fetchV3PointBalance())
state.responses.push(env(page(2)))
const memberPoints = await api.fetchV3MemberPoints('Alice', 2, new AbortController().signal)
assert.equal(state.requests.at(-1), '/api/v3/users/Alice/points?p=2&size=20')
assert.deepEqual(Object.keys(memberPoints.list[0]), ['time', 'amount', 'operation', 'balance', 'type', 'displayType'])
state.responses.push(new ApiError('积分记录未公开', 403, 'point_history_private'))
await assert.rejects(api.fetchV3MemberPoints('Alice', 1, new AbortController().signal), e => e.code === 'point_history_private')
console.log('PASS points 1 exact pagination, typed private-field projection, true amounts/signs/zero/balance and invalid-response rejection')
const auth=defineStore('points-auth',()=>({accessToken:ref('A'),account:ref({oId:'1'})}));globalThis.__pointsAuth=auth
globalThis.__pointsAPI={...api};const apiURL=url(['fetchV3PointBalance','fetchV3PointPage','pointChange','pointTime'].map(k=>`export const ${k}=(...args)=>globalThis.__pointsAPI.${k}(...args)`).join('\n'))
const authURL=url('export const useAuthStore=globalThis.__pointsAuth'),seoURL=url('export function usePageSeo(){}'),routerURL=url(`import{h}from'${import.meta.resolve('vue')}';export const RouterLink={props:['to'],setup:(p,{slots})=>()=>h('a',{href:p.to},slots.default?.())}`),loadingURL=url('export default {render:()=>null}')
const completed=ref(null)
globalThis.__pointsLimited={show:()=>{},get completed(){return completed.value}}
const source=await fs.readFile('src/views/PointsView.vue','utf8'),descriptor=parse(source).descriptor
let code=compile(compileScript(descriptor,{id:'points-test',inlineTemplate:true}).content)
for(const [from,to]of [['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['vue-router',routerURL],['@/api/http',http],['@/router/communityLinks',url('export const vCommunityLinks={}')],['@/api/v3-points',apiURL],['@/stores/auth',authURL],['@/stores/limitedShop',url('export const useLimitedShopStore=()=>globalThis.__pointsLimited')],['@/components/limited/LighthouseBanner.vue',loadingURL],['@/stores/appearanceShop',url('export const useAppearanceShopStore=()=>({show:()=>{}})')],['@/composables/usePageSeo',seoURL],['@/components/FpLoading.vue',loadingURL],['@/components/points/PointRewardsPanel.vue',url('export default {render:()=>null}')]])code=code.replace(new RegExp(`from ['"]${from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}['"]`,'g'),`from '${to}'`)
const component=(await import(url(code))).default
const insert=(node,parent,anchor)=>{if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}const i=anchor?parent.children.indexOf(anchor):-1;parent.children.splice(i<0?parent.children.length:i,0,node);node.parent=parent}
const renderer=createRenderer({patchProp(el,k,old,v){el.props[k]=v},insert,remove(node){if(node.parent){const i=node.parent.children.indexOf(node);if(i>=0)node.parent.children.splice(i,1)}},createElement(tag){return{tag,children:[],props:{}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const s=n.parent?.children||[];return s[s.indexOf(n)+1]||null},insertStaticContent(text,parent,anchor){const n={text,children:[]};insert(n,parent,anchor);return[n,n]}})
const text=n=>[n.text||'',n.props?.innerHTML||'',...(n.children||[]).map(text)].join(' ')
const find=(n,fn)=>fn(n)?n:(n.children||[]).map(c=>find(c,fn)).find(Boolean)
const tick=async()=>{for(let i=0;i<50;i++)await Promise.resolve();await nextTick()}
function mount(){const pinia=createPinia(),root={children:[]},app=renderer.createApp(component);app.use(pinia);const user=auth(pinia);app.mount(root);return{root,app,user,text:()=>text(root),click:label=>{const b=find(root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(b,'Missing '+label);b.props.onClick()}}}
let reads=[],balanceReads=0;__pointsAPI.fetchV3PointPage=async p=>{reads.push(p);return{list:[{...entry,descriptionHtml:p===1?'FIRST':'SECOND'}],p,size:20,total:21,pageCount:2}};__pointsAPI.fetchV3PointBalance=async()=>{balanceReads++;return 9900}
let view=mount();await tick();assert.match(view.text(),/FIRST/);assert.match(view.text(),/9,900/);assert.match(view.text(),/交易后余额/);view.click('下一页');await tick();assert.match(view.text(),/SECOND/);assert.deepEqual(reads,[1,2]);assert.equal(balanceReads,1)
view.user.accessToken='B';await tick();assert.match(view.text(),/SECOND/);assert.deepEqual(reads,[1,2]);state.context++;view.user.account={oId:'2'};await tick();assert.deepEqual(reads,[1,2,1]);assert.match(view.text(),/FIRST/)
completed.value={kind:'wear',productId:'moonrise',version:1};await tick();assert.deepEqual(reads,[1,2,1]);assert.equal(balanceReads,2)
completed.value={kind:'buy',productId:'aquarium',version:2};await tick();assert.deepEqual(reads,[1,2,1,1]);assert.equal(balanceReads,3);view.app.unmount()
console.log('PASS points 2 actual compiled page uses server pageCount, shows true record balance and preserves page on same-reader token rotation')
__pointsAPI.fetchV3PointBalance=async()=>{throw new ApiError('余额服务不可用',503)};__pointsAPI.fetchV3PointPage=async()=>({list:[{...entry,descriptionHtml:'LIST_STILL_VISIBLE'}],p:1,size:20,total:1,pageCount:1});view=mount();await tick();assert.match(view.text(),/LIST_STILL_VISIBLE/);assert.match(view.text(),/余额服务不可用/);assert.ok(!view.text().includes('暂无记录'));view.app.unmount()
__pointsAPI.fetchV3PointBalance=async()=>0;__pointsAPI.fetchV3PointPage=async()=>{throw new ApiError('流水不可用',503)};view=mount();await tick();assert.match(view.text(),/流水不可用/);assert.match(view.text(),/0/);assert.ok(!view.text().includes('暂无记录'));__pointsAPI.fetchV3PointPage=async()=>({list:[],p:1,size:20,total:0,pageCount:0});view.click('重试流水读取');await tick();assert.match(view.text(),/暂无记录/);view.app.unmount()
console.log('PASS points 3 list and current balance fail/retry independently; errors never become fake zero balance or fake empty records')
let release;__pointsAPI.fetchV3PointPage=async()=>new Promise(r=>release=r);__pointsAPI.fetchV3PointBalance=async()=>100;view=mount();await tick();view.user.accessToken=null;await nextTick();assert.ok(!view.text().includes('100'));release({list:[{...entry,descriptionHtml:'OLD_PRIVATE'}],p:1,size:20,total:1,pageCount:1});await tick();assert.ok(!view.text().includes('OLD_PRIVATE'));assert.match(view.text(),/登录/);view.app.unmount()
let releaseOld;__pointsAPI.fetchV3PointPage=async()=>new Promise(r=>releaseOld=r);view=mount();await tick();__pointsAPI.fetchV3PointPage=async()=>({list:[{...entry,descriptionHtml:'NEW_OWNER'}],p:1,size:20,total:1,pageCount:1});state.context++;view.user.account={oId:'2'};view.user.accessToken='C';await tick();releaseOld({list:[{...entry,descriptionHtml:'OLD_OWNER'}],p:1,size:20,total:1,pageCount:1});await tick();assert.match(view.text(),/NEW_OWNER/);assert.ok(!view.text().includes('OLD_OWNER'));view.app.unmount()
console.log('PASS points 4 logout clears private rows synchronously and delayed old-reader result cannot overwrite a new account')
let ssrReads=0;__pointsAPI.fetchV3PointPage=async()=>{ssrReads++;throw Error('SSR request')};__pointsAPI.fetchV3PointBalance=async()=>{ssrReads++;throw Error('SSR request')};const app=createSSRApp(component);app.use(createPinia());const html=await renderToString(app);assert.equal(ssrReads,0);assert.ok(!html.includes('OLD_OWNER')&&!html.includes('交易后余额'));assert.match(html,/登录/)
const oldAPI=await fs.readFile('src/api/fishpi.ts','utf8');assert.ok(!source.includes('apiKey')&&!source.includes('createSwrLoader')&&!source.includes('/api/getNotifications')&&!oldAPI.includes('parsePointNotice'))
console.log('PASS points 5 SSR makes no private reads and old notification parsing/cache fallback is removed')
