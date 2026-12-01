import { proxyFetch } from '@/features/ai-assistant/rag/proxyFetch'

export type OpenAiChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

type OpenAiChatOptions = {
  messages: OpenAiChatMessage[]
  temperature?: number
  timeoutMs?: number
  maxTokens?: number
  responseFormat?: 'json' | 'text'
  signal?: AbortSignal
}

type OpenAiResponse = {
  choices?: Array<{ message?: { content?: string } }>
}

/**
 * OpenAI 兼容中转的 JSON 补全。
 * 仅在工作流生成时作为 DeepSeek 不可用（余额/网络/鉴权）的备用通道。
 */
export async function openaiChatCompletion({ messages, temperature = 0.3, timeoutMs = 45_000, maxTokens = 2_500, responseFormat = 'json', signal }: OpenAiChatOptions): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured')
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
  const model = process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini'
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const abortFromCaller = () => controller.abort(signal?.reason)
  if (signal?.aborted) abortFromCaller()
  else signal?.addEventListener('abort', abortFromCaller, { once: true })
  try {
    const response = await proxyFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(responseFormat === 'json' ? { response_format: { type: 'json_object' } } : {}),
      }),
    })
    if (!response.ok) {
      const detail = await response.text()
      throw new Error(`OpenAI request failed: ${response.status} ${detail.slice(0, 200)}`)
    }
    const payload = await response.json() as OpenAiResponse
    const content = payload.choices?.[0]?.message?.content?.trim()
    if (!content) throw new Error('OpenAI returned empty content')
    return content
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}
