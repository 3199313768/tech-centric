import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireApiSuperAdmin } from '@/features/auth/apiRequireUser'
import { deepseekChatCompletion } from '@/features/ai-assistant/deepseek/client'
import { openaiChatCompletion } from '@/features/ai-assistant/openai/chat'
import { POST } from '@/app/api/admin/workflows/generate/route'

vi.mock('@/features/auth/apiRequireUser', () => ({ requireApiSuperAdmin: vi.fn() }))
vi.mock('@/features/ai-assistant/deepseek/client', () => ({ deepseekChatCompletion: vi.fn() }))
vi.mock('@/features/ai-assistant/openai/chat', () => ({ openaiChatCompletion: vi.fn() }))

const validSpec = {
  name: '需求评审',
  description: '需求 → AI 拆解 → 结束',
  inputs: [{ id: 'requirement', name: '需求原文', type: 'text', required: true }],
  steps: [{
    type: 'ai',
    title: 'AI 拆解需求',
    description: '提炼验收标准',
    systemPrompt: '你是产品经理。',
    promptTemplate: '需求：{{inputs.requirement}}',
    outputVariable: 'analysis',
  }],
}

let userIndex = 0
function request(body: unknown): Request {
  return new Request('http://localhost/api/admin/workflows/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

beforeEach(() => {
  vi.clearAllMocks()
  userIndex += 1
  vi.mocked(requireApiSuperAdmin).mockResolvedValue({ user: { id: `user-${userIndex}` } as never, response: null })
  vi.mocked(deepseekChatCompletion).mockResolvedValue(JSON.stringify(validSpec))
  vi.mocked(openaiChatCompletion).mockResolvedValue(JSON.stringify(validSpec))
})

describe('workflow generation route', () => {
  it('rejects unauthenticated requests', async () => {
    vi.mocked(requireApiSuperAdmin).mockResolvedValue({ user: null, response: NextResponse.json({ error: '请先登录' }, { status: 401 }) })
    const response = await POST(request({ brief: '需求评审' }))
    expect(response.status).toBe(401)
    expect(deepseekChatCompletion).not.toHaveBeenCalled()
  })

  it('rejects empty or oversized briefs', async () => {
    expect((await POST(request({ brief: '   ' }))).status).toBe(400)
    expect((await POST(request({ brief: 'x'.repeat(601) }))).status).toBe(400)
    expect(deepseekChatCompletion).not.toHaveBeenCalled()
  })

  it('returns a validated complete workflow', async () => {
    const response = await POST(request({ brief: '做一个需求评审流程' }))
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.ok).toBe(true)
    expect(payload.workflow.name).toBe('需求评审')
    expect(payload.workflow.nodes).toHaveLength(3)
    expect(payload.workflow.edges).toHaveLength(2)
  })

  it('retries once with feedback when the model output is invalid', async () => {
    vi.mocked(deepseekChatCompletion).mockResolvedValueOnce('not json').mockResolvedValueOnce(JSON.stringify(validSpec))
    const response = await POST(request({ brief: '需求评审' }))
    expect(response.status).toBe(200)
    expect(deepseekChatCompletion).toHaveBeenCalledTimes(2)
  })

  it('returns a safe error when both attempts fail', async () => {
    vi.mocked(deepseekChatCompletion).mockResolvedValue('{"name":"缺步骤"}')
    const response = await POST(request({ brief: '需求评审' }))
    expect(response.status).toBe(422)
    const payload = await response.json()
    expect(payload.ok).toBe(false)
    expect(payload.error).toContain('AI 生成的流程未通过检查')
    expect(deepseekChatCompletion).toHaveBeenCalledTimes(2)
  })

  it('falls back to the OpenAI-compatible provider when DeepSeek is unavailable', async () => {
    vi.mocked(deepseekChatCompletion).mockRejectedValue(new Error('DeepSeek request failed: 402 {"error":"Insufficient Balance"}'))
    const response = await POST(request({ brief: '需求评审' }))
    expect(response.status).toBe(200)
    expect(openaiChatCompletion).toHaveBeenCalledTimes(1)
  })

  it('returns a safe error when both providers fail', async () => {
    vi.mocked(deepseekChatCompletion).mockRejectedValue(new Error('DeepSeek request failed: 402 {"error":"Insufficient Balance"}'))
    vi.mocked(openaiChatCompletion).mockRejectedValue(new Error('OpenAI request failed: 401 {"error":"bad key"}'))
    const response = await POST(request({ brief: '需求评审' }))
    expect(response.status).toBe(503)
    const payload = await response.json()
    expect(payload.error).toContain('余额不足')
    expect(payload.error).not.toContain('bad key')
  })

  it('rate limits repeated generation for the same user', async () => {
    vi.mocked(requireApiSuperAdmin).mockResolvedValue({ user: { id: 'rate-user' } as never, response: null })
    expect((await POST(request({ brief: '第一个流程' }))).status).toBe(200)
    expect((await POST(request({ brief: '第二个流程' }))).status).toBe(429)
  })
})
