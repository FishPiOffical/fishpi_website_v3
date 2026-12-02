import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'
const url=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText).toString('base64')
const diagnostics = url(await fs.readFile('src/utils/captchaDiagnostics.ts','utf8'))
const actualHttp = url((await fs.readFile('src/api/http.ts','utf8'))
  .replace("from '@/utils/captchaDiagnostics'", `from '${diagnostics}'`)
  .replace("from '@/utils/riskCaptcha'", `from '${url('export function ensureRiskCaptcha(){throw Error("Unexpected dialog")}')}'`))
const { retryAfterAt } = await import(actualHttp)
let now=100000, id=0, tickets=0, token='A'
const originalNow=Date.now;Date.now=()=>now
const timers=new Map()
globalThis.__heartbeat={retryAfterAt,get token(){return token},request:async path=>({code:0,data:{ticket:`ticket_${++tickets}`,path:'/api/v3/realtime',channel:path.includes('articles/')?'article':path.includes('/chat/')?'chat':path.includes('/messages/')?'messages':path.includes('/breezemoons/')?'breezemoons':'notifications',articleId:'2'}}),set(fn,delay,repeat=false){timers.set(++id,{fn,delay,repeat});return id},clear(id){timers.delete(id)}}
const shim=url(`export const retryAfterAt=globalThis.__heartbeat.retryAfterAt; export class ApiError extends Error{};export const getAccessToken=()=>globalThis.__heartbeat.token;export const request=globalThis.__heartbeat.request`)
const source=(await fs.readFile('src/api/v3-realtime.ts','utf8')).replaceAll('import.meta.env.SSR','false').replace("from './http'",`from '${shim}'`).replace("from './v3-chat-messages'",`from '${url('export const decodeChatMessage=()=>{}')}'`).replaceAll('setTimeout(', '__heartbeat.set(').replaceAll('setInterval(', '( (fn,ms)=>__heartbeat.set(fn,ms,true))(').replaceAll('clearTimeout(', '__heartbeat.clear(').replaceAll('clearInterval(', '__heartbeat.clear(')
class Socket{static OPEN=1;static CONNECTING=0;static all=[];readyState=1;sent=[];constructor(url){this.url=url;Socket.all.push(this)}send(data){this.sent.push(JSON.parse(data))}close(){this.readyState=3}addEventListener(){}}
globalThis.WebSocket=Socket
globalThis.window=Object.assign(new EventTarget(),{location:{protocol:'http:',host:'fixture'}})
globalThis.document=Object.assign(new EventTarget(),{visibilityState:'visible'})
const rt=await import(url(source)),tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve()},message=(s,type,data={})=>s.onmessage?.({data:JSON.stringify({type,data})}),intervals=()=>[...timers.values()].filter(t=>t.repeat)
async function retry(){const entry=[...timers].find(([,t])=>!t.repeat);assert.ok(entry);timers.delete(entry[0]);entry[1].fn();await tick();return Socket.all.at(-1)}
for(const channel of ['notifications','messages','chat','article']){
 let updates=0
 const start=()=>channel==='notifications'?rt.subscribeNotificationChanges(()=>updates++):channel==='messages'?rt.subscribeMessageChanges(()=>updates++):channel==='article'?rt.subscribeArticleChanges('2',()=>updates++):rt.subscribeChatChanges(()=>{},state=>{if(state==='ready')updates++})
 const ready=s=>{message(s,'authentication.required');message(s,'ready',{channel,articleId:'2'})}
 let stop=start();await tick();let s=Socket.all.at(-1)
 assert.equal(intervals().length,0);ready(s);assert.equal(intervals().length,1)
 for(let n=0;n<5;n++){now+=25000;message(s,channel+'.changed',{articleId:'2'});intervals()[0].fn();assert.equal(s.sent.at(-1).type,'ping');message(s,'pong')}
 assert.equal(s.sent.filter(x=>x.type==='ping').length,5)
 const oldMessage=s.onmessage,oldClose=s.onclose,oldError=s.onerror,oldInterval=intervals()[0].fn,oldTicket=s.sent[0].ticket
 now+=61000;window.dispatchEvent(new Event('focus'));assert.equal(s.readyState,3);assert.equal(intervals().length,0)
 s=await retry();const before=updates;ready(s);assert.ok(updates>before);assert.notEqual(s.sent[0].ticket,oldTicket);assert.equal(new URL(s.url).search,'')
 oldClose();oldError();oldMessage({data:'bad json'});oldInterval();assert.equal(intervals().length,1);assert.equal(s.readyState,1)
 // Business traffic does not satisfy pong liveness.
 now+=25000;intervals()[0].fn();now+=25000;message(s,channel+'.changed');intervals()[0].fn();now+=25000;intervals()[0].fn();assert.equal(s.readyState,3)
 s=await retry();ready(s);window.dispatchEvent(new Event('online'));assert.equal(s.readyState,3)
 s=await retry();ready(s);s.onclose({code:1008});s=await retry();ready(s) // server authorization expiry
 stop();assert.equal(timers.size,0)
 stop=start();await tick();s=Socket.all.at(-1);ready(s);token=null;stop();assert.equal(timers.size,0);token='A'
 window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));assert.equal(timers.size,0)
 console.log(`PASS ${channel}: 125s ping/pong, suspension, fresh ticket, state reconciliation, stale callbacks, missing pong, online, expiry close, logout, cleanup`)
}
let dispose
// A consumer can synchronously unmount during ready; do not leak an interval.
dispose=rt.subscribeChatChanges(()=>{},state=>{if(state==='ready')dispose()})
await tick();let socket=Socket.all.at(-1);message(socket,'authentication.required');message(socket,'ready',{channel:'chat'});assert.equal(timers.size,0)
dispose=rt.subscribeNotificationChanges(()=>{});await tick();socket=Socket.all.at(-1);message(socket,'authentication.required');message(socket,'ready',{channel:'notifications'});message(socket,'ready',{channel:'notifications'});assert.equal(intervals().length,0);assert.equal(socket.readyState,3);dispose();assert.equal(timers.size,0)
console.log('PASS synchronous ready disposal and duplicate ready never leak/duplicate heartbeat')
// 真实订阅状态机：显式验证码拒绝不能当作文章删除，解封事件须重新取票。
const originalRequest=globalThis.__heartbeat.request
let captchaBlocked=true, captchaTickets=0, unavailable=0
globalThis.__heartbeat.request=async path=>{
 captchaTickets++
 if(captchaBlocked)throw Object.assign(new Error('captcha'),{status:403,code:'captcha_required'})
 return originalRequest(path)
}
const captchaShim=url(`export const retryAfterAt=globalThis.__heartbeat.retryAfterAt; export class ApiError extends Error{static [Symbol.hasInstance](e){return typeof e?.status==='number'}};export const getAccessToken=()=>globalThis.__heartbeat.token;export const request=(...args)=>globalThis.__heartbeat.request(...args)`)
const captchaRt=await import(url(source.replace(shim,captchaShim)))
dispose=captchaRt.subscribeArticleChanges('2',()=>{},()=>unavailable++)
await tick();assert.equal(captchaTickets,1);assert.equal(unavailable,0);assert.equal(timers.size,0)
captchaBlocked=false
const previousSockets=Socket.all.length
window.dispatchEvent(new Event('fp:captcha-passed'));await tick()
assert.equal(captchaTickets,2);assert.equal(Socket.all.length,previousSockets+1)
socket=Socket.all.at(-1);message(socket,'authentication.required');message(socket,'ready',{channel:'article',articleId:'2'})
assert.equal(intervals().length,1)
window.dispatchEvent(new Event('fp:captcha-passed'));await tick();assert.equal(captchaTickets,2)
dispose();window.dispatchEvent(new Event('fp:captcha-passed'));await tick();assert.equal(captchaTickets,2);assert.equal(timers.size,0)
console.log('PASS captcha-blocked realtime: no unavailable callback, fresh ticket after proof, no duplicate connection and listener cleanup')

let ticketFailure, ticketCalls=0
globalThis.__heartbeat.request=async path=>{
 ticketCalls++
 if(ticketFailure)throw Object.assign(new Error('ticket failed'),ticketFailure)
 return originalRequest(path)
}
async function startFailedChat(failure){
 ticketCalls=0;ticketFailure=failure
 const states=[]
 const stop=captchaRt.subscribeChatChanges(()=>{},state=>states.push(state))
 await tick()
 assert.equal(ticketCalls,1)
 ticketFailure=null
 return {stop,states}
}
for(const [failure,delay] of [
 [{status:429,retryAfter:'3'},3_000],
 [{status:429,retryAfter:'date'},5_000],
 [{status:429},60_000],
 [{status:0,code:'home_reads_paused',retryAfter:'60'},60_000],
]){
 if(failure.retryAfter==='date')failure.retryAfter=new Date(now+delay).toUTCString()
 const {stop,states}=await startFailedChat(failure)
 assert.equal(states.at(-1),'closed')
 assert.equal([...timers.values()][0].delay,delay)
 window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));await tick()
 assert.equal(ticketCalls,1)
 now+=delay-1;await retry();assert.equal(ticketCalls,1)
 assert.equal([...timers.values()][0].delay,1)
 now++;socket=await retry();assert.equal(ticketCalls,2)
 message(socket,'authentication.required');message(socket,'ready',{channel:'chat'})
 assert.equal(states.at(-1),'ready')
 window.dispatchEvent(new Event('fp:home-reads-resumed'));await tick();assert.equal(ticketCalls,2)
 stop();assert.equal(timers.size,0)
}
for(const failure of [{status:0,code:'home_reads_paused'},{status:0,code:'home_reads_paused',retryAfter:'60'},{status:401},{status:403}]){
 const {stop,states}=await startFailedChat(failure)
 const paused=failure.code==='home_reads_paused'
 assert.equal(states.at(-1),paused?'closed':'blocked')
 window.dispatchEvent(new Event('fp:home-reads-resumed'))
 window.dispatchEvent(new Event('fp:home-reads-resumed'));await tick()
 assert.equal(ticketCalls,paused?2:1)
 stop();assert.equal(timers.size,0)
}
const cooldown=await startFailedChat({status:429})
cooldown.stop();assert.equal(timers.size,0)
window.dispatchEvent(new Event('fp:home-reads-resumed'));await tick();assert.equal(ticketCalls,1)
console.log('PASS chat 429 and homepage recovery: deadline, fresh ticket, no duplicates, auth handling and cleanup')

const subscriptions = [
  ['notifications', rt => rt.subscribeNotificationChanges],
  ['messages', rt => rt.subscribeMessageChanges],
  ['article', rt => changed => rt.subscribeArticleChanges('2', changed)],
  ['breezemoons', rt => changed => rt.subscribeBreezemoonChanges(changed, () => {})],
]
for (const [channel, subscribe] of subscriptions) {
  for (const failure of [{ status: 429, retryAfter: '3' }, { code: 'home_reads_paused', status: 0 }]) {
    ticketCalls = 0
    ticketFailure = failure
    const sockets = Socket.all.length
    let changes = 0
    const changed = () => changes++
    const stop = subscribe(captchaRt)(changed, changed)
    await tick()
    assert.equal(ticketCalls, 1)
    assert.equal(Socket.all.length, sockets)
    ticketFailure = null
    if (failure.status === 429) {
      assert.equal(timers.size, 1)
      window.dispatchEvent(new Event('fp:home-reads-resumed'))
      now += 2999
      await retry()
      assert.equal(ticketCalls, 1)
      now++
      await retry()
    } else {
      assert.equal(timers.size, 0)
      window.dispatchEvent(new Event('fp:home-reads-resumed'))
      window.dispatchEvent(new Event('fp:home-reads-resumed'))
      await tick()
    }
    assert.equal(ticketCalls, 2)
    assert.equal(Socket.all.length, sockets + 1)
    const recovered = Socket.all.at(-1)
    message(recovered, 'authentication.required')
    message(recovered, 'ready', { channel, articleId: '2' })
    assert.equal(intervals().length, 1)
    if (channel === 'article' || channel === 'breezemoons') message(recovered, channel + '.changed', { articleId: '2' })
    assert.equal(changes, 1, channel)
    stop()
    assert.equal(timers.size, 0)
  }
}
// A very long server cooldown needs several bounded timers. A timer surviving a
// credential change must never request a ticket for the new account.
const longDelay = 3_000_000_000
const previousToken = token
const longCooldown = await startFailedChat({status:429,retryAfter:String(longDelay / 1_000)})
assert.equal([...timers.values()][0].delay, 2_147_483_647)
now += 2_147_483_647
await retry()
assert.equal([...timers.values()][0].delay, longDelay - 2_147_483_647)
token = 'another-account'
now += longDelay - 2_147_483_647
await retry()
assert.equal(ticketCalls, 1)
longCooldown.stop()
assert.equal(timers.size, 0)
token = previousToken
console.log('PASS unread, article and breezemoon tickets recover after cooldown or explicit resume; long deadlines and account changes are isolated')
Date.now=originalNow
