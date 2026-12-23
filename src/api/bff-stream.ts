// 只交付已经完整解码的一行。断流时已经完成的块仍有效，余下的读取单独失败。
export function readBffPage<K extends string>(request: Promise<Response>, keys: readonly K[]) {
  const parts = new Map<K, Promise<Response>>()
  const waiting = new Map<K, { resolve: (value: Response) => void; reject: (error: unknown) => void }>()
  for (const key of keys) {
    const pending = new Promise<Response>((resolve, reject) => waiting.set(key, { resolve, reject }))
    // 首屏身份若未通过，后续块不会被任何页面领取。
    void pending.catch(() => {})
    parts.set(key, pending)
  }

  function deliver(line: string) {
    const { key, status, retry, envelope } = JSON.parse(line)
    const slot = waiting.get(key)
    if (!slot || !Number.isInteger(status) || !(status === 200 || status >= 400 && status <= 599) ||
        !envelope || typeof envelope !== 'object' || Array.isArray(envelope) ||
        (status === 200 && (envelope.code !== 0 || !envelope.data)) ||
        (retry !== undefined && (typeof retry !== 'string' || retry.length > 128))) throw new Error('页面数据异常')
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (retry) headers.set('Retry-After', retry)
    slot.resolve(new Response(JSON.stringify(envelope), { status, headers }))
    waiting.delete(key)
  }

  async function receive() {
    const response = await request
    if (!response.ok) {
      // 整体请求受限/拒绝时每个调用仍走原有 HTTP 错误处理。
      for (const slot of waiting.values()) slot.resolve(response.clone())
      waiting.clear()
      void response.body?.cancel().catch(() => {})
      return
    }
    if (!response.body || response.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/x-ndjson') {
      void response.body?.cancel().catch(() => {})
      return
    }
    const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
    let buffer = '', bytes = 0
    try {
      while (waiting.size) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.byteLength
        if (bytes > 16 * 1024 * 1024) break
        // 只扫描新字节，大篇幅正文分成很多网络包时不能反复 split 已经读过的前缀。
        const chunk = decoder.decode(value, { stream: true })
        let start = 0
        for (let end = chunk.indexOf('\n'); end >= 0; end = chunk.indexOf('\n', start)) {
          deliver(buffer + chunk.slice(start, end))
          buffer = ''
          start = end + 1
        }
        buffer += chunk.slice(start)
      }
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') throw reason
      // 不把损坏帧里的原始内容作为异常消息展示或记入诊断。
      // 已交付块不回滚，剩余块由下方统一报读取不完整。
    } finally {
      void reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }

  void receive().catch(reason => {
    for (const slot of waiting.values()) slot.reject(reason)
    waiting.clear()
  }).finally(() => {
    for (const slot of waiting.values()) slot.resolve(new Response(
      JSON.stringify({ code: 'invalid_response', msg: '页面数据不完整，请重试读取' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    ))
    waiting.clear()
  })

  return (key: K) => {
    const part = parts.get(key)
    parts.delete(key)
    return part
  }
}
