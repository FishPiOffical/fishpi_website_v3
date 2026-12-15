import {ApiError,request} from './http'
/** Server-owned six-hour deduplication; no identity/window/count supplied by the browser. */
export async function registerArticleRead(articleId:string,signal?:AbortSignal):Promise<boolean>{
 if(!/^[1-9][0-9]{0,18}$/.test(articleId))throw new ApiError('文章ID不合法',422)
 const value=await request<{code:number;data?:{articleId?:unknown;recorded?:unknown}}>(`/api/v3/articles/${articleId}/reads`,{method:'POST',body:'{}',cache:'no-store',signal})
 if(value?.code!==0||value.data?.articleId!==articleId||typeof value.data.recorded!=='boolean')throw new ApiError('阅读登记响应不正确',502)
 return value.data.recorded
}

/** 只在已登记的正文真正可见时计时。长于一屏的文章须向下阅读，整篇一屏时须看见全文。 */
export function observeLongRead(articleId: string, signal: AbortSignal, current: () => boolean) {
  if (typeof document === 'undefined' || signal.aborted) return
  const body = document.querySelector('.la-content')
  if (!body) return
  let elapsed = 0, progress = 0, last = 0
  function reset() { last = 0 }
  function stop() {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', reset)
    window.removeEventListener('blur', reset)
    signal.removeEventListener('abort', stop)
  }
  const timer = window.setInterval(() => {
    if (!current() || !body.isConnected) return stop()
    const rect = body.getBoundingClientRect(), viewport = window.innerHeight
    if (document.hidden || !document.hasFocus() || rect.height <= 0 || rect.top >= viewport || rect.bottom <= 0) return reset()
    const now = performance.now()
    if (last && now - last < 1500) elapsed += now - last
    last = now
    const range = rect.height - viewport
    const percent = range > 0 ? Math.floor(-rect.top * 100 / range) : rect.top >= 0 && rect.bottom <= viewport ? 100 : 0
    progress = Math.max(progress, Math.min(100, percent))
    if (elapsed < 15000 || progress < 20) return
    stop()
    void request(`/api/v3/articles/${articleId}/reading-progress`, {
      method: 'POST', cache: 'no-store', signal, __backgroundReport: true,
      body: JSON.stringify({ visibleSeconds: Math.min(86400, Math.floor(elapsed / 1000)), progress }),
    }).catch(() => { /* 阅读统计失败不打断阅读，也不在后台自动重发。 */ })
  }, 500)
  document.addEventListener('visibilitychange', reset)
  window.addEventListener('blur', reset)
  signal.addEventListener('abort', stop, { once: true })
}
