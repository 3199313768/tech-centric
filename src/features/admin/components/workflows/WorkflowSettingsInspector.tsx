'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Plus, Trash2 } from 'lucide-react'
import { isWorkflowPortDataType } from '@/features/studio/workflows/guards'
import { nextInputId } from '@/features/studio/workflows/inspector'
import { WORKFLOW_PORT_DATA_TYPES } from '@/features/studio/workflows/labels'
import type { WorkflowDocument, WorkflowPort } from '@/features/studio/workflows/types'

export type WorkflowMetaPatch = Partial<Pick<WorkflowDocument, 'name' | 'description' | 'inputs' | 'variables' | 'settings'>>

/** 检查项点击后要求属性面板聚焦的字段；nonce 保证连续点击同一项也能重新触发。 */
export type WorkflowSettingsFocusRequest = { target: 'entry'; nonce: number }

interface WorkflowSettingsInspectorProps {
  workflow: WorkflowDocument
  readOnly: boolean
  health: ReactNode
  focusRequest: WorkflowSettingsFocusRequest | null
  onUpdateWorkflow: (patch: WorkflowMetaPatch) => void
}

/** 优先用 Clipboard API；非安全上下文或权限被拒时退回临时 textarea。 */
async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 继续走下面的兼容路径，不让一次权限拒绝打断复制。
  }
  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-1000px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

/** 未选中节点时的流程级设置：名称、说明、入口和运行输入。 */
export function WorkflowSettingsInspector({ workflow, readOnly, health, focusRequest, onUpdateWorkflow }: WorkflowSettingsInspectorProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [entryHighlighted, setEntryHighlighted] = useState(false)
  const copyTimerRef = useRef<number | null>(null)
  const entrySelectRef = useRef<HTMLSelectElement>(null)

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
  }, [])

  // 从「流程检查」点击“入口节点未设置”时，面板会挂载/更新并聚焦到入口选择器。
  useEffect(() => {
    if (!focusRequest || focusRequest.target !== 'entry') return
    const frame = window.requestAnimationFrame(() => {
      entrySelectRef.current?.focus()
      entrySelectRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      setEntryHighlighted(true)
    })
    const timer = window.setTimeout(() => setEntryHighlighted(false), 2000)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [focusRequest])

  const updateInput = (portId: string, patch: Partial<WorkflowPort>) => onUpdateWorkflow({ inputs: workflow.inputs.map((port) => port.id === portId ? { ...port, ...patch } : port) })
  const removeInput = (portId: string) => onUpdateWorkflow({ inputs: workflow.inputs.filter((port) => port.id !== portId) })
  const addInput = () => onUpdateWorkflow({ inputs: [...workflow.inputs, { id: nextInputId(workflow.inputs), name: `输入 ${workflow.inputs.length + 1}`, dataType: 'text' }] })

  const copyToken = async (portId: string, token: string) => {
    const copied = await writeClipboard(token)
    if (!copied) {
      setCopyError('复制失败，请手动选中占位符复制。')
      return
    }
    setCopyError(null)
    setCopiedId(portId)
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800)
  }

  return (
    <aside className="sg-workflow-inspector" aria-label="流程属性">
      {health}
      <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">流程设置</span><h2>{workflow.name}</h2></div><span className="sg-workflow-kind">{workflow.nodes.length} 节点</span></div>
      <label className="sg-workflow-field"><span>流程名称</span><input className="sg-form-input" value={workflow.name} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ name: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>流程说明</span><textarea className="sg-form-textarea" rows={2} value={workflow.description} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ description: event.target.value })} /></label>
      <label className={`sg-workflow-field${entryHighlighted ? ' sg-workflow-field--focus' : ''}`}>
        <span>入口节点</span>
        <select
          ref={entrySelectRef}
          className="sg-form-input"
          value={workflow.settings.entryNodeId ?? ''}
          disabled={readOnly}
          onChange={(event) => onUpdateWorkflow({ settings: { ...workflow.settings, entryNodeId: event.target.value || null } })}
        >
          <option value="">未设置</option>
          {workflow.nodes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>

      <div className="sg-workflow-inspector__section-title">运行输入</div>
      <p className="sg-workflow-inspector__hint">运行时会按这些字段收集输入；复制下方占位符，可直接粘贴到后续节点的 Prompt 或判断条件里。</p>
      {copyError ? <p className="sg-workflow-settings__copy-error" role="alert">{copyError}</p> : null}
      <div className="sg-workflow-settings__list">
        {workflow.inputs.length === 0 ? <p className="sg-workflow-inspector__hint">还没有输入字段。新增后即可在 Prompt 中引用。</p> : workflow.inputs.map((port) => {
          const token = `{{inputs.${port.id}}}`
          const copied = copiedId === port.id
          return (
            <div className="sg-workflow-settings__row" key={port.id}>
              <div className="sg-workflow-settings__row-head">
                <input className="sg-form-input" aria-label={`输入名称：${port.id}`} value={port.name} disabled={readOnly} onChange={(event) => updateInput(port.id, { name: event.target.value })} />
                <select
                  className="sg-form-input sg-workflow-settings__type"
                  aria-label={`输入类型：${port.name}`}
                  value={port.dataType}
                  disabled={readOnly}
                  onChange={(event) => {
                    const next = event.target.value
                    if (isWorkflowPortDataType(next)) updateInput(port.id, { dataType: next })
                  }}
                >
                  {WORKFLOW_PORT_DATA_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                </select>
                <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label={`删除输入：${port.name}`} title="删除输入" disabled={readOnly} onClick={() => removeInput(port.id)}><Trash2 aria-hidden size={13} /></button>
              </div>
              <div className="sg-workflow-settings__row-controls">
                <label className="sg-workflow-settings__check"><input type="checkbox" checked={Boolean(port.required)} disabled={readOnly} onChange={(event) => updateInput(port.id, { required: event.target.checked })} />必填</label>
                <button
                  type="button"
                  className="sg-workflow-settings__copy"
                  data-copied={copied ? 'true' : undefined}
                  aria-label={`复制占位符：${token}`}
                  title={`点击复制 ${token}`}
                  onClick={() => { void copyToken(port.id, token) }}
                >
                  <code>{token}</code>
                  {copied ? <Check aria-hidden size={12} /> : <Copy aria-hidden size={12} />}
                  <span className="sg-sr-only" aria-live="polite">{copied ? '已复制' : ''}</span>
                </button>
              </div>
            </div>
          )
        })}
      </div>
      <button type="button" className="sg-btn sg-btn--ghost" onClick={addInput} disabled={readOnly}><Plus aria-hidden size={14} />新增输入</button>

      <div className="sg-workflow-inspector__section-title">流程概览</div>
      <p className="sg-workflow-inspector__hint">{workflow.nodes.length} 个节点 · {workflow.edges.length} 条连线 · 入口 {workflow.settings.entryNodeId ? '已设置' : '未设置'}</p>
      <p className="sg-workflow-inspector__hint">选中节点后可编辑属性；删除节点会同时移除相连的连线。</p>
    </aside>
  )
}
