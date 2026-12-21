import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';import{parse,compileScript}from'@vue/compiler-sfc';import{createRenderer,h,ref,reactive,nextTick}from'vue';import{createPinia,defineStore}from'pinia'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64'),replace=(s,pairs)=>{for(const[a,b]of pairs)s=s.replaceAll(`from '${a}'`,`from '${b}'`).replaceAll(`from "${a}"`,`from '${b}'`);return s}
globalThis.Document=class{};globalThis.ShadowRoot=class{};const state=globalThis.__revoke={context:1,calls:[],dispatch:null,confirm:async()=>true,ssr:false};const http=url(`export class ApiError extends Error{constructor(m,status=0){super(m);this.status=status}}export function getAuthContextVersion(){return globalThis.__revoke.context}export async function request(path,init){globalThis.__revoke.calls.push({path,init});return globalThis.__revoke.dispatch(path,init)}`),{ApiError}=await import(http),apiURL=url(compile(await fs.readFile('src/api/v3-chat-topic.ts','utf8')).replace("from './http'",`from '${http}'`)),api=await import(apiURL)
const auth=defineStore('revoke-auth',()=>({accessToken:ref('A'),account:ref({oId:'1',userName:'renamed'})}));globalThis.__revokeAuth=auth;const authURL=url('export const useAuthStore=globalThis.__revokeAuth'),keyURL=url("let n=0;export function profileOperationKey(){return 'revoke-'+(++n)}"),msgURL=url(compile(await fs.readFile('src/api/v3-chat-messages.ts','utf8')).replaceAll("'./v3-reactions'", "'"+url(compile(await fs.readFile('src/api/v3-reactions.ts','utf8')).replace("from './http'",`from '${http}'`))+"'").replace("from './http'",`from '${http}'`)),reactionURL=url('export function useV3ReactionsStore(){return{invalidate(){}}}'),rtURL=url('export function subscribeChatChanges(){return()=>{}}')
const timelineURL=url(replace(compile((await fs.readFile('src/stores/v3ChatTimeline.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__revoke.ssr')),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-chat-messages',msgURL],['@/api/v3-realtime',rtURL],['@/stores/auth',authURL],['@/stores/v3Reactions',reactionURL]])),{useV3ChatTimelineStore}=await import(timelineURL)
const storeURL=url(replace(compile((await fs.readFile('src/stores/v3ChatTopic.ts','utf8')).replaceAll('import.meta.env.SSR','globalThis.__revoke.ssr')),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/api/v3-profile',keyURL],['@/api/v3-chat-topic',apiURL],['@/stores/auth',authURL],['@/stores/v3ChatTimeline',timelineURL]])),{useV3ChatTopicStore}=await import(storeURL),dialogURL=url('export async function fpConfirm(o){return globalThis.__revoke.confirm(o)}')
async function component(path){const d=parse(await fs.readFile(path,'utf8')).descriptor;return(await import(url(replace(compile(compileScript(d,{id:path,inlineTemplate:true}).content),[['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['@/api/http',http],['@/stores/auth',authURL],['@/api/v3-chat-topic',apiURL],['@/stores/v3ChatTopic',storeURL],['@/stores/v3ChatTimeline',timelineURL],['@/composables/useDialog',dialogURL]])))).default}
const Editor=await component('src/components/chat/ChatTopicEditor.vue'),Recovery=await component('src/components/chat/ChatTopicRecovery.vue')
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p},renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n)},createElement(tag){return{tag,tagName:tag.toUpperCase(),value:'',addEventListener(){},removeEventListener(){},getRootNode(){return{activeElement:null}},props:{},children:[]}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const c=n.parent?.children||[];return c[c.indexOf(n)+1]||null},insertStaticContent(t,p,a){const n={text:t,children:[]};insert(n,p,a);return[n,n]}}),text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,f)=>f(n)?n:(n.children||[]).map(c=>find(c,f)).find(Boolean),tick=async()=>{for(let i=0;i<40;i++)await Promise.resolve();await nextTick()},env=data=>({code:0,data})

function mount(pinia=createPinia()){const root={children:[]},events=[],app=renderer.createApp({setup(){return()=>h('div',[h(Editor,{onClose:()=>events.push('close')}),h(Recovery)])}});app.use(pinia);app.mount(root);return{app,pinia,root,events,user:auth(pinia),store:useV3ChatTopicStore(pinia),timeline:useV3ChatTimelineStore(pinia),text:()=>text(root)}}
function click(v,name){const b=find(v.root,n=>n.tag==='button'&&text(n).trim()===name);assert.ok(b,'Missing '+name);assert.ok(!b.props.disabled);return b.props.onClick()}
let writes=[],receipts=new Map(),lose=false,readFail=false;const dispatch=async(path,init)=>{if(init?.method==='PUT'){writes.push({path,init});const key=init.headers['Idempotency-Key'];if(receipts.has(key))return env(receipts.get(key));const r={text:JSON.parse(init.body).text,cost:16,revision:'42',internal:'DO_NOT_PROJECT'};receipts.set(key,r);if(lose){lose=false;throw Error('ACK lost')}return env(r)}if(readFail)throw new ApiError('current503',503);return env({text:'别人随后修改的当前话题'})};state.dispatch=dispatch
assert.deepEqual(await api.setChatTopic({text:'  hello  ',key:'key'}),{text:'hello',cost:16,revision:'42'});assert.equal(writes[0].path,'/api/v3/chat/topic');assert.equal(writes[0].init.method,'PUT');assert.deepEqual(JSON.parse(writes[0].init.body),{text:'hello'});assert.equal(api.topicInput('😀'.repeat(32)).length,64);await assert.rejects(api.setChatTopic({text:'😀'.repeat(33),key:'x'}),e=>e.status===422)
console.log('PASS topic 1 exact PUT/key/trimmed body, Unicode boundary and white-list receipt')
for(const data of [{text:'x',cost:32,revision:'1'},{text:'',cost:16,revision:'1'},{text:'x',cost:16,revision:1}]){state.dispatch=async()=>env(data);await assert.rejects(api.setChatTopic({text:'x',key:'x'}),e=>e.status===502)}state.dispatch=dispatch
console.log('PASS topic 2 invalid cost/revision/body does not confirm a write')
let v=mount();const input=find(v.root,n=>n.tag==='input');input.props['onUpdate:modelValue']('original');await tick();state.confirm=async()=>false;await find(v.root,n=>n.tag==='form').props.onSubmit({preventDefault(){}});assert.equal(v.store.pending,null);state.confirm=async()=>true;await find(v.root,n=>n.tag==='form').props.onSubmit({preventDefault(){}});await tick();assert.equal(v.events.length,1);assert.equal(v.timeline.topic,'别人随后修改的当前话题');assert.equal(v.store.receipt.text,'original');v.app.unmount();v.store.$dispose();v.timeline.$dispose()
console.log('PASS topic 3 actual Vue confirmation/cancel and save; current GET rather than historical receipt populates current topic even without chat consumer')
lose=true;v=mount();await v.store.save('frozen');const first=writes.at(-1),pinia=v.pinia;assert.ok(v.store.pending);v.app.unmount();v=mount(pinia);await click(v,'恢复本次话题修改');await tick();assert.equal(writes.at(-1).init.headers['Idempotency-Key'],first.init.headers['Idempotency-Key']);assert.equal(writes.at(-1).init.body,first.init.body);assert.equal(v.store.pending,null);v.app.unmount();v.store.$dispose();v.timeline.$dispose()
console.log('PASS topic 4 saved/ACK loss restores frozen same body/key across SPA without a second write')
v=mount();readFail=true;await v.store.save('saved');await tick();assert.match(v.text(),/current503/);const count=writes.length;readFail=false;await click(v,'重读当前话题');await tick();assert.equal(writes.length,count);assert.equal(v.timeline.topic,'别人随后修改的当前话题');v.app.unmount();v.store.$dispose();v.timeline.$dispose()
console.log('PASS topic 5 current read failure retries only GET, never PUT/cost')
v=mount();state.dispatch=async()=>{const e=new ApiError('confirm',409);e.code='confirmation_required';throw e};await v.store.save('confirmed');const original=v.store.pending;assert.equal(v.store.needsConfirmation,true);const count2=state.calls.length;await v.store.retry();assert.equal(state.calls.length,count2);state.confirm=async()=>false;await click(v,'再次确认原话题');assert.equal(v.store.pending,original);state.confirm=async()=>true;state.dispatch=dispatch;await click(v,'再次确认原话题');await tick();assert.equal(v.store.pending,null);v.app.unmount();v.store.$dispose();v.timeline.$dispose()
console.log('PASS topic 6 platform confirmation requires explicit original-command decision, decline preserves command and accepted retry clears')
v=mount();state.dispatch=async()=>{throw new ApiError('invalid422',422)};await v.store.save('bad');assert.equal(v.store.pending,null);state.dispatch=async()=>{throw Error('unknown')};await v.store.save('unknown');const unknown=v.store.pending;state.dispatch=async()=>{throw new ApiError('recovery409',409)};await v.store.retry();assert.equal(v.store.pending,unknown);v.app.unmount();v.store.$dispose();v.timeline.$dispose();state.dispatch=dispatch
console.log('PASS topic 7 initial definitive failure permits correction, unknown recovery 4xx keeps original command')
let release;v=mount();state.dispatch=()=>new Promise(r=>release=r);const slow=v.store.save('late');await tick();const pending=v.store.pending;await v.store.save('other');assert.equal(v.store.pending,pending);v.user.accessToken=null;release(env({text:'late',cost:16,revision:'9'}));await slow;assert.equal(v.store.receipt,null);assert.equal(v.store.pending,null);v.app.unmount();v.store.$dispose();v.timeline.$dispose();state.dispatch=dispatch
console.log('PASS topic 8 in-flight duplicate blocked and logout rejects late receipt')
v=mount();state.dispatch=async()=>{throw Error('unknown')};await v.store.save('rotate');const key=v.store.pending.key;v.user.accessToken='rotated';assert.equal(v.store.pending.key,key);v.user.account={oId:'2',userName:'new'};assert.equal(v.store.pending,null);v.app.unmount();v.store.$dispose();v.timeline.$dispose();state.dispatch=dispatch
console.log('PASS topic 9 normal token rotation preserves original write; new owner clears it')
v=mount();state.dispatch=async()=>{const e=new ApiError('confirm',409);e.code='confirmation_required';throw e};await v.store.save('cancel');v.store.cancelConfirmation();assert.equal(v.store.pending,null);v.app.unmount();v.store.$dispose();v.timeline.$dispose();state.dispatch=dispatch
console.log('PASS topic 10 known not-yet-confirmed request can be cancelled explicitly')
state.ssr=true;v=mount();const prior=state.calls.length;await v.store.save('ssr');assert.equal(state.calls.length,prior);v.app.unmount();v.store.$dispose();v.timeline.$dispose();state.ssr=false
console.log('PASS topic 11 SSR cannot execute topic writes')
const full=await fs.readFile('src/views/ChatroomView.vue','utf8'),side=await fs.readFile('src/chat/sidebar/modules/TopicModule.vue','utf8'),facade=await fs.readFile('src/stores/chat.ts','utf8');assert.equal(full.split('<ChatTopicEditor ').length-1,2);assert.ok(full.includes('<ChatTopicRecovery />')&&side.includes('<ChatTopicRecovery />')&&side.includes('<ChatTopicEditor '));assert.ok(!facade.includes('setDiscuss')&&!facade.includes('[setdiscuss]'))
console.log('PASS topic 12 classic/modern/sidebar use same editor/recovery; legacy topic syntax executor removed')
v=mount();lose=true;const originalInput=find(v.root,n=>n.tag==='input');originalInput.props['onUpdate:modelValue']('recover draft');await tick();await find(v.root,n=>n.tag==='form').props.onSubmit({preventDefault(){}});await tick();assert.ok(v.store.pending);assert.equal(originalInput.props.disabled,true);await click(v,'恢复本次话题修改');await tick();assert.deepEqual(v.events,['close']);assert.equal(find(v.root,n=>n.tag==='input').value,'');v.app.unmount();v.store.$dispose();v.timeline.$dispose()
console.log('PASS topic 13 originating editor freezes unknown draft and clears/closes matching input only after recovery succeeds')

const longTopic = '话'.repeat(64)
assert.equal(api.topicInput(longTopic), longTopic)
assert.throws(() => api.topicInput(longTopic + '题'), /64/)
v = mount()
const field = find(v.root, n => n.tag === 'input')
const submit = find(v.root, n => n.props?.type === 'submit')
const form = find(v.root, n => n.tag === 'form')
assert.equal(field.props.maxlength, 64)
const before = writes.length
field.props['onUpdate:modelValue'](longTopic + '题')
await tick()
assert.equal(submit.props.disabled, true)
await form.props.onSubmit({preventDefault(){}})
assert.equal(writes.length, before)
field.props['onUpdate:modelValue'](longTopic)
await tick()
assert.match(v.text(), /64\/64/)
assert.equal(submit.props.disabled, false)
await form.props.onSubmit({preventDefault(){}})
await tick()
assert.equal(writes.length, before + 1)
assert.equal(JSON.parse(writes.at(-1).init.body).text, longTopic)
assert.equal(v.store.receipt.cost, 16)
v.app.unmount()
v.store.$dispose()
v.timeline.$dispose()
console.log('PASS 话题编辑器允许 64 字符，拒绝 65 字符，完整提交且费用仍为 16 积分')
