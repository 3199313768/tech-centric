'use client'

import type { ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import type { WorkflowDocument, WorkflowEdge } from '@/features/studio/workflows/types'

interface WorkflowEdgeInspectorProps {
  edge: WorkflowEdge
  workflow: WorkflowDocument
  readOnly: boolean
  health: ReactNode
  onUpdateEdge: (edgeId: string, label: string) => void
  onDeleteEdge: (edgeId: string) => void
}

/** 连线属性面板：只编辑展示说明，不参与运行分支判断。 */
export function WorkflowEdgeInspector({ edge, workflow, readOnly, health, onUpdateEdge, onDeleteEdge }: WorkflowEdgeInspectorProps) {
  const source = workflow.nodes.find((item) => item.id === edge.source.nodeId)
  const target = workflow.nodes.find((item) => item.id === edge.target.nodeId)
  return (
    <aside className="sg-workflow-inspector" aria-label="连线属性">
      {health}
      <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">连线属性</span><h2>{source?.title ?? '未知节点'} → {target?.title ?? '未知节点'}</h2></div><span className="sg-workflow-kind">连线</span></div>
      <label className="sg-workflow-field"><span>连线说明</span><input className="sg-form-input" value={edge.condition?.label ?? ''} disabled={readOnly} onChange={(event) => onUpdateEdge(edge.id, event.target.value)} placeholder="例如：分析完成 / 满意" /></label>
      <label className="sg-workflow-field"><span>源端口</span><input className="sg-form-input" value={edge.source.portId} disabled readOnly /></label>
      <label className="sg-workflow-field"><span>目标端口</span><input className="sg-form-input" value={edge.target.portId} disabled readOnly /></label>
      <p className="sg-workflow-inspector__hint">说明只显示在画布连线上，不参与运行判断；实际分支由输出端口决定。</p>
      <div className="sg-workflow-inspector__actions">
        <button type="button" className="sg-btn sg-btn--ghost sg-workflow-inspector__danger" disabled={readOnly} onClick={() => onDeleteEdge(edge.id)}><Trash2 aria-hidden size={14} />删除连线</button>
        <span className="sg-workflow-inspector__hint">删除后可用工具栏「撤销」恢复。</span>
      </div>
    </aside>
  )
}
