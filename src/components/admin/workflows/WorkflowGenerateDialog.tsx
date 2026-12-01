'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { normalizeWorkflowCanvas } from '@/lib/workflows/normalize'
import { validateWorkflow } from '@/lib/workflows/validation'
import type { WorkflowDocument } from '@/lib/workflows/types'

const EXAMPLES = [
  '需求评审流程：AI 拆解验收标准和风险，我确认是否通过，打回时给出修改建议',
  '故障复盘：整理时间线、给出根因假设，我确认后生成改进项',
  '把本周完成和问题整理成周报，我确认后结束',
]

interface WorkflowGenerateDialogProps {
  open: boolean
  onClose: () => void
  onGenerated: (workflow: WorkflowDocument) => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function WorkflowGenerateDialog({ open, onClose, onGenerated }: WorkflowGenerateDialogProps) {
  const [brief, setBrief] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => textareaRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [open])

  if (!open) return null

  const close = () => {
    controllerRef.current?.abort()
    controllerRef.current = null
    setLoading(false)
    setError(null)
    onClose()
  }

  const submit = async () => {
    const value = brief.trim()
    if (!value || loading) return
    setLoading(true)
    setError(null)
    const controller = new AbortController()
    controllerRef.current = controller
    try {
      const response = await fetch('/api/admin/workflows/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: value }),
        signal: controller.signal,
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok || !isRecord(payload) || payload.ok !== true) {
        const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : '生成失败，请稍后重试。'
        setError(message)
        return
      }
      if (!isRecord(payload.workflow) || !Array.isArray(payload.workflow.nodes)) {
        setError('AI 返回的流程结构无效。')
        return
      }
      const normalized = normalizeWorkflowCanvas({ version: 1, activeWorkflowId: null, workflows: [payload.workflow] }).workflows[0]
      const blocking = validateWorkflow(normalized).filter((issue) => issue.severity === 'error')
      if (normalized.nodes.length === 0 || blocking.length > 0) {
        setError(blocking[0]?.message ?? 'AI 生成的流程没有节点。')
        return
      }
      onGenerated(normalized)
      close()
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setError('无法连接生成服务，请稍后重试。')
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
      setLoading(false)
    }
  }

  return (
    <div className="sg-workflow-generate" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <div
        ref={panelRef}
        className="sg-workflow-generate__panel"
        role="dialog"
        aria-modal="true"
        aria-label="用 AI 生成流程"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            close()
            return
          }
          if (event.key === 'Tab') {
            const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('textarea, button')]
            if (focusable.length === 0) return
            const first = focusable[0]
            const last = focusable[focusable.length - 1]
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault()
              last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first.focus()
            }
          }
        }}
      >
        <div className="sg-workflow-generate__header">
          <span className="sg-workflow-generate__icon" aria-hidden><Sparkles size={18} /></span>
          <div>
            <span className="sg-workflow-eyebrow">AI 生成流程</span>
            <h2>用一句话描述你要的流程</h2>
            <p>AI 会生成一条带开始、步骤、判断和结束的完整流程，生成后仍可编辑。</p>
          </div>
        </div>

        <label className="sg-workflow-generate__field">
          <span>流程描述</span>
          <textarea
            ref={textareaRef}
            className="sg-form-textarea"
            rows={4}
            maxLength={600}
            value={brief}
            onChange={(event) => { setBrief(event.target.value); if (error) setError(null) }}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault()
                void submit()
              }
            }}
            placeholder="例如：需求评审流程，AI 拆解验收标准，我确认是否通过，打回时给出修改建议"
            aria-label="流程描述"
          />
          <small>{brief.length} / 600 · ⌘/Ctrl + Enter 生成</small>
        </label>

        <div className="sg-workflow-generate__examples" aria-label="示例描述">
          {EXAMPLES.map((example) => (
            <button type="button" key={example} onClick={() => { setBrief(example); textareaRef.current?.focus() }}>{example}</button>
          ))}
        </div>

        {error ? <p className="sg-workflow-generate__error" role="alert">{error}</p> : null}

        <div className="sg-workflow-generate__footer">
          <button type="button" className="sg-btn sg-btn--ghost" onClick={close} disabled={loading}>取消</button>
          <button type="button" className="sg-btn sg-btn--primary" onClick={() => void submit()} disabled={loading || !brief.trim()}>
            {loading ? <><Loader2 aria-hidden size={15} className="sg-workflow-generate__spinner" />生成中…</> : <><Sparkles aria-hidden size={15} />生成流程</>}
          </button>
        </div>
      </div>
    </div>
  )
}
