#!/usr/bin/env node
/** Execute actual finite route builders against the current backend registry. Transport stops before any network or response DTO. */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import ts from 'typescript'
const at=process.argv.indexOf('--routes');if(at<0||!process.argv[at+1])throw Error('--routes requires current backend contract audit JSON')
const registry=JSON.parse(await fs.readFile(process.argv[at+1],'utf8'));if(registry.count!==registry.routes?.length||registry.missingDocs?.length||registry.missingRoutes?.length||registry.duplicates?.length||registry.problems?.length)throw Error('Incomplete backend registry')
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),routes=registry.routes.map(r=>({...r,regex:new RegExp('^'+r.path.split(/\{[^}]+\}/).map(escape).join('[^/]+')+'$')}))
const state=globalThis.__routeBuilderProbe={calls:[],stop:new Error('probe stops at transport; no HTTP')},url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64')
const http=url(`export class ApiError extends Error{constructor(message,status=0,code){super(message);this.status=status;this.code=code}}export function getAuthContextVersion(){return 1}export function getAccessToken(){return 'synthetic-probe'}export async function request(path,init){globalThis.__routeBuilderProbe.calls.push({path,method:init?.method||'GET'});throw globalThis.__routeBuilderProbe.stop}`),cache=new Map()
async function moduleURL(file,chain=[]){file=path.resolve(file);if(cache.has(file))return cache.get(file);if(chain.includes(file))throw Error('Unexpected runtime cycle: '+file)
 let code=ts.transpileModule(await fs.readFile(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
 const imports=[...code.matchAll(/from\s*['"]([^'"]+)['"]/g)].map(m=>m[1])
 for(const spec of new Set(imports)){
   const target = spec === './http' ? http
     : spec.startsWith('.') ? await moduleURL(path.resolve(path.dirname(file), spec + '.ts'), [...chain, file])
     : spec.startsWith('@/utils/') ? await moduleURL('src/' + spec.slice(2) + '.ts', [...chain, file])
     : import.meta.resolve(spec)
   code=code.replaceAll(`from '${spec}'`,`from '${target}'`).replaceAll(`from "${spec}"`,`from "${target}"`)
 }
 const value=url(code);cache.set(file,value);return value
}
const load=async name=>import(await moduleURL('src/api/'+name+'.ts'))
async function probe(label,call){const before=state.calls.length;try{await call()}catch(error){if(error!==state.stop)throw error}assert.equal(state.calls.length,before+1,label+' must reach exactly one actual transport call');const result=state.calls.at(-1),pathname=result.path.split(/[?#]/)[0];assert.ok(routes.some(r=>r.method===result.method&&r.regex.test(pathname)),label+' has no registered '+result.method+' '+pathname)}
let api=await load('v3-article-interactions')
for(const [resource,kinds]of [['articles',['vote','thanks','reward']],['comments',['vote','thanks','accept']]])for(const kind of kinds){await probe(resource+'/'+kind+' GET',()=>api.readArticleInteraction(kind,'100',resource));for(const choice of kind==='vote'?['up',null]:[null])await probe(resource+'/'+kind+' write',()=>api.writeArticleInteraction(kind,'100',choice,'probe',resource))}
console.log('PASS route builder 1 actual article/comment vote/thanks/reward/accept methods match current registered graph')
api=await load('v3-content-relations');for(const kind of ['tag','collection','subscription']){await probe(kind+' GET',()=>api.readContentRelation(kind,'100'));for(const value of [true,false])await probe(kind+' write',()=>api.setContentRelation(kind,'100',value,'probe'))}
console.log('PASS route builder 2 real tag follow/collection/subscription finite maps use registered GET/PUT/DELETE')
api=await load('v3-reactions');for(const kind of ['article','comment','chat']){await probe(kind+' reaction GET',()=>api.readReactions(kind,'100',[]));for(const choice of ['like',null])await probe(kind+' reaction write',()=>api.writeReaction(kind,'100',choice,'probe',[{value:'like',emoji:'👍'}]))}
console.log('PASS route builder 3 real reaction kind branches and explicit-set/delete use registered routes')
api=await load('v3-revisions');for(const kind of ['article','comment']){await probe(kind+' revision page',()=>api.revisionPage(kind,'100'));for(const id of ['101','current'])await probe(kind+' revision detail',()=>api.revisionDetail(kind,'100',{id,time:kind==='comment'&&id==='current'?null:1,index:1,current:id==='current'}))}
console.log('PASS route builder 4 actual history type/detail/current and query builders match registered GET resources')
api=await load('v3-breezemoons');await probe('breezemoon page',()=>api.fetchV3Breezemoons());await probe('breezemoon detail',()=>api.fetchV3Breezemoon('100'));for(const kind of ['create','update','delete'])await probe('breezemoon '+kind,()=>api.writeV3Breezemoon(kind,'100','probe content','probe'))
console.log('PASS route builder 5 optional slash/target plus POST/PUT/DELETE dynamic breezemoon branch matches registered graph')
api=await load('v3-profile');for(const name of ['fetchV3Profile','fetchV3Personality','fetchV3PersonalityOptions','fetchV3Qq','fetchV3ProfileTags','fetchV3Avatar'])await probe(name,()=>api[name]());for(const [name,value]of [['saveV3Profile',{userNickname:'probe',userIntro:'',userURL:''}],['saveV3Personality','INTJ'],['saveV3Qq','00123'],['saveV3ProfileTags','probe'],['saveV3Avatar','https://example.invalid/a.png']])await probe(name,()=>api[name](value,'probe'))
console.log('PASS route builder 6 real private profile resource wrapper and each exported setting use registered GET/PUT')
api=await load('v3-app-login');await probe('app request',()=>api.createAppLoginRequest());await probe('app status',()=>api.readAppLoginStatus('A'.repeat(43)));for(const value of ['approve','deny'])await probe('app '+value,()=>api.decideAppLogin('A'.repeat(43),value))
console.log('PASS route builder 7 actual web APP request/status/decision prefix builder matches registered POST resources')
api=await load('v3-security');const proof={currentPassword:'a'.repeat(32)};await probe('MFA state',()=>api.fetchV3MfaState());await probe('password',()=>api.changeV3Password(proof,'b'.repeat(32)));await probe('prepare MFA',()=>api.prepareV3Mfa(proof));for(const enable of [true,false])await probe('MFA '+enable,()=>api.setV3Mfa(proof,enable,'probe','A'.repeat(43),'123456'));for(const kind of ['phone','email']){const target=kind==='phone'?'13800000000':'probe@example.invalid';await probe(kind+' verification',()=>api.requestV3ContactCode(kind,target,proof,{lot_number:'probe',captcha_output:'probe',pass_token:'probe',gen_time:'probe'}));await probe(kind+' change',()=>api.changeV3Contact(kind,target,proof,'123456'))}
console.log('PASS route builder 8 actual sensitive-setting/contact resource and method enums match registered routes; transport never sends proofs')
api=await load('v3-article-owner');await probe('owner source',()=>api.articleOwnerProof('100'));for(const kind of ['delete','stick'])await probe('owner '+kind,()=>api.writeArticleOwner({kind,id:'100',key:'probe'}))
console.log('PASS route builder 9 owner proof and path/method-correlated delete/stick branches match current graph')
api=await load('v3-posts');await probe('post source',()=>api.postSource('100'));await probe('draft page',()=>api.draftPage());await probe('draft source',()=>api.draftSource('100'));for(const [op,id]of [['publish',''],['edit','100'],['draft-save',''],['draft-save','100'],['draft-delete','100']])await probe(op+' '+id,()=>api.writePost({op,id,input:op==='draft-delete'?{}:op==='publish'?{title:'probe',content:'probe body'}:{title:'probe'},key:'probe'}))
console.log('PASS route builder 10 mutable post/draft URL-method pairs and both create/edit branches match current registry')
api=await load('v3-repeater');for(const kind of ['',...api.REPEATER_KINDS.map(v=>v.value)]){await probe('repeater list '+kind,()=>api.repeaterList(kind));await probe('repeater next '+kind,()=>api.repeaterNext(kind))}for(const kind of api.REPEATER_KINDS.map(v=>v.value))await probe('repeater publish '+kind,()=>api.writeRepeater({kind:'publish',type:kind,content:'probe body',key:'probe'}));for(const liked of [true,false])await probe('repeater like '+liked,()=>api.writeRepeater({kind:'like',id:'100',liked,key:'probe'}))
console.log('PASS route builder 11 query concatenation and mutable repeater publish/like methods match registered resources')
api=await load('v3-inventory');await probe('bag',()=>api.fetchV3Bag());for(const kind of ['checkin1day','checkin2days','patchCheckinCard','nameCard','points'])await probe('inventory '+kind,()=>api.executeV3Inventory({kind,userName:'probe-user'},'probe'))
console.log('PASS route builder 12 actual card and point-name resource enums match current methods without making financial requests')
const report={scope:'Actual TS URL/method construction only; synthetic inputs, captured transport, no network, auth or response validation; other generic forwarders and external RhyPic remain separate',modules:cache.size,calls:state.calls.length,matchedCalls:state.calls.length,registeredRoutes:registry.count,requests:state.calls}
const jsonAt=process.argv.indexOf('--json');if(jsonAt>=0){if(!process.argv[jsonAt+1])throw Error('--json requires output path');await fs.writeFile(process.argv[jsonAt+1],JSON.stringify(report,null,2)+'\n')}
console.log(JSON.stringify({...report,requests:undefined}))
