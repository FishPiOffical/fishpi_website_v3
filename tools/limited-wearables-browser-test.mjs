// 在内存中打包实际组件。浏览器所有请求均由本地夹具响应，不连接开发服务器或真实账号。
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'http://127.0.0.1:5173'
const entry = resolve('limited-fixture.js')
const fixture = `
import { createApp, h, ref } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useChatPreferencesStore } from '@/stores/chatPreferences'
import { useLimitedShopStore } from '@/stores/limitedShop'
import { useWorkModeStore } from '@/stores/workMode'
import { decodeChatMessage } from '@/api/v3-chat-messages'
import MemberLayout from '@/components/member/MemberLayout.vue'
import ChatBubble from '@/components/ChatBubble.vue'
import OwnerMedals from '@/components/settings/OwnerMedals.vue'
import '@/styles/base.css'
import '@/styles/inner-pages.css'
import '@/styles/work-mode.css'
import '@/packs'

const router = createRouter({ history:createMemoryHistory(), routes:[{path:'/member/:userName', component:MemberLayout}] })
const pinia = createPinia()
const auth = useAuthStore(pinia)
const shop = useLimitedShopStore(pinia)
const preferences = useChatPreferencesStore(pinia)
const work = useWorkModeStore(pinia)
const author = {id:'1', userName:'sample', userNickname:'阿沫', userAvatarURL:'/logo.png'}
const appearance = {version:1,bubbleId:'classic',frameId:'gold'}
const chat = [true,false].map((limited,i)=>decodeChatMessage({
  id:String(i+1),author,client:'',createdAt:1000,type:'text',content:'历史',contentHtml:i ? '之前的聊天' : '戴上夜航，出发了！',
  appearance:limited?{...appearance,nightVoyage:true,moonrise:true}:appearance,
}))
const view = ref('profile')
window.fixture = {auth,preferences,shop,work,view}
const app = createApp({render:() => view.value==='settings' ? h(OwnerMedals)
  : h(MemberLayout,null,{default:()=>h('section',{id:'chat'},chat.map((m,i)=>h(ChatBubble,{
    key:i,chatroom:true,userName:m.author.userName,userId:m.author.id,nickname:m.author.userNickname,avatar:m.author.userAvatarURL,
    self:i===1,appearance:m.appearance,html:m.contentHtml,
  })))})})
app.use(pinia)
app.use(router)
router.push('/member/sample').then(()=>app.mount('#app'))
`
const output = await build({
  configFile:false, envFile:false, logLevel:'error',
  plugins:[vue(), {name:'limited-fixture', resolveId:id=>id===entry ? entry : null, load:id=>id===entry ? fixture : null}],
  resolve:{alias:{'@':resolve('src')}},
  build:{write:false,copyPublicDir:false,cssCodeSplit:false,rolldownOptions:{input:entry,output:{codeSplitting:false}}},
})
const files = output.output
const script = files.find(file => file.type==='chunk' && file.isEntry)
const css = files.find(file => file.fileName.endsWith('.css'))
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/test.css">
<style>#app{padding:18px}#chat{padding:16px;background:var(--fp-card);display:grid;gap:14px;border-radius:10px}</style>
<div id="app"></div><script type="module" src="/test.js"></script>`
const browser = await chromium.launch({channel:'chrome'})
try {
  for (const width of [1180,810,390,320]) {
    const reduced = width === 320
    const saveData = width === 810
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:reduced?'reduce':'no-preference',hasTouch:width<600})
    if (saveData) await page.addInitScript(() => Object.defineProperty(navigator.connection, 'saveData', {get: () => true}))
    page.setDefaultTimeout(6000)
    const assets = new Set(), errors = []
    let limited = {serverNow:1_800_000_000_000,nightVoyageUntil:1_800_000_200_000,aquariumUntil:1_800_000_300_000,moonrise:true}
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',async route=>{
      const url = new URL(route.request().url()), path = url.pathname
      if (url.origin !== origin) return route.abort()
      if (path === '/') return route.fulfill({contentType:'text/html',body:html})
      if (path === '/test.js') return route.fulfill({contentType:'text/javascript',body:script.code})
      if (path === '/test.css') return route.fulfill({contentType:'text/css',body:css.source})
      if (path === '/api/v3/users/sample') {
        assert.equal(url.search,'?includeLoginTime=true')
        return route.fulfill({json:{code:0,data:{id:'1',userName:'sample',userNickname:'阿沫',userIntro:'摸鱼的第九个夏天',userURL:'',userAvatarURL:'/logo.png',limited}}})
      }
      if (path === '/logo.png' || path.startsWith('/images/limited/')) {
        assets.add(path)
        return route.fulfill({path:resolve('public'+path)})
      }
      if (path === '/api/v3/me/medals') return route.fulfill({json:{code:0,data:{list:[],pagination:{total:0,p:1,size:20,pageCount:0}}}})
      return route.fulfill({status:404,json:{code:404}})
    })
    try {
      await page.goto(origin+'/')
      await page.locator('.profile-voyage img[data-user-card]').waitFor()
      await page.waitForFunction(()=>[...document.querySelectorAll('.member-profile img,#chat img')].every(i=>i.complete && i.naturalWidth>0))
      assert.equal(await page.locator('.chat-night-voyage').count(),1)
      assert.equal(await page.locator('.chat-moonrise').count(),1)
      assert.deepEqual(await page.locator('#chat article').evaluateAll(rows=>rows.map(r=>r.dataset.frame)),['night-voyage','gold'])
      assert.ok(!assets.has('/images/limited/c-moonrise.webp'))
      const dimensions = await page.evaluate(()=>{
        const size = selector=>document.querySelector(selector).getBoundingClientRect()
        return [document.documentElement.scrollWidth,size('.profile-voyage').width,size('.profile-voyage img[data-user-card]').width,
          size('.chat-night-voyage').width,size('#chat .fp-avatar').width,size('.profile-aquarium').height,size('.profile-voyage img[data-user-card]').height]
      })
      assert.ok(dimensions[0]<=width && dimensions[1]>dimensions[2] && dimensions[2]>=72 && dimensions[3]>dimensions[4] && dimensions[5]>=100)
      assert.equal(dimensions[2], dimensions[6], '头像必须保持正圆')
      if (reduced || saveData) assert.ok(!assets.has('/images/limited/b-aquarium.mp4'))
      else await page.waitForFunction(()=>document.querySelector('.profile-aquarium video')?.currentTime>0)
      if (process.env.LIMITED_SCREENSHOTS) await page.screenshot({path:'/tmp/worn-'+width+'.png'})
      await page.locator('.moonrise').click()
      await page.waitForFunction(()=>document.querySelector('.moonrise img')?.naturalWidth>=300)
      if (reduced || saveData) {
        assert.ok(!assets.has('/images/limited/c-light.svg'))
        assert.ok(!assets.has('/images/limited/a-spark.svg'))
      }
      else await page.locator('.moonrise .art-light').waitFor()
      if (process.env.LIMITED_SCREENSHOTS) await page.screenshot({path:'/tmp/worn-detail-'+width+'.png'})
      await page.locator('.moonrise').click()
      await page.evaluate(()=>window.fixture.preferences.setSimpleMode(true))
      assert.equal(await page.locator('.chat-night-voyage,.chat-moonrise').count(),0)
      await page.evaluate(()=>window.fixture.preferences.setSimpleMode(false))
      assert.equal(await page.locator('.chat-night-voyage,.chat-moonrise').count(),2)
      await page.evaluate(()=>window.fixture.work.setActive(true))
      assert.equal(await page.locator('.profile-voyage,.moonrise,.profile-aquarium').count(),0)
      assert.equal(await page.locator('.chat-night-voyage,.chat-moonrise').count(),0)
      await page.evaluate(()=>window.fixture.work.setActive(false))
      limited=undefined
      await page.evaluate(()=>{
        window.fixture.auth.account={oId:'1',userName:'sample'}
        window.fixture.auth.accessToken='fixture'
      })
      await page.locator('.member-avatar').waitFor()
      assert.equal(await page.locator('.profile-voyage,.moonrise,.profile-aquarium').count(),0)
      assert.equal(await page.locator('.chat-night-voyage,.chat-moonrise').count(),2)
      await page.evaluate(()=>window.fixture.view.value='settings')
      await page.locator('.moonrise-entry').click()
      assert.deepEqual(await page.evaluate(()=>[window.fixture.shop.open,window.fixture.shop.selected]),[true,'moonrise'])
      assert.deepEqual(errors,[])
      console.log('PASS',width,'头像框、背景、勋章、发送快照、设置入口与省流',dimensions)
    } finally {
      if (errors.length) console.error(errors)
      await page.close()
    }
  }
} finally { await browser.close() }
