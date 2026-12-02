import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
import { ref, watch, reactive, effectScope } from 'vue'
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64')
const events=[],originalFetch=globalThis.fetch,originalWindow=globalThis.window
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})
globalThis.window={dispatchEvent:e=>events.push(e.type),setTimeout,clearTimeout}
try {
 const source=compile(await fs.readFile('src/api/http.ts','utf8')).replaceAll('import.meta.env.SSR','false').replaceAll('import.meta.env.VITE_API_TARGET',"''").replace("from '@/utils/riskCaptcha'",`from '${url('export const ensureRiskCaptcha = () => globalThis.__offlineCaptcha()')}'`)
 const api=await import(url(source))
 for(const status of [502,503,504]) {globalThis.fetch=async()=>new Response('unavailable',{status});const before=events.length;await assert.rejects(api.request('/api/v3/statistics'),e=>e.code==='offline'&&e.status===status);assert.equal(events.length,before+1)}
 for(const status of [401,403,404,422,503]) {globalThis.fetch=async()=>json({code:'resource_error',msg:'resource error'},status);const before=events.length;await assert.rejects(api.request('/api/v3/fixture'),e=>e.code!=='offline');assert.equal(events.length,before)}
 console.log('PASS gateway outage emits offline; permissions and JSON resource 503 stay local')
 const optionsPath = '/api/v3/auth/captcha-options'
 const healthy = () => json({ code: 0, data: { provider: 'geetest4', captchaId: 'fixture-id' } })
 const challenge = () => json({ code: 'captcha_required' }, 403)
 let proofs = 0
 globalThis.__offlineCaptcha = async () => { proofs++ }
 async function probe(responses, expected, expectedProofs = 0) {
   const calls = [], before = proofs
   globalThis.fetch = async (path, init) => {
     calls.push([path, init.method ?? 'GET', new Headers(init.headers).has('Authorization')])
     return responses[calls.length - 1]()
   }
   if (expected === 'captcha_required') {
     await assert.rejects(api.pingApi(), error => error.status === 403 && error.code === expected)
   } else {
     assert.equal(await api.pingApi(), expected)
   }
   assert.deepEqual(calls, responses.map(() => [optionsPath, 'GET', false]))
   assert.equal(proofs - before, expectedProofs)
 }
 api.setAccessToken('offline-probe-test-token')
 for (const response of [
   () => new Response('bad', { status: 502 }), () => json({ code: 0 }, 503),
   () => new Response('<html>login</html>'), () => json({ code: 'forbidden' }, 403),
   () => json({ code: 'captcha_required' }, 429), () => json({ code: 'captcha_required' }, 200),
   () => new Response('{', { headers: { 'Content-Type': 'application/json' } }), () => json({ code: 0, data: {} }),
 ]) await probe([response], false)
 await probe([healthy], true)
 await probe([challenge, healthy], true, 1)
 await probe([challenge, challenge], 'captcha_required', 1)
 await probe([challenge, () => json({ code: 0, data: {} })], false, 1)
 globalThis.__offlineCaptcha = async () => { proofs++; throw new Error('已取消人机验证') }
 await probe([challenge], 'captcha_required', 1)
 assert.equal(api.getAccessToken(), 'offline-probe-test-token')
 const entered = Promise.withResolvers(), confirmed = Promise.withResolvers()
 globalThis.__offlineCaptcha = () => { entered.resolve(); return confirmed.promise }
 let reads = 0
 globalThis.fetch = async () => ++reads === 1 ? challenge() : healthy()
 const controller = new AbortController()
 const pendingProbe = api.pingApi(8000, controller.signal)
 await Promise.race([entered.promise, pendingProbe.then(() => assert.fail('验证码应在探测结束前出现'))])
 const otherProbe = api.pingApi()
 assert.equal(reads, 1)
 controller.abort()
 confirmed.resolve()
 assert.equal(await pendingProbe, false)
 assert.equal(await otherProbe, true)
 assert.equal(reads, 2)
 api.setAccessToken(null)
 assert.equal(api.isOfflineError(new api.ApiError('cancel',0,'aborted')),false)
 console.log('PASS offline probe validates full responses, ordinary errors stay offline, explicit challenge waits for verification and rechecks once; cancellation stops recovery')
 let releasePublic,publicCalls=0;globalThis.fetch=()=>{publicCalls++;return new Promise(resolve=>releasePublic=resolve)}
 const firstPublic=api.request('/api/v3/articles?p=1'),secondPublic=api.request('/api/v3/articles?p=1');assert.equal(publicCalls,1);releasePublic(json({code:0,data:{list:[{id:'1'}]}}));const [firstValue,secondValue]=await Promise.all([firstPublic,secondPublic]);firstValue.data.list[0].id='mutated';assert.equal(secondValue.data.list[0].id,'1')
 const nextPublic=api.request('/api/v3/articles?p=1');assert.equal(publicCalls,2);releasePublic(json({code:0,data:{list:[]}}));await nextPublic
 let privateReleases=[];globalThis.fetch=()=>{publicCalls++;return new Promise(r=>privateReleases.push(r))};const privateOne=api.request('/api/v3/me'),privateTwo=api.request('/api/v3/me');assert.equal(privateReleases.length,2);for(const resolve of privateReleases)resolve(json({code:0,data:{}}));await Promise.all([privateOne,privateTwo])
 console.log('PASS public list requests share only concurrent reads, clone each result, never cache completed responses or merge private reads')

 const shell=await fs.readFile('src/layouts/AppShell.vue','utf8'),start=shell.indexOf('const apiOffline ='),end=shell.indexOf('\nonMounted(',start),route=reactive({name:'article',fullPath:'/article/123?p=2#comment456'}),calls=[]
 let finish;const router={replace:target=>{calls.push(target);return new Promise(resolve=>finish=resolve)}}
 let publicReady=false;const pageHost={value:{querySelector:()=>publicReady?{}:null}}
 const scope=effectScope(),model=scope.run(()=>new Function('ref','watch','auth','route','getAuthContextVersion','router','pageHost',compile(shell.slice(start,end))+';return {onApiOffline,apiOffline}')(ref,watch,reactive({accessToken:null,account:null}),route,api.getAuthContextVersion,router,pageHost))
 model.onApiOffline();model.onApiOffline();assert.deepEqual(calls,[{path:'/offline',query:{from:route.fullPath}}]);finish();await Promise.resolve();await Promise.resolve();route.name='offline';model.onApiOffline();assert.equal(calls.length,1);route.name='home';publicReady=true;model.onApiOffline();assert.equal(calls.length,1);assert.equal(model.apiOffline.value,true);publicReady=false;model.onApiOffline();assert.equal(calls.length,2);finish();scope.stop()
 console.log('PASS actual shell handler preserves full path and suppresses concurrent/recursive navigation')
} finally {delete globalThis.__offlineCaptcha;globalThis.fetch=originalFetch;globalThis.window=originalWindow}
