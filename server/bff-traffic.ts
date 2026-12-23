// 仅在主站把整台网站机当成一个来源时使用。记录已发出的请求占用的时间，
// 不排队、不等待、不改变上游限流。多个域名和 SSR 共用一个估计值。
export function createBffTraffic(intervalMs: number, clock = () => performance.now()) {
  if (!Number.isInteger(intervalMs) || intervalMs < 1 || intervalMs > 1000) {
    throw new Error('FP_BFF_SHARED_INTERVAL_MS 必须是 1 到 1000 的整数')
  }
  const horizon = 2000
  const maxVisitors = 256
  const occupied = new Map<string, number>()
  let next = 0
  let uncertainUntil = 0
  let cleanup: ReturnType<typeof setTimeout> | undefined

  function dispatched(ip?: string) {
    const now = clock()
    // 每次续期都移到末尾，按预计释放时间依次移除，不扫描仍在使用的条目。
    for (const [visitor, end] of occupied) {
      if (end > now) break
      occupied.delete(visitor)
    }
    next = Math.min(now + horizon, Math.max(now, next) + intervalMs)
    if (ip) {
      occupied.delete(ip)
      if (occupied.size < maxVisitors) occupied.set(ip, next)
      else uncertainUntil = next // 无法可靠区分来源时，维持原有请求路径。
    }
    if (cleanup) cleanup.refresh()
    else cleanup = setTimeout(() => { occupied.clear(); cleanup = undefined }, horizon).unref()
  }

  function wouldQueueBehindOthers(ip: string) {
    const now = clock()
    // 同一来源已有在途工作时保留原路径，不拆分自己的配额。
    // 只剩半个间隔时，额外一次浏览器往返通常得不偿失。
    return now >= uncertainUntil && next - now > intervalMs / 2 && (occupied.get(ip) ?? 0) <= now
  }

  // 刚建立的两条连接可能乱序到达主站。只让次要读取晚发一个很小的间隔。
  const articleLeadMs = Math.min(6, Math.floor(intervalMs / 10))
  return { dispatched, wouldQueueBehindOthers, articleLeadMs }
}
