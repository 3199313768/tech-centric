export type LimitedBodyResult =
  | { ok: true; body: string }
  | { ok: false; tooLarge: true }

/**
 * 读取有大小上限的请求体。
 *
 * 放在 `lib/` 而不是 Route Handler 内，因为 Next.js 的 Route 文件只允许导出
 * HTTP 方法、config 等约定字段；导出普通函数会导致 `next build` 的类型检查失败。
 */
export async function readLimitedRequestBody(
  req: Request,
  maxBytes: number,
): Promise<LimitedBodyResult> {
  const contentLengthHeader = req.headers.get('content-length')
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader)
    if (Number.isFinite(contentLength) && contentLength >= 0 && contentLength > maxBytes) {
      return { ok: false, tooLarge: true }
    }
  }

  if (!req.body) return { ok: true, body: '' }

  const reader = req.body.getReader()
  const decoder = new TextDecoder()
  let body = ''
  let totalBytes = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    totalBytes += value.byteLength
    if (totalBytes > maxBytes) {
      await reader.cancel()
      return { ok: false, tooLarge: true }
    }
    body += decoder.decode(value, { stream: true })
  }

  body += decoder.decode()
  return { ok: true, body }
}
