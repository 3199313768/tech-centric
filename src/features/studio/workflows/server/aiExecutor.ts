import { deepseekChatCompletion } from '@/features/ai-assistant/deepseek/client'
import { openaiChatCompletion } from '@/features/ai-assistant/openai/chat'
import { parseAiOutput } from '../aiResult'
import type { WorkflowAiConfig, WorkflowJsonValue } from '../types'

export type ExecuteWorkflowAiInput = {
  config: WorkflowAiConfig
  systemPrompt: string
  prompt: string
  attempt: number
  signal?: AbortSignal
}

export type ExecuteWorkflowAiResult =
  | { ok: true; output: WorkflowJsonValue; usage: { inputChars: number; outputChars: number }; retryable: false }
  | { ok: false; error: string; retryable: boolean; status?: number }

function getStatus(error: unknown): number | undefined {
  const message = error instanceof Error ? error.message : ''
  const match = message.match(/(?:failed:|status)\s*(\d{3})/i)
  return match ? Number(match[1]) : undefined
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || /timeout|aborted/i.test(error.message))
}

function isMissingKey(error: unknown): boolean {
  return error instanceof Error && /(?:DEEPSEEK|OPENAI)_API_KEY is not configured/i.test(error.message)
}

function isRetryableStatus(status: number | undefined): boolean {
  return status === 429 || (status !== undefined && status >= 500)
}

function isNetwork(error: unknown): boolean {
  return error instanceof Error && /network|fetch|connect|socket/i.test(error.message)
}

function toSafeError(error: unknown, status?: number): { error: string; retryable: boolean } {
  if (isMissingKey(error)) return { error: 'AI 服务未配置，请联系管理员。', retryable: false }
  if (status === 402) return { error: 'AI 服务余额不足，请联系管理员。', retryable: false }
  if (status === 401) return { error: 'AI 服务鉴权失败，请联系管理员。', retryable: false }
  if (isAbort(error)) return { error: 'AI 执行超时，可重试。', retryable: true }
  if (isRetryableStatus(status) || isNetwork(error)) return { error: 'AI 服务暂时不可用，可重试。', retryable: true }
  return { error: 'AI 执行失败，请检查节点配置。', retryable: false }
}

function combineErrors(
  primaryError: unknown,
  primaryStatus: number | undefined,
  fallbackError: unknown,
  fallbackStatus: number | undefined,
): { error: string; retryable: boolean; status?: number } {
  const status = fallbackStatus ?? primaryStatus
  const bothAuth = (primaryStatus === 401 || isMissingKey(primaryError)) && (fallbackStatus === 401 || isMissingKey(fallbackError))
  if (bothAuth) return { error: 'AI 服务未配置或密钥无效，请联系管理员。', retryable: false, ...(status ? { status } : {}) }
  if (fallbackStatus === 401) return { error: 'AI 服务鉴权失败，请联系管理员。', retryable: false, status }
  if (fallbackStatus === 402) return { error: 'AI 服务余额不足，请联系管理员。', retryable: false, status }
  if (primaryStatus === 402 && !isRetryableStatus(fallbackStatus) && !isAbort(fallbackError) && !isNetwork(fallbackError)) {
    return { error: 'AI 服务余额不足，请联系管理员。', retryable: false, status }
  }
  if (isRetryableStatus(primaryStatus) || isRetryableStatus(fallbackStatus) || isAbort(primaryError) || isAbort(fallbackError) || isNetwork(primaryError) || isNetwork(fallbackError)) {
    return { error: 'AI 服务暂时不可用，可重试。', retryable: true, ...(status ? { status } : {}) }
  }
  return { error: 'AI 执行失败，请检查节点配置。', retryable: false, ...(status ? { status } : {}) }
}

export async function executeWorkflowAi(input: ExecuteWorkflowAiInput): Promise<ExecuteWorkflowAiResult> {
  const deepseekKey = Boolean(process.env.DEEPSEEK_API_KEY)
  const openaiKey = Boolean(process.env.OPENAI_API_KEY)
  if (!deepseekKey && !openaiKey) return { ok: false, error: 'AI 服务未配置，请联系管理员。', retryable: false }

  const inputChars = input.systemPrompt.length + input.prompt.length
  const messages = [
    ...(input.systemPrompt ? [{ role: 'system' as const, content: input.systemPrompt }] : []),
    { role: 'user' as const, content: input.prompt },
  ]

  let raw: string | null = null
  let primaryError: unknown = null
  let primaryStatus: number | undefined
  if (deepseekKey) {
    try {
      raw = await deepseekChatCompletion({
        messages,
        temperature: input.config.temperature,
        timeoutMs: input.config.timeoutMs,
        signal: input.signal,
        ...(input.config.responseFormat === 'json' ? { responseFormat: { type: 'json_object' as const } } : {}),
      })
    } catch (error) {
      primaryError = error
      primaryStatus = getStatus(error)
    }
  }

  if (raw === null && openaiKey) {
    try {
      raw = await openaiChatCompletion({
        messages,
        temperature: input.config.temperature,
        timeoutMs: input.config.timeoutMs,
        maxTokens: 3_000,
        responseFormat: input.config.responseFormat,
        signal: input.signal,
      })
    } catch (error) {
      const fallbackStatus = getStatus(error)
      return { ok: false, ...combineErrors(primaryError, primaryStatus, error, fallbackStatus) }
    }
  }

  if (raw === null) {
    return { ok: false, ...toSafeError(primaryError, primaryStatus), ...(primaryStatus ? { status: primaryStatus } : {}) }
  }

  const parsed = parseAiOutput(raw, input.config.responseFormat)
  if (!parsed.ok) return parsed
  return { ok: true, output: parsed.value, usage: { inputChars, outputChars: raw.length }, retryable: false }
}
