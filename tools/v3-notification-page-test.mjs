import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import {createRenderer,nextTick,ref} from 'vue'
import {createPinia,defineStore,setActivePinia} from 'pinia'
const url=s=>`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
setActivePinia(createPinia())
const auth=defineStore('notice-page-auth',()=>({accessToken:ref('A'),account:ref({oId:'1'})}))()
const notices=defineStore('notice-page-count',()=>({unread:ref({unreadCommentedNotificationCnt:1}),revision:ref(0),invalidate(){this.revision++}}))()
globalThis.__noticePage={auth,notices,context:0,key:0,reads:[],writes:[],fail:true}
const state=globalThis.__noticePage
state.fetch=async(category,p)=>{state.reads.push({category,p});return{items:[{oId:'10',hasRead:false,articleTitle:'private-one'}],pageCount:3}}
state.mark=async(category,key)=>{state.writes.push({category,key});if(state.fail){state.fail=false;throw Error('lost ACK')}}
const authModule=url('export const useAuthStore=()=>globalThis.__noticePage.auth'),noticeModule=url('export const useNoticeStore=()=>globalThis.__noticePage.notices')
const api=url('export const fetchNotificationPage=(...a)=>globalThis.__noticePage.fetch(...a);export const markV3NotificationsRead=(...a)=>globalThis.__noticePage.mark(...a);export const notificationReadKey=()=>"notice-page-key-"+(++globalThis.__noticePage.key);export const isChatNotification=()=>false')
const http=url('export const getAuthContextVersion=()=>globalThis.__noticePage.context')
const router=url('export const RouterLink={};export const useRouter=()=>({push:async()=>{}})'),empty=url('export default {}'),avatar=url('export const DEFAULT_AVATAR="/avatar.png"')
const time=url(compile(await fs.readFile('src/utils/time.ts', 'utf8')))
const renderer=createRenderer({patchProp(){},insert(){},remove(){},createElement(){return{}},createText(){return{}},createComment(){return{}},setText(){},setElementText(){},parentNode(){return null},nextSibling(){return null}})
const tick=async()=>{for(let i=0;i<25;i++)await Promise.resolve();await nextTick()}
async function mount(){
 const source=(await fs.readFile('src/views/NotificationsView.vue','utf8')).match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
 let js=compile(source).replace("from 'vue'",`from '${import.meta.resolve('vue')}'`).replace("from 'pinia'",`from '${import.meta.resolve('pinia')}'`).replace("from 'vue-router'",`from '${router}'`).replace("from '@/api/http'",`from '${http}'`).replace("from '@/stores/auth'",`from '${authModule}'`).replace("from '@/stores/notices'",`from '${noticeModule}'`).replace("from '@/api/v3-notifications'",`from '${api}'`).replace("from '@/components/FpLoading.vue'",`from '${empty}'`).replace("from '@/components/notifications/NoticeIcon.vue'",`from '${empty}'`).replace("from '@/utils/avatar'",`from '${avatar}'`).replace("from '@/utils/time'",`from '${time}'`)
 const imports=[...js.matchAll(/^import .+;$/gm)].map(m=>m[0]).join('\n');js=js.replace(/^import .+;$/gm,'')
 const mod=await import(url(`${imports}\nconst defineProps=()=>({})\nexport default{setup(){${js}\nreturn{type,page,shownPage,loading,load,items,error,marking,readFailed,readType,readAll,pendingReadKeys,selectType,tabs}},render(){return null}}`))
 const app=renderer.createApp(mod.default);app.use(createPinia());return{app,vm:app.mount({})}
}
let view=await mount();await tick();view.vm.page=2;await tick();await view.vm.readType();assert.equal(view.vm.readFailed,'commented');const original=state.writes[0];auth.accessToken='A-refreshed';await tick();assert.equal(view.vm.page,2,'normal refresh reset notification pagination');await view.vm.readType();assert.deepEqual(state.writes[1],original,'normal refresh changed unknown bulk-read recovery key');view.app.unmount()
console.log('PASS notification page 1 normal token rotation preserves pagination and uncertain bulk-read key rather than acting on later arrivals as a new operation')
let finishWrite;state.mark=async(category,key)=>{state.writes.push({category,key});auth.accessToken='rotation-in-flight';return new Promise(resolve=>finishWrite=resolve)}
view=await mount();await tick();const flight=view.vm.readAll();await tick();assert.equal(view.vm.marking,true);const before=notices.revision;finishWrite();await flight;assert.equal(view.vm.marking,false);assert.equal(view.vm.pendingReadKeys.size,0);assert.equal(notices.revision,before+1);view.app.unmount()
console.log('PASS notification page 2 token rotation inside an acknowledged bulk read finishes busy state, releases only its receipt and invalidates current data')
let finishOld;state.mark=async()=>new Promise(resolve=>finishOld=resolve);view=await mount();await tick();const stale=view.vm.readType();await tick();const beforeChange=notices.revision;auth.account={oId:'2'};assert.deepEqual(view.vm.items,[]);assert.equal(view.vm.pendingReadKeys.size,0);finishOld();await stale;assert.equal(notices.revision,beforeChange);assert.equal(view.vm.error,'');await tick();view.vm.page=2;state.context++;auth.accessToken='new-session-same-actor';assert.equal(view.vm.page,1);view.app.unmount()
console.log('PASS notification page 3 same-token actor changes and same-actor new login clear private data/keys and discard old write feedback')
state.mark=async()=>new Promise(resolve=>finishOld=resolve);view=await mount();await tick();const unmounted=view.vm.readAll();await tick();const beforeUnmount=notices.revision;view.app.unmount();finishOld();await unmounted;assert.equal(notices.revision,beforeUnmount);assert.equal(view.vm.pendingReadKeys.size,0)
console.log('PASS notification page 4 unmounted bulk-read results cannot invalidate a later page or retain old recovery commands')

state.mark=async(category,key)=>{state.writes.push({category,key})}
notices.unread={unreadCommentedNotificationCnt:1,unreadAtNotificationCnt:2,unreadReplyNotificationCnt:1,unreadPointNotificationCnt:0}
view=await mount();await tick()
const select=id=>view.vm.selectType(view.vm.tabs.find(tab=>tab.id===id))
const initialWrites=state.writes.length
await select('commented')
await select('point')
assert.equal(state.writes.length,initialWrites)
let completeAt
state.mark=async(category,key)=>{
 state.writes.push({category,key})
 if(category==='at')await new Promise(resolve=>completeAt=resolve)
}
const atRead=select('at')
await select('at')
await select('reply')
assert.deepEqual(state.writes.slice(initialWrites).map(write=>write.category),['at','reply'])
assert.equal(view.vm.type,'reply')
completeAt();await atRead
assert.equal(view.vm.type,'reply')
view.app.unmount()
console.log('PASS notification page 5 explicit category clicks auto-read unread categories except commented, without dropping rapid switches or duplicating in-flight writes')

{
  const response = title => ({ items: [{ oId: '10', articleTitle: title }], pageCount: 3 })
  state.fetch = async () => response('confirmed')
  view = await mount()
  await tick()
  const pending = []
  state.fetch = () => new Promise((resolve, reject) => pending.push({ resolve, reject }))
  notices.invalidate()
  await tick()
  notices.invalidate()
  await tick()
  notices.invalidate()
  await tick()
  assert.equal(pending.length, 1)
  assert.equal(view.vm.items[0].articleTitle, 'confirmed')
  pending[0].resolve(response('stale'))
  await tick()
  assert.equal(pending.length, 2)
  assert.equal(view.vm.items[0].articleTitle, 'confirmed')
  pending[1].resolve(response('latest'))
  await tick()
  assert.equal(view.vm.items[0].articleTitle, 'latest')
  assert.equal(view.vm.loading, false)
  view.vm.page = 2
  await tick()
  assert.equal(view.vm.shownPage, 1)
  assert.equal(view.vm.items[0].articleTitle, 'latest')
  notices.invalidate()
  await tick()
  pending[2].reject(Object.assign(new Error('slow down'), { status: 429 }))
  await tick()
  assert.equal(pending.length, 3)
  assert.equal(view.vm.shownPage, 1)
  assert.equal(view.vm.items[0].articleTitle, 'latest')
  assert.match(view.vm.error, /slow down/)
  const retry = view.vm.load()
  pending[3].resolve(response('second'))
  await retry
  assert.equal(view.vm.shownPage, 2)
  const denied = view.vm.load()
  pending[4].reject(Object.assign(new Error('denied'), { status: 403 }))
  await denied
  assert.equal(view.vm.shownPage, null)
  assert.deepEqual(view.vm.items, [])
  view.app.unmount()
  console.log('PASS notification page 6 retain confirmed rows on refresh and paging, coalesce invalidations, respect limits and clear denied data')
}
