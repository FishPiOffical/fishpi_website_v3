import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { md5 } from 'js-md5'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createRenderer, createSSRApp, h, nextTick, ref, reactive } from 'vue'
import { createPinia, defineStore } from 'pinia'
import { renderToString } from '@vue/server-renderer'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`
globalThis.__security={context:1,requests:[],responses:[],confirm:async()=>true,keys:0,routes:[],logout:0};const state=__security
const http=url(`export class ApiError extends Error{constructor(message,status=0,code){super(message);this.status=status;this.code=code}}export function getAuthContextVersion(){return globalThis.__security.context}export async function request(path,init){globalThis.__security.requests.push({path,init});const r=globalThis.__security.responses.shift();if(r instanceof Error)throw r;if(r===undefined)throw Error('Missing response');return typeof r==='function'?r():r}`)
const {ApiError}=await import(http),api=await import(url(compile(await fs.readFile('src/api/v3-security.ts','utf8')).replace("from './http'",`from '${http}'`).replace("from 'js-md5'",`from '${import.meta.resolve('js-md5')}'`))),env=data=>({code:0,data})
const p=api.securityProof('old-password','012345',true);assert.deepEqual(p,{currentPassword:md5('old-password'),currentTotp:'012345'});assert.throws(()=>api.securityProof('pwd','',true));assert.equal(api.passwordDigest('  密码12'),md5('  密码12'))
for(const bad of ['short','x'.repeat(129),'abc\n123','abc\ud800123'])assert.throws(()=>api.passwordDigest(bad))
state.responses.push(env({enabled:false,secret:'PRIVATE'}));assert.equal(await api.fetchV3MfaState(),false)
state.responses.push(env({changed:true,reauthenticationRequired:true}));await api.changeV3Password(p,api.passwordDigest('new-password'));let sent=state.requests.at(-1);assert.equal(sent.path,'/api/v3/me/settings/password');assert.deepEqual(JSON.parse(sent.init.body),{...p,newPassword:md5('new-password')});assert.ok(!sent.init.body.includes('old-password')&&!sent.init.body.includes('new-password'));assert.equal(sent.init.cache,'no-store')
const preparation={preparationId:'A'.repeat(43),secret:'A'.repeat(32),otpauthUri:`otpauth://totp/FishPi%3A1?secret=${'A'.repeat(32)}&issuer=FishPi&algorithm=SHA1&digits=6&period=30`,expiresAt:Date.now()+600000}
state.responses.push(env({...preparation,private:'not-projected'}));assert.deepEqual(await api.prepareV3Mfa(p),preparation)
for(const uri of ['https://qr.example/?secret='+preparation.secret,preparation.otpauthUri+'&secret=OTHER']){state.responses.push(env({...preparation,otpauthUri:uri}));await assert.rejects(api.prepareV3Mfa(p),e=>e.status===502)}
state.responses.push(env({enabled:true}));await api.setV3Mfa(p,true,'enable',preparation.preparationId,'000001');sent=state.requests.at(-1);assert.equal(sent.init.method,'PUT');assert.equal(sent.init.headers['Idempotency-Key'],'enable');assert.equal(JSON.parse(sent.init.body).newTotp,'000001')
state.responses.push(env({enabled:false}));await api.setV3Mfa(p,false,'disable');assert.equal(state.requests.at(-1).init.method,'DELETE');assert.deepEqual(JSON.parse(state.requests.at(-1).init.body),p)
console.log('PASS security 1 raw password rules/hash preservation, typed state/preparation, local otpauth URI binding and closed password/MFA contracts')
const captcha={lot_number:'lot',captcha_output:'output',pass_token:'pass',gen_time:'time',captcha_id:'widget-extra'}
for(const kind of ['phone','email']){const target=kind==='phone'?'13900000001':' NEW@Example.COM ';state.responses.push(env({accepted:true}));await api.requestV3ContactCode(kind,target,p,captcha);sent=state.requests.at(-1);assert.equal(sent.path,`/api/v3/me/settings/${kind}/verification`);const body=JSON.parse(sent.init.body);assert.equal(body.target,kind==='phone'?target:'new@example.com');assert.deepEqual(Object.keys(JSON.parse(body.captcha)),['lot_number','captcha_output','pass_token','gen_time']);state.responses.push(env({changed:true,reauthenticationRequired:true}));await api.changeV3Contact(kind,target,p,'000001');assert.equal(JSON.parse(state.requests.at(-1).init.body).code,'000001')}
for(const target of [' 13900000001','23900000001','123'])assert.throws(()=>api.contactTarget('phone',target));for(const target of ['bad','a\u0001@b.com','a@b c.com'])assert.throws(()=>api.contactTarget('email',target));assert.throws(()=>api.contactCaptcha({}));assert.throws(()=>api.contactCaptcha({...captcha,pass_token:'x'.repeat(2049)}));state.responses.push(env({changed:true}));await assert.rejects(api.changeV3Contact('phone','13900000001',p,'012345'),e=>e.status===502)
console.log('PASS security 2 normalized new contacts, captcha four-field projection/budgets and six-digit proof contracts; missing reauth acknowledgement fails closed')
const authDefinition=defineStore('security-auth',()=>{const accessToken=ref('A'),account=ref({oId:'1'});return{accessToken,account,logout:async()=>{state.logout++;accessToken.value=null;account.value=null}}});globalThis.__securityAuth=authDefinition;globalThis.__securityAPI={...api};globalThis.__securityRoute=reactive({hash:''})
const authPort=url('export const useAuthStore=globalThis.__securityAuth'),apiPort=url(['securityProof','passwordDigest','fetchV3MfaState','changeV3Password','prepareV3Mfa','setV3Mfa','contactTarget','requestV3ContactCode','changeV3Contact'].map(k=>`export const ${k}=(...args)=>globalThis.__securityAPI.${k}(...args)`).join('\n')),routerPort=url('export function useRouter(){return{replace:async target=>globalThis.__security.routes.push(target)}}export function useRoute(){return globalThis.__securityRoute}'),keyPort=url('export function profileOperationKey(){return `security-${++globalThis.__security.keys}`}'),dialogPort=url('export function fpConfirm(value){return globalThis.__security.confirm(value)}'),captchaPort=url(`import{ref}from'${import.meta.resolve('vue')}';export function useGeetest4(container,fn){globalThis.__security.captcha=fn;return{error:ref(''),mount:async()=>{},destroy:()=>{}}}`)
const timePort=url(compile(await fs.readFile('src/utils/time.ts','utf8')))
const devicesSource = compile(await fs.readFile('src/api/v3-login-devices.ts', 'utf8')).replace("from './http'", `from '${http}'`)
function deviceBuild(flag, dev = false) {
  return url(devicesSource.replaceAll('import.meta.env.VITE_LOGIN_DEVICES_ENABLED', JSON.stringify(flag) ?? 'undefined')
    .replaceAll('import.meta.env.DEV', String(dev)))
}
const devicesApi = deviceBuild('true')
const devicesDescriptor=parse(await fs.readFile('src/components/settings/OwnerLoginDevices.vue','utf8')).descriptor
let devicesCode=compile(compileScript(devicesDescriptor,{id:'devices-test',inlineTemplate:true}).content)
for (const [from,to] of [['vue',import.meta.resolve('vue')],['@/stores/auth',authPort],['@/api/http',http],['@/api/v3-login-devices',devicesApi],['@/composables/useDialog',dialogPort],['@/utils/time',timePort]]) {
  devicesCode=devicesCode.replaceAll(`from '${from}'`,`from '${to}'`).replaceAll(`from "${from}"`,`from '${to}'`)
}
const grantsApi = url(compile(await fs.readFile('src/api/v3-authorizations.ts', 'utf8')).replace("from './http'", `from '${http}'`))
const grantsDescriptor=parse(await fs.readFile('src/components/settings/OwnerAuthorizations.vue','utf8')).descriptor
let grantsCode=compile(compileScript(grantsDescriptor,{id:'grants-test',inlineTemplate:true}).content)
for (const [from,to] of [['vue',import.meta.resolve('vue')],['@/stores/auth',authPort],['@/api/http',http],['@/api/v3-authorizations',grantsApi],['@/composables/useDialog',dialogPort],['@/utils/time',timePort]]) {
  grantsCode=grantsCode.replaceAll(`from '${from}'`,`from '${to}'`).replaceAll(`from "${from}"`,`from '${to}'`)
}
const descriptor=parse(await fs.readFile('src/components/settings/OwnerSecurity.vue','utf8')).descriptor;let componentCode=compile(compileScript(descriptor,{id:'security-test',inlineTemplate:true}).content)
for(const[from,to]of [['vue',import.meta.resolve('vue')],['pinia',import.meta.resolve('pinia')],['vue-router',routerPort],['@/utils/time',timePort],['./OwnerLoginDevices.vue',url(devicesCode)],['./OwnerAuthorizations.vue',url(grantsCode)],['@/api/v3-login-devices',devicesApi],['@/api/http',http],['@/api/v3-security',apiPort],['@/api/v3-profile',keyPort],['@/stores/auth',authPort],['@/composables/useDialog',dialogPort],['@/composables/useGeetest4',captchaPort]])componentCode=componentCode.replace(new RegExp(`from ['"]${from.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}['"]`,'g'),`from '${to}'`)
const component=(await import(url(componentCode))).default
const insert=(n,p,a)=>{if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}const i=a?p.children.indexOf(a):-1;p.children.splice(i<0?p.children.length:i,0,n);n.parent=p}
globalThis.Document=class {};globalThis.ShadowRoot=class {};
const renderer=createRenderer({patchProp(n,k,o,v){n.props[k]=v},insert,remove(n){if(n.parent){const i=n.parent.children.indexOf(n);if(i>=0)n.parent.children.splice(i,1)}},createElement(tag){return{tag,children:[],props:{},innerHTML:'',value:'',addEventListener(){},removeEventListener(){},getRootNode(){return null}}},createText(text){return{text,children:[]}},createComment(){return{children:[]}},setText(n,t){n.text=t},setElementText(n,t){n.children=[{text:t,children:[]}]},parentNode:n=>n.parent,nextSibling(n){const s=n.parent?.children||[];return s[s.indexOf(n)+1]||null},insertStaticContent(text,p,a){const n={text,children:[]};insert(n,p,a);return[n,n]}})
const text=n=>[n.text||'',...(n.children||[]).map(text)].join(' '),find=(n,fn)=>fn(n)?n:(n.children||[]).map(c=>find(c,fn)).find(Boolean),tick=async()=>{for(let i=0;i<60;i++)await Promise.resolve();await nextTick()}
const input=(root,label,value)=>{const n=find(root,n=>n.props?.['aria-label']===label);assert.ok(n,'Missing input '+label);n.props['onUpdate:modelValue'](value)}
function mount(page = component){const root={children:[]},pinia=createPinia(),app=renderer.createApp(page);app.use(pinia);const user=authDefinition(pinia);app.mount(root);return{root,app,user,text:()=>text(root),input:(label,value)=>input(root,label,value),click:label=>{const n=find(root,n=>n.tag==='button'&&text(n).trim()===label);assert.ok(n,'Missing button '+label);n.props.onClick?.()},submit:()=>{const n=find(root,n=>n.tag==='form');assert.ok(n);n.props.onSubmit({preventDefault(){}})}}}
__securityAPI.fetchV3MfaState=async()=>false;let changeCalls=[];__securityAPI.changeV3Password=async(...args)=>changeCalls.push(args)
let view=mount();await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新密码','new-password');view.input('安全设置确认新密码','new-password');view.submit();await tick();assert.equal(changeCalls.length,1);assert.equal(changeCalls[0][0].currentPassword,md5('old-password'));assert.equal(state.routes.at(-1).query.reason,'security-updated');assert.equal(state.logout,1);view.app.unmount()
__securityAPI.changeV3Password=async()=>{throw new ApiError('lost acknowledgement',503)};view=mount();await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新密码','new-password');view.input('安全设置确认新密码','new-password');view.submit();await tick();assert.equal(state.routes.at(-1).query.reason,'security-unconfirmed');view.app.unmount()
__securityAPI.changeV3Password=async()=>{throw new ApiError('wrong proof',422)};const logouts=state.logout;view=mount();await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新密码','new-password');view.input('安全设置确认新密码','new-password');view.submit();await tick();assert.match(view.text(),/wrong proof/);assert.equal(state.logout,logouts);assert.equal(find(view.root,n=>n.props?.['aria-label']==='安全设置当前密码').value,'');view.app.unmount()
console.log('PASS security 3 actual Vue password confirmation submits digests once, success/unknown require reauthentication, 422 clears proof without false success')
__securityAPI.prepareV3Mfa=async()=>preparation;let enableCalls=[];__securityAPI.setV3Mfa=async(...args)=>enableCalls.push(args);view=mount();await tick();view.click('两步验证');await tick();view.input('安全设置当前密码','old-password');view.click('准备新的验证器密钥');await tick();assert.equal(find(view.root,n=>n.props?.['aria-label']==='验证器手动密钥').props.value,preparation.secret);assert.equal(find(view.root,n=>n.props?.['aria-label']==='安全设置当前密码').value,'');view.input('安全设置当前密码','old-password');view.input('新验证器验证码','000001');view.click('核对并启用两步验证');await tick();assert.equal(enableCalls[0][1],true);assert.equal(enableCalls[0][3],preparation.preparationId);assert.equal(enableCalls[0][4],'000001');assert.equal(state.routes.at(-1).query.reason,'security-updated');view.app.unmount()
__securityAPI.fetchV3MfaState=async()=>true;view=mount();await tick();view.click('两步验证');await tick();view.input('安全设置当前密码','old-password');view.input('安全设置当前验证器码','000002');view.click('核对并停用两步验证');await tick();assert.equal(enableCalls.at(-1)[1],false);assert.equal(enableCalls.at(-1)[0].currentTotp,'000002');view.app.unmount()
console.log('PASS security 4 actual Vue MFA prepares only on explicit proof, displays local manual secret, clears proof, and enables/disables with independent current/new codes')
__securityAPI.fetchV3MfaState=async()=>false;let sends=[],changes=[];__securityAPI.requestV3ContactCode=async(...args)=>sends.push(args);__securityAPI.changeV3Contact=async(...args)=>changes.push(args)
view=mount();await tick();view.click('修改手机');await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新手机号','13900000001');view.click('申请绑定验证码');await tick();await state.captcha(captcha);await tick();assert.equal(sends[0][0],'phone');assert.equal(sends[0][1],'13900000001');assert.equal(find(view.root,n=>n.props?.['aria-label']==='安全设置当前密码').value,'');view.input('安全设置当前密码','old-password');view.input('联系方式绑定验证码','012345');view.submit();await tick();assert.equal(changes[0][1],'13900000001');assert.equal(changes[0][3],'012345');view.app.unmount()
view=mount();await tick();view.click('修改邮箱');await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新邮箱',' New@Example.COM ');view.click('申请绑定验证码');await tick();await state.captcha(captcha);await tick();assert.equal(sends.at(-1)[1],'new@example.com');view.input('安全设置当前密码','old-password');view.input('联系方式绑定验证码','123456');view.submit();await tick();assert.equal(changes.at(-1)[0],'email');assert.equal(changes.at(-1)[1],'new@example.com');view.app.unmount()
console.log('PASS security 5 actual Vue phone/email send and change bind exact new target; each stage requires a new password proof and six-digit code')
let release;__securityAPI.prepareV3Mfa=async()=>new Promise(r=>release=r);view=mount();await tick();view.click('两步验证');await tick();view.input('安全设置当前密码','old-password');view.click('准备新的验证器密钥');await tick();state.context++;view.user.accessToken='other';release(preparation);await tick();assert.ok(!find(view.root,n=>n.props?.['aria-label']==='验证器手动密钥'));view.app.unmount()
let confirmRelease;state.confirm=()=>new Promise(r=>confirmRelease=r);__securityAPI.changeV3Password=async()=>changeCalls.push('STALE');view=mount();await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新密码','new-password');view.input('安全设置确认新密码','new-password');view.submit();await tick();const count=changeCalls.length;state.context++;view.user.accessToken='new-reader';confirmRelease(true);await tick();assert.equal(changeCalls.length,count);view.app.unmount();state.confirm=async()=>true
let reads=0;__securityAPI.fetchV3MfaState=async()=>{reads++;return false};const ssr=createSSRApp(component);ssr.use(createPinia());const html=await renderToString(ssr);assert.equal(reads,0);assert.ok(!html.includes(preparation.secret));const settings=await fs.readFile('src/views/SettingsView.vue','utf8');assert.ok(!settings.includes('fetchMfaSetup')&&!settings.includes('bindPhone')&&!settings.includes('updatePassword'));assert.ok(!componentCode.includes('qrserver.com'))
console.log('PASS security 6 changed identity rejects delayed secret/confirmation; SSR emits no preparation or reads and settings has no old sensitive fallback')
__securityAPI.fetchV3MfaState=async()=>{throw new ApiError('state unavailable',503)};view=mount();await tick();assert.match(view.text(),/state unavailable/);assert.ok(find(view.root,n=>n.tag==='fieldset').props.disabled);__securityAPI.fetchV3MfaState=async()=>false;view.click('重新读取安全状态');await tick();assert.match(view.text(),/未启用/);view.app.unmount()
__securityAPI.requestV3ContactCode=async()=>{};view=mount();await tick();view.click('修改邮箱');await tick();view.input('安全设置当前密码','old-password');view.input('安全设置新邮箱','new@example.com');view.click('申请绑定验证码');await tick();await state.captcha(captcha);await tick();view.input('安全设置当前密码','old-password');__securityAPI.requestV3ContactCode=async()=>{throw new ApiError('resend unavailable',503)};view.click('重新申请验证码');await tick();await state.captcha(captcha);await tick();assert.match(view.text(),/new@example.com/);assert.ok(find(view.root,n=>n.props?.['aria-label']==='联系方式绑定验证码'));assert.match(view.text(),/resend unavailable/);view.app.unmount()
console.log('PASS security 7 missing state blocks writes until successful read; failed resend preserves the previous verified target/code workflow')
__securityAPI.prepareV3Mfa=async()=>preparation;__securityAPI.fetchV3MfaState=async()=>false;view=mount();await tick();view.click('两步验证');await tick();view.input('安全设置当前密码','old-password');view.click('准备新的验证器密钥');await tick();assert.ok(find(view.root,n=>n.props?.['aria-label']==='验证器手动密钥'));__securityAPI.fetchV3MfaState=async()=>true;view.click('重新读取安全状态');await tick();assert.ok(!find(view.root,n=>n.props?.['aria-label']==='验证器手动密钥'));view.app.unmount()

const deviceId = c => `${c.repeat(43)}.${'x'.repeat(43)}`
const knownBrowser = { id: deviceId('a'), label: 'Chrome · macOS', current: true, lastActiveAt: Date.now() }
const otherBrowser = { id: deviceId('b'), label: 'Safari · iPhone', current: false, lastActiveAt: Date.now() }
const listPath = '/api/v3/me/security/devices'
const loginDevices = await import(devicesApi)
const readDevices = () => loginDevices.fetchLoginDevices(new AbortController().signal)
state.responses.push(env({list: [knownBrowser, knownBrowser]}))
await assert.rejects(readDevices(), e => e.code === 'invalid_response')
state.responses.push(env({list: [{...otherBrowser, current: 'false'}]}))
await assert.rejects(readDevices(), e => e.code === 'invalid_response')
state.responses.push(env({list: [{...otherBrowser, privateToken: 'private'}]}))
assert.deepEqual(await readDevices(), [otherBrowser])

const pageEvents = globalThis.window = new EventTarget()
const documentEvents = globalThis.document = Object.assign(new EventTarget(), { hidden: false })
function changeVisibility(hidden) {
  documentEvents.hidden = hidden
  documentEvents.dispatchEvent(new Event('visibilitychange'))
}
const focusWindow = () => pageEvents.dispatchEvent(new Event('focus'))
const blurWindow = () => pageEvents.dispatchEvent(new Event('blur'))

const grantPath = '/api/v3/me/security/authorizations'
const grant = {id: 'app_' + deviceId('g'), name: '测试应用', scopes: ['profile.basic', 'points.balance.read', 'points.history.read', 'checkin.read', 'articles.read', 'comments.read', 'chat.read', 'notifications.read'], lastActiveAt: Date.now()}
const grants = await import(grantsApi)
const signal = new AbortController().signal
for (const list of [[grant, grant], [{...grant, id: '../bad'}], [{...grant, scopes: []}]]) {
  state.responses.push(env({list}))
  await assert.rejects(grants.fetchAuthorizations(signal), e => e.code === 'invalid_response')
}
await assert.rejects(grants.revokeAuthorization('../bad', signal))
view = mount()
await tick()
state.responses.push(env({list: [grant]}))
view.click('授权应用')
await tick()
assert.equal(state.requests.at(-1).path, grantPath)
assert.equal(state.requests.at(-1).init.cache, 'no-store')
assert.match(view.text(), /测试应用/)
assert.match(view.text(), /积分余额/)
for (const label of ['签到情况', '积分记录', '文章', '评论', '聊天记录', '查看通知']) assert.ok(view.text().includes(label))
assert.doesNotMatch(view.text(), /会员状态|points.balance.read/)
const beforeCancel = state.requests.length
state.confirm = async () => false
view.click('解除')
await tick()
assert.equal(state.requests.length, beforeCancel)
state.confirm = async () => true
const latest = {...grant, id: 'app_' + deviceId('h')}
state.responses.push(new ApiError('changed', 409), env({list: [latest]}))
view.click('解除')
await tick()
assert.equal(state.requests.at(-2).path, grantPath + '/' + grant.id)
assert.equal(state.requests.at(-2).init.method, 'DELETE')
assert.equal(state.requests.at(-1).path, grantPath)
assert.match(view.text(), /请重新确认/)
state.responses.push(env({revoked: true}), env({list: []}))
view.click('解除')
await tick()
assert.equal(state.requests.at(-2).path, grantPath + '/' + latest.id)
assert.match(view.text(), /暂无授权应用/)
assert.ok(view.user.accessToken)
view.app.unmount()

view = mount()
await tick()
state.responses.push(env({list: [grant]}))
view.click('授权应用')
await tick()
let confirmGrant
state.confirm = () => new Promise(resolve => { confirmGrant = resolve })
view.click('解除')
await tick()
const beforeChange = state.requests.length
state.context++
state.responses.push(env({list: []}))
view.user.accessToken = 'another-account'
confirmGrant(true)
await tick()
assert.equal(state.requests.length, beforeChange + 1)
assert.equal(state.requests.at(-1).path, grantPath)
assert.doesNotMatch(view.text(), /测试应用/)
view.app.unmount()
console.log('PASS security applications: validate, cancel, stale grant, revoke and switch account')

view = mount()
await tick()
const readsBeforeOpening = state.requests.length
state.responses.push(env({list: [knownBrowser, otherBrowser]}))
view.click('登录设备')
await tick()
assert.equal(state.requests.length, readsBeforeOpening + 1)
assert.equal(state.requests.at(-1).path, listPath)
assert.match(view.text(), /当前设备/)
let releaseConfirmation
state.confirm = opts => new Promise(resolve => {
  releaseConfirmation = resolve
  assert.match(opts.message, /Safari · iPhone/)
})
view.click('退出登录')
await tick()
blurWindow()
focusWindow()
state.context++
state.responses.push(env({list: []}))
view.user.accessToken = 'new-account-token'
releaseConfirmation(true)
await tick()
assert.equal(state.requests.length, readsBeforeOpening + 2)
assert.equal(state.requests.at(-1).path, listPath)
assert.ok(!view.text().includes('Safari'))
assert.match(view.text(), /暂无可管理/)
view.app.unmount()
console.log('PASS security 8 device list is lazy, rejects malformed rows, projects only safe fields and cancels remote logout confirmation on account change')

state.confirm = async () => true
state.responses.push(env({list: [knownBrowser, otherBrowser]}))
view = mount()
await tick()
view.click('登录设备')
await tick()
const targetPath = listPath + '/' + otherBrowser.id
state.responses.push(new ApiError('未取得回执', 503))
view.click('退出登录')
await tick()
assert.equal(state.requests.at(-1).path, targetPath)
assert.equal(state.requests.at(-1).init.method, 'DELETE')
assert.match(view.text(), /退出结果尚未确认/)
const mutations = state.requests.filter(r => r.path === targetPath).length
state.responses.push(env({list: [knownBrowser]}))
find(view.root, n => n.props?.['aria-label'] === '刷新登录设备').props.onClick()
await tick()
assert.ok(!view.text().includes('Safari'))
assert.equal(state.requests.filter(r => r.path === targetPath).length, mutations)
view.app.unmount()
console.log('PASS security 9 remote device revocation keeps the current login and recovers a lost acknowledgement by reading the list')

view = mount()
await tick()
const readsAtStart = state.requests.length
blurWindow()
focusWindow()
changeVisibility(true)
view.click('登录设备')
await tick()
focusWindow()
assert.equal(state.requests.length, readsAtStart)
state.responses.push(env({list: [knownBrowser]}))
changeVisibility(false)
focusWindow()
await tick()
assert.equal(state.requests.length, readsAtStart + 1)
assert.match(view.text(), /当前设备/)

let resolveList
state.responses.push(() => new Promise(resolve => { resolveList = resolve }))
blurWindow()
focusWindow()
changeVisibility(false)
assert.equal(state.requests.length, readsAtStart + 2)
blurWindow()
changeVisibility(true)
changeVisibility(false)
focusWindow()
assert.equal(state.requests.length, readsAtStart + 2)
state.responses.push(env({list: [knownBrowser, otherBrowser]}))
resolveList(env({list: [knownBrowser]}))
await tick()
assert.equal(state.requests.length, readsAtStart + 3)
assert.match(view.text(), /Safari/)

state.confirm = () => new Promise(resolve => { releaseConfirmation = resolve })
view.click('退出登录')
blurWindow()
focusWindow()
assert.equal(state.requests.length, readsAtStart + 3)
state.responses.push(env({list: [knownBrowser]}))
releaseConfirmation(false)
await tick()
assert.equal(state.requests.length, readsAtStart + 4)
assert.ok(state.requests.slice(readsAtStart).every(req => req.path === listPath))
assert.doesNotMatch(view.text(), /Safari/)
view.click('修改密码')
await tick()
blurWindow()
focusWindow()
changeVisibility(true)
changeVisibility(false)
await tick()
assert.equal(state.requests.length, readsAtStart + 4)
view.app.unmount()
state.confirm = async () => true
console.log('PASS 登录设备只在面板可见时读取，切回事件合并，进行中读取和退出确认结束后统一核对，离开面板释放监听')

const deviceBuilds = [
  [deviceBuild(undefined), false],
  [deviceBuild(undefined, true), true],
  [deviceBuild('false'), false],
  [deviceBuild('false', true), false],
  [devicesApi, true],
  [deviceBuild('true', true), true],
]
for (const [feature, sendHint] of deviceBuilds) {
  assert.equal((await import(feature)).sendLoginDeviceHint, sendHint)
  const devicesFixture = url(devicesCode.replaceAll(devicesApi, feature))
  const page = (await import(url(componentCode.replaceAll(url(devicesCode), devicesFixture).replaceAll(devicesApi, feature)))).default
  __securityRoute.hash = ''
  const start = state.requests.length
  view = mount(page)
  await tick()
  assert.equal(state.requests.length, start)
  state.responses.push(new ApiError('Not Found', 404))
  view.click('登录设备')
  await tick()
  assert.match(view.text(), /登录设备服务暂未开放，请稍后刷新。/)
  assert.doesNotMatch(view.text(), /暂无可管理/)
  state.responses.push(env({list: [knownBrowser, otherBrowser]}))
  find(view.root, n => n.props?.['aria-label'] === '刷新登录设备').props.onClick()
  await tick()
  assert.match(view.text(), /当前设备/)
  assert.match(view.text(), /Safari · iPhone/)
  assert.doesNotMatch(view.text(), /暂未开放/)
  state.responses.push(env({revoked: true}), env({list: [knownBrowser]}))
  view.click('退出登录')
  await tick()
  assert.match(view.text(), /Safari · iPhone」已退出登录/)
  assert.match(view.text(), /当前设备/)
  assert.ok(!find(view.root, n => n.props?.['aria-label'] === '退出 Safari · iPhone'))
  assert.deepEqual(state.requests.slice(start).map(r => [r.init.method ?? 'GET', r.path]), [
    ['GET', listPath], ['GET', listPath], ['DELETE', targetPath], ['GET', listPath],
  ])
  view.app.unmount()

  __securityRoute.hash = '#login-devices'
  state.responses.push(env({list: [knownBrowser]}))
  view = mount(page)
  await tick()
  assert.match(view.text(), /已登录的网页设备/)
  assert.match(view.text(), /当前设备/)
  assert.equal(state.requests.at(-1).path, listPath)
  view.app.unmount()
}
__securityRoute.hash = ''
delete globalThis.document
delete globalThis.window
console.log('PASS 开发和生产各配置均显示登录设备、支持直链、404 后刷新恢复和退出其他设备')

const loginSource = compile(await fs.readFile('src/api/fishpi.ts', 'utf8'))
  .replace("from './http'", `from '${http}'`)
  .replace("from 'js-md5'", `from '${import.meta.resolve('js-md5')}'`)
  .replace("from './v3-repeater'", `from '${url('export function repeaterList(){}')}'`)
  .replace("from './v3-content'", `from '${url('export function v3Article(){}')}'`)
const fakeId = '01234567-89ab-4cde-8000-123456789abc'
let storageReads = 0
globalThis.window = { localStorage: { getItem() { storageReads++; return fakeId } } }
try {
  for (const [feature, enabled] of deviceBuilds) {
    const { login } = await import(url(loginSource.replace("from './v3-login-devices'", `from '${feature}'`)))
    const readsBeforeLogin = storageReads
    state.responses.push(env({accessToken: 'fixture'}))
    assert.equal(await login('fixture', 'fixture-password', '012345'), 'fixture')
    const req = state.requests.at(-1)
    assert.equal(req.path, '/api/v3/auth/login')
    const expected = { nameOrEmail: 'fixture', userPassword: md5('fixture-password'), mfaCode: '012345' }
    if (enabled) expected.deviceId = fakeId
    assert.deepEqual(JSON.parse(req.init.body), expected)
    assert.equal(storageReads - readsBeforeLogin, enabled ? 1 : 0)
  }
} finally {
  delete globalThis.window
}
console.log('PASS 实际密码登录在兼容模式发送原三字段且不读设备存储，启用时附带持久设备标识')
