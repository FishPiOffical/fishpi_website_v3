// 版本由客户端构建写入。更新只协调版本切换，不接管 fetch、缓存页面或重放用户请求。
const releaseId = '__FP_RELEASE_ID__'

self.addEventListener('message', event => {
  if (event.data?.type !== 'fp:activate-release' || event.data.id !== releaseId) return
  // 浏览器会通知其他标签页控制器已变更，只有发起更新的页面可以自行刷新。
  event.waitUntil(self.skipWaiting())
})
