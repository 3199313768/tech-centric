import { NextResponse } from 'next/server'

import { parseRagFeedbackPayload, upsertRagFeedback } from '@/features/ai-assistant/rag/feedback'
import { readLimitedRequestBody } from '@/features/ai-assistant/rag/limitedBody'
import { isRagFeedbackRateLimited } from '@/features/ai-assistant/rag/rateLimit'

const MAX_BODY_BYTES = 2_048

function getClientIp(req: Request) {
  const forwardedFor = req.headers.get('x-forwarded-for')
  if (forwardedFor) return forwardedFor.split(',')[0].trim()
  return req.headers.get('x-real-ip') || 'anonymous'
}

export async function POST(req: Request) {
  try {
    if (await isRagFeedbackRateLimited(getClientIp(req))) {
      return NextResponse.json({ error: '请求过于频繁，请稍后再试' }, { status: 429 })
    }

    const bodyResult = await readLimitedRequestBody(req, MAX_BODY_BYTES)
    if (!bodyResult.ok) {
      return NextResponse.json({ error: '请求内容过大' }, { status: 413 })
    }

    let body: unknown
    try {
      body = JSON.parse(bodyResult.body)
    } catch {
      return NextResponse.json({ error: '反馈格式无效' }, { status: 400 })
    }

    const parsed = parseRagFeedbackPayload(body)
    if (!parsed.ok) {
      return NextResponse.json({ error: '反馈格式无效' }, { status: 400 })
    }

    const result = await upsertRagFeedback(parsed.value)
    if (result === 'missing-response') {
      return NextResponse.json({ error: '回答不存在' }, { status: 404 })
    }

    return new Response(null, { status: 204 })
  } catch (error) {
    console.error('RAG feedback error:', error)
    return NextResponse.json({ error: '反馈暂时无法保存，请稍后再试' }, { status: 500 })
  }
}
