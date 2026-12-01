'use client'

import type { ReactNode } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { isWorkflowPortDataType } from '@/features/studio/workflows/guards'
import { nextInputId } from '@/features/studio/workflows/inspector'
import { WORKFLOW_PORT_DATA_TYPES } from '@/features/studio/workflows/labels'
import type { WorkflowDocument, WorkflowPort } from '@/features/studio/workflows/types'

export type WorkflowMetaPatch = Partial<Pick<WorkflowDocument, 'name' | 'description' | 'inputs' | 'variables' | 'settings'>>

interface WorkflowSettingsInspectorProps {
  workflow: WorkflowDocument
  readOnly: boolean
  health: ReactNode
  onUpdateWorkflow: (patch: WorkflowMetaPatch) => void
}

/** 未选中节点时的流程级设置：名称、说明、入口和运行输入。 */
export function WorkflowSettingsInspector({ workflow, readOnly, health, onUpdateWorkflow }: WorkflowSettingsInspectorProps) {
  const updateInput = (portId: string, patch: Partial<WorkflowPort>) => onUpdateWorkflow({ inputs: workflow.inputs.map((port) => port.id === portId ? { ...port, ...patch } : port) })
  const removeInput = (portId: string) => onUpdateWorkflow({ inputs: workflow.inputs.filter((port) => port.id !== portId) })
  const addInput = () => onUpdateWorkflow({ inputs: [...workflow.inputs, { id: nextInputId(workflow.inputs), name: `输入 ${workflow.inputs.length + 1}`, dataType: 'text' }] })

  return (
    <aside className="sg-workflow-inspector" aria-label="流程属性">
      {health}
      <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">流程设置</span><h2>{workflow.name}</h2></div><span className="sg-workflow-kind">{workflow.nodes.length} 节点</span></div>
      <label className="sg-workflow-field"><span>流程名称</span><input className="sg-form-input" value={workflow.name} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ name: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>流程说明</span><textarea className="sg-form-textarea" rows={3} value={workflow.description} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ description: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>入口节点</span><select className="sg-form-input" value={workflow.settings.entryNodeId ?? ''} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ settings: { ...workflow.settings, entryNodeId: event.target.value || null } })}><option value="">未设置</option>{workflow.nodes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>

      <div className="sg-workflow-inspector__section-title">运行输入</div>
      <p className="sg-workflow-inspector__hint">运行时会按这些字段收集输入；Prompt 中用 <code>{'{{inputs.字段ID}}'}</code> 引用。</p>
      <div className="sg-workflow-settings__list">
        {workflow.inputs.length === 0 ? <p className="sg-workflow-inspector__hint">还没有输入字段。</p> : workflow.inputs.map((port) => (
          <div className="sg-workflow-settings__row" key={port.id}>
            <input className="sg-form-input" aria-label={`输入名称：${port.id}`} value={port.name} disabled={readOnly} onChange={(event) => updateInput(port.id, { name: event.target.value })} />
            <div className="sg-workflow-settings__row-controls">
              <select
                className="sg-form-input"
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
              <label className="sg-workflow-settings__check"><input type="checkbox" checked={Boolean(port.required)} disabled={readOnly} onChange={(event) => updateInput(port.id, { required: event.target.checked })} />必填</label>
              <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label={`删除输入：${port.name}`} title="删除输入" disabled={readOnly} onClick={() => removeInput(port.id)}><Trash2 aria-hidden size={13} /></button>
            </div>
            <small className="sg-workflow-settings__id">{`{{inputs.${port.id}}}`}</small>
          </div>
        ))}
      </div>
      <button type="button" className="sg-btn sg-btn--ghost" onClick={addInput} disabled={readOnly}><Plus aria-hidden size={14} />新增输入</button>

      <div className="sg-workflow-inspector__section-title">流程概览</div>
      <p className="sg-workflow-inspector__hint">{workflow.nodes.length} 个节点 · {workflow.edges.length} 条连线 · 入口 {workflow.settings.entryNodeId ? '已设置' : '未设置'}</p>
      <p className="sg-workflow-inspector__hint">选中节点后可编辑属性；删除节点会同时移除相连的连线。</p>
    </aside>
  )
}
