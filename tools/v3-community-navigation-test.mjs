import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { classicSwitchHref, communityPath, navigateCommunityLink, vCommunityLinks } from '../src/router/communityLinks.ts'

const dom = new JSDOM('<div id="app"></div>', {url:'https://new.fishpi.cn/'})
const { window } = dom
for (const key of ['window','document','history','HTMLElement','SVGElement','Element','localStorage']) {
  Object.defineProperty(globalThis, key, {value: window[key], configurable: true})
}
const { createApp, defineComponent, h, withDirectives, nextTick, ref } = await import('vue')
const { createPinia, setActivePinia } = await import('pinia')
const { createMemoryHistory, createRouter } = await import('vue-router')
const { useLoginLink } = await import('../src/composables/useLoginLink.ts')
const { siteShortcut, useWorkModeStore } = await import('../src/stores/workMode.ts')
const { useChatPreferencesStore } = await import('../src/stores/chatPreferences.ts')

for (const path of ['/article/123?comment=23#comment23','/cr#chatroom9','/recent?p=2','/member/fish','/tag/%E9%B1%BC','/domain/java','/column/1']) {
  for (const site of ['https://fishpi.cn','http://fishpi.cn','https://new.fishpi.cn','']) {
    assert.equal(communityPath(site + path), path)
  }
}
for (const path of ['/games/adarkroom/', '/activity/gobang', '/admin', '/api/v3/me', '/charge/point', '/login',
  'https://fishpi.cn.example.com/article/1','https://example.com@fishpi.cn/article/1','https://fishpi.cn:8100/cr',
  '//elsewhere.test/article/1','https://fishpi.cn//example.com','/tag/%2F','/member/%5c%5cevil','/article/not-an-id',
  'data:text/html,test','javascript:void(0)','blob:https://fishpi.cn/cr','/member/%zz']) assert.equal(communityPath(path),null,path)
console.log('PASS 1 migrated routes preserve queries and anchors, unrelated origins and classic resources untouched')

function expectClassic(path, next = path) {
  const href = classicSwitchHref(path)
  assert.equal(href, 'https://fishpi.cn/__frontend/classic?next=' + encodeURIComponent(next), path)
  assert.equal(new URL(href).searchParams.get('next'), next)
  assert.equal(communityPath(href), null)
}
for (const path of ['/', '/?p=2#items', '/cr', '/cr#chatroom9', '/cr?oId=23', '/recent?p=2', '/recent/hot',
  '/recent/good', '/recent/reply', '/recent/long', '/hot', '/qna', '/perfect', '/column', '/column/123',
  '/breezemoons?p=2', '/member/Fish-42', '/member/Fish-42/breezemoons', '/member/Fish-42/breezemoons/23',
  '/download', '/search', '/search?q=%E9%B1%BC+%2B+%26&p=2', '/tags', '/domains', '/tag/123',
  '/domain/456?p=2', '/tag/%E9%B1%BC', '/domain/fish-pi', '/top', '/top/checkin', '/top/online',
  '/top/balance', '/top/consumption', '/top/profession', '/top/donate', '/top/perfect', '/top/invite',
  '/top/xiaoice', '/top/evolve', '/top/adr', '/top/mofish', '/top/smallmofish', '/top/lifeRestart', '/top/emoji',
  '/article/123?p=2&m=1&sort=oldest&comment=23&author=a%2Bb#comment23']) expectClassic(path)
expectClassic('/article/123/', '/article/123')
expectClassic('/article/123/?comment=23#comment23', '/article/123?comment=23#comment23')
expectClassic('/cr/?mode=full#chatroom45', '/cr#chatroom45')
expectClassic('/cr#unrelated', '/cr')
expectClassic('/recent/?p=3&redirect=/login#list', '/recent?p=3')
expectClassic('/search?q=a%2Bb%26c&token=unused', '/search?q=a%2Bb%26c')
expectClassic('/article/123?apiKey=unused&comment=23#comment23', '/article/123?comment=23#comment23')
expectClassic('/article/123#invalid%zz', '/article/123')
expectClassic('/article/123#access_token%3Dunused', '/article/123')
expectClassic('/?token=unused#access_token=unused', '/')
expectClassic('/article/123#', '/article/123')
for (const path of ['/login?redirect=/article/7', '/reset-pwd?token=test', '/settings/account', '/member/fish/points',
  '/top/links', '/watch', '/article/0', '/article/01', '/article/abc', '/article/123/edit', '/article/123%2Fedit',
  '/column/0', '/member/../cr', '/tag/%2e%2e', '/domain/%2Fcr', '/tag/%252F', '/tag/%5C', '/tag/%00',
  '/tag/%zz', '/tag/a/b', '//example.org', '/\\example.org', 'https://fishpi.cn/', '/tag/' + 'a'.repeat(4096)]) {
  expectClassic(path, '/')
}
console.log('PASS classic switch preserves shared pages and locations, drops private fields and stays outside SPA routing')

const router = createRouter({history:createMemoryHistory(), routes:['/login','/reset-pwd','/cr','/recent','/article/:id'].map(path=>({path,component:{}}))})
await router.push('/cr?mode=full#chatroom45')
const html = ref('<a href="https://fishpi.cn/article/7"><span>查看</span></a><a href="https://fishpi.cn/cr" target="_blank">另开</a><a href="https://fishpi.cn/cr" download>下载</a>')
const renders = []
const app = createApp(defineComponent({setup(){
  const login = useLoginLink()
  return ()=>{
    renders.push(login.value)
    return withDirectives(h('div', {innerHTML:html.value}),[[vCommunityLinks]])
  }
}}))
app.use(router).mount('#app')
await nextTick()
assert.equal(renders[0].query.redirect,'/cr?mode=full')
assert.equal(renders.at(-1).query.redirect,'/cr?mode=full#chatroom45')
const anchors = document.querySelectorAll('a')
assert.equal(anchors[0].getAttribute('href'),'/article/7')
assert.equal(anchors[1].getAttribute('href'),'/cr')
assert.equal(anchors[2].getAttribute('href'),'https://fishpi.cn/cr')
const calls = []
document.addEventListener('click',e => {
  navigateCommunityLink(e,{push:path=>calls.push(path)})
  e.preventDefault()
})
function click(target, init={}) {
  target.dispatchEvent(new window.MouseEvent('click',{bubbles:true,cancelable:true,...init}))
}
for (const extra of [{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true},{button:1}]) click(anchors[0],extra)
click(anchors[1]); click(anchors[2])
assert.deepEqual(calls,[])
click(anchors[0].firstChild)
html.value = '<a href="https://fishpi.cn/cr#chatroom99">消息</a>'
await nextTick()
click(document.querySelector('a'))
assert.deepEqual(calls,['/article/7','/cr#chatroom99'])
await router.push('/recent?p=2')
assert.equal(renders.at(-1).query.redirect,'/recent?p=2')
await router.push('/reset-pwd?token=test')
assert.equal(renders.at(-1),'/login')
app.unmount()
console.log('PASS 2 real Vue mount, dynamic HTML, new tabs, native modifiers and login return')

setActivePinia(createPinia())
const prefs = useChatPreferencesStore(), work = useWorkModeStore()
prefs.setSimpleMode(false)
work.setActive(true)
assert.equal(prefs.simpleMode,true)
assert.equal(localStorage.getItem('fp.chat.simpleMode'),'false')
assert.equal(prefs.showMountEffects,false)
work.setActive(false)
assert.equal(prefs.simpleMode,false)
prefs.setSimpleMode(true)
work.setActive(true)
work.setShortcuts(false)
setActivePinia(createPinia())
const nextWork = useWorkModeStore(), nextChat = useChatPreferencesStore()
nextWork.restore(); nextChat.restore()
assert.equal(nextWork.active,true)
assert.equal(nextWork.shortcuts,false)
nextWork.setActive(false)
assert.equal(nextChat.simpleMode,true)
console.log('PASS 3 restoring work mode never overwrites the saved chat appearance')

const shortcuts = []
document.addEventListener('keydown',event=>{
  const shortcut = siteShortcut(event)
  if (shortcut) shortcuts.push(shortcut.code)
})
function key(target, options) {
  target.dispatchEvent(new window.KeyboardEvent('keydown',{altKey:true,code:'KeyW',bubbles:true,...options}))
}
for (const t of ['input','textarea','select']) key(document.body.appendChild(document.createElement(t)))
const rich = document.body.appendChild(document.createElement('div'))
rich.setAttribute('role','textbox')
key(rich.appendChild(document.createElement('span')))
for (const option of [{repeat:true},{altKey:false},{ctrlKey:true},{metaKey:true},{shiftKey:true},{isComposing:true}]) key(document.body,option)
assert.deepEqual(shortcuts,[])
const keys=['KeyW','Digit1','Digit2','Digit3']
for(const code of keys) key(document.body,{code})
assert.deepEqual(shortcuts,keys)
console.log('PASS 4 keyboard shortcuts skip typing, IME composition, auto-repeat and other modifiers')
dom.window.close()
