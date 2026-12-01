import { NextResponse } from 'next/server'
import { requireApiSuperAdmin } from '@/features/auth/apiRequireUser'
import { deepseekChatCompletion, type DeepSeekMessage } from '@/features/ai-assistant/deepseek/client'
import { openaiChatCompletion } from '@/features/ai-assistant/openai/chat'
import { buildWorkflowFromSpec, parseWorkflowGenerationSpec, WORKFLOW_GENERATION_SYSTEM_PROMPT } from '@/features/studio/workflows/generator'

const MAX_BODY_BYTES = 8 * 1024
const MAX_PROMPT_CHARS = 600
const COOLDOWN_MS = 8_000
const lastGeneratedAt = new Map<string, number>()

export const maxDuration = 120


function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorResponse(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status })
}

function buildMessages(brief: string, previousError: string | null): DeepSeekMessage[] {
  const user = `<user_brief>\n${brief}\n</user_brief>\n\n请只生成满足规则的流程 JSON。`
  if (!previousError) return [{ role: 'system', content: WORKFLOW_GENERATION_SYSTEM_PROMPT }, { role: 'user', content: user }]
  return [
    { role: 'system', content: WORKFLOW_GENERATION_SYSTEM_PROMPT },
    { role: 'user', content: user },
    { role: 'user', content: `上一次输出没有通过校验：${previousError}\n请修正后重新输出完整 JSON，不要解释。` },
  ]
}

export async function POST(request: Request) {
  const auth = await requireApiSuperAdmin()
  if (auth.response) return auth.response

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > MAX_BODY_BYTES) return errorResponse('请求内容过大。', 413)
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse('请求格式无效。', 400)
  }
  if (!isRecord(body) || typeof body.brief !== 'string') return errorResponse('请提供一句话流程描述。', 400)
  const brief = body.brief.trim()
  if (!brief) return errorResponse('请提供一句话流程描述。', 400)
  if (brief.length > MAX_PROMPT_CHARS) return errorResponse(`描述最多 ${MAX_PROMPT_CHARS} 字。`, 400)

  // requireApiSuperAdmin 已保证 user 非空，这里不再重复判空。
  const userId = auth.user.id
  const now = Date.now()
  const last = lastGeneratedAt.get(userId)
  if (last && now - last < COOLDOWN_MS) {
    const retryAfter = Math.max(1, Math.ceil((COOLDOWN_MS - (now - last)) / 1000))
    const response = errorResponse('生成太频繁，请稍等几秒再试。', 429)
    response.headers.set('Retry-After', String(retryAfter))
    return response
  }
  if (lastGeneratedAt.size > 500) {
    // Map 按插入顺序迭代，淘汰最早的一条，防止长期运行后无界增长。
    const oldest = lastGeneratedAt.keys().next()
    if (!oldest.done) lastGeneratedAt.delete(oldest.value)
  }
  lastGeneratedAt.set(userId, now)
  // 说明：这是单实例内存限流，冷启动/多实例会各自计数；跨实例限流需要数据库或 Redis，
  // 当前仓库没有对应基础设施，因此先保留 best-effort 行为。

  let lastError = 'AI 返回的流程结构不符合要求。'
  let deepseekDown = false
  let lastProviderError = ''
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const messages = buildMessages(brief, attempt === 1 ? null : lastError)
    let raw: string | null = null
    if (!deepseekDown) {
      try {
        raw = await deepseekChatCompletion({
          messages,
          temperature: 0.3,
          timeoutMs: 30_000,
          responseFormat: { type: 'json_object' },
        })
      } catch (error) {
        deepseekDown = true
        lastProviderError = error instanceof Error ? error.message : ''
      }
    }
    if (!raw) {
      try {
        raw = await openaiChatCompletion({ messages, temperature: 0.3, timeoutMs: 35_000 })
      } catch (error) {
        const fallbackMessage = error instanceof Error ? error.message : ''
        if (/402|insufficient|balance/i.test(lastProviderError)) {
          return errorResponse('DeepSeek 账户余额不足，备用 AI 服务也不可用，请充值后重试。', 503)
        }
        if (/401|unauthorized|api key/i.test(lastProviderError) && /401|unauthorized|api key/i.test(fallbackMessage)) {
          return errorResponse('AI 服务未配置或密钥无效。', 503)
        }
        return errorResponse('AI 生成服务暂时不可用，请稍后重试。', 502)
      }
    }
    const parsed = parseWorkflowGenerationSpec(raw)
    if (!parsed.ok) {
      lastError = parsed.error
      continue
    }
    const built = buildWorkflowFromSpec(parsed.spec)
    if (!built.ok) {
      lastError = built.error
      continue
    }
    return NextResponse.json({ ok: true, workflow: built.workflow })
  }
  return errorResponse(`AI 生成的流程未通过检查：${lastError}`, 422)
}
