import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deepseekChatCompletion } from '@/features/ai-assistant/deepseek/client'
import { openaiChatCompletion } from '@/features/ai-assistant/openai/chat'
import { executeWorkflowAi, type ExecuteWorkflowAiInput } from './aiExecutor'

vi.mock('@/features/ai-assistant/deepseek/client', () => ({ deepseekChatCompletion: vi.fn() }))
vi.mock('@/features/ai-assistant/openai/chat', () => ({ openaiChatCompletion: vi.fn() }))

const config = {
  provider: 'deepseek' as const,
  systemPrompt: 'You are concise.',
  promptTemplate: 'Summarize the topic.',
  temperature: 0.2,
  responseFormat: 'text' as const,
  outputVariable: 'summary',
  maxRetries: 2,
  timeoutMs: 5_000,
}

const input: ExecuteWorkflowAiInput = { config, systemPrompt: config.systemPrompt, prompt: config.promptTemplate, attempt: 1 }

beforeEach(() => {
  process.env.DEEPSEEK_API_KEY = 'server-secret'
  process.env.OPENAI_API_KEY = 'fallback-secret'
})

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  delete process.env.DEEPSEEK_API_KEY
  delete process.env.OPENAI_API_KEY
})

describe('server workflow ai executor', () => {
  it('returns bounded output and usage without exposing credentials', async () => {
    vi.mocked(deepseekChatCompletion).mockResolvedValue('short answer')
    const result = await executeWorkflowAi(input)
    expect(result).toEqual({ ok: true, output: 'short answer', usage: { inputChars: 36, outputChars: 12 }, retryable: false })
    expect(JSON.stringify(result)).not.toContain('server-secret')
    expect(openaiChatCompletion).not.toHaveBeenCalled()
  })

  it('returns a non-retryable configuration error when no provider is configured', async () => {
    delete process.env.DEEPSEEK_API_KEY
    delete process.env.OPENAI_API_KEY
    const result = await executeWorkflowAi(input)
    expect(result).toMatchObject({ ok: false, retryable: false })
    expect(result.ok ? '' : result.error).toContain('未配置')
    expect(deepseekChatCompletion).not.toHaveBeenCalled()
  })

  it('falls back to the configured OpenAI-compatible provider when DeepSeek is unavailable', async () => {
    vi.mocked(deepseekChatCompletion).mockRejectedValue(new Error('DeepSeek request failed: 402 {"error":"Insufficient Balance"}'))
    vi.mocked(openaiChatCompletion).mockResolvedValue('fallback answer')
    const result = await executeWorkflowAi(input)
    expect(result).toMatchObject({ ok: true, output: 'fallback answer' })
    expect(openaiChatCompletion).toHaveBeenCalledWith(expect.objectContaining({ responseFormat: 'text', maxTokens: 3_000 }))
    expect(JSON.stringify(result)).not.toContain('fallback-secret')
  })

  it('uses the fallback provider when DeepSeek has no key', async () => {
    delete process.env.DEEPSEEK_API_KEY
    vi.mocked(openaiChatCompletion).mockResolvedValue('fallback answer')
    const result = await executeWorkflowAi(input)
    expect(result).toMatchObject({ ok: true, output: 'fallback answer' })
    expect(deepseekChatCompletion).not.toHaveBeenCalled()
  })

  it('keeps JSON response format through the fallback path', async () => {
    vi.mocked(deepseekChatCompletion).mockRejectedValue(new Error('DeepSeek request failed: 500 upstream'))
    vi.mocked(openaiChatCompletion).mockResolvedValue('{"summary":"ok"}')
    const result = await executeWorkflowAi({ ...input, config: { ...config, responseFormat: 'json' } })
    expect(result.ok && result.output).toEqual({ summary: 'ok' })
    expect(openaiChatCompletion).toHaveBeenCalledWith(expect.objectContaining({ responseFormat: 'json' }))
  })

  it('returns a clear non-retryable error when both providers report insufficient balance', async () => {
    vi.mocked(deepseekChatCompletion).mockRejectedValue(new Error('DeepSeek request failed: 402 {"error":"Insufficient Balance"}'))
    vi.mocked(openaiChatCompletion).mockRejectedValue(new Error('OpenAI request failed: 402 {"error":"Insufficient Balance"}'))
    const result = await executeWorkflowAi(input)
    expect(result).toMatchObject({ ok: false, retryable: false })
    expect(result.ok ? '' : result.error).toContain('余额不足')
  })

  it('classifies timeout and upstream retryable failures when fallback is unavailable', async () => {
    delete process.env.OPENAI_API_KEY
    vi.mocked(deepseekChatCompletion).mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
    await expect(executeWorkflowAi(input)).resolves.toMatchObject({ ok: false, retryable: true })
    vi.mocked(deepseekChatCompletion).mockRejectedValueOnce(new Error('DeepSeek request failed: 429 rate limited'))
    await expect(executeWorkflowAi(input)).resolves.toMatchObject({ ok: false, retryable: true, status: 429 })
    vi.mocked(deepseekChatCompletion).mockRejectedValueOnce(new Error('DeepSeek request failed: 500 upstream'))
    await expect(executeWorkflowAi(input)).resolves.toMatchObject({ ok: false, retryable: true, status: 500 })
  })
})
