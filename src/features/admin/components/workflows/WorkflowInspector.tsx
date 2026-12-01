'use client'

import type { ReactNode } from 'react'
import type { WorkflowDocument, WorkflowEdge, WorkflowNode } from '@/features/studio/workflows/types'
import type { WorkflowIssue } from '@/features/studio/workflows/validation'
import { WorkflowEdgeInspector } from './WorkflowEdgeInspector'
import { WorkflowHealth } from './WorkflowHealth'
import { WorkflowNodeInspector } from './WorkflowNodeInspector'
import { WorkflowSettingsInspector, type WorkflowMetaPatch, type WorkflowSettingsFocusRequest } from './WorkflowSettingsInspector'

export type { WorkflowMetaPatch }

interface WorkflowInspectorProps {
  node: WorkflowNode | null
  edge: WorkflowEdge | null
  workflow: WorkflowDocument | null
  readOnly: boolean
  focusRequest: WorkflowSettingsFocusRequest | null
  onUpdateNode: (nodeId: string, patch: Partial<Pick<WorkflowNode, 'title' | 'description' | 'color' | 'execution' | 'config'>>) => void
  onUpdateWorkflow: (patch: WorkflowMetaPatch) => void
  onUpdateEdge: (edgeId: string, label: string) => void
  onDeleteNode: (nodeId: string) => void
  onDeleteEdge: (edgeId: string) => void
  issues: WorkflowIssue[]
  onSelectIssue: (issue: WorkflowIssue) => void
  onAddStartNode: () => void
  onLoadExample: () => void
  onOpenGenerate: () => void
}

/**
 * 右侧属性面板的调度层：根据选中对象切换连线/流程/节点三个子面板。
 * 具体字段和布局在各自组件内，避免单文件继续膨胀。
 */
export function WorkflowInspector({
  node,
  edge,
  workflow,
  readOnly,
  focusRequest,
  onUpdateNode,
  onUpdateWorkflow,
  onUpdateEdge,
  onDeleteNode,
  onDeleteEdge,
  issues,
  onSelectIssue,
  onAddStartNode,
  onLoadExample,
  onOpenGenerate,
}: WorkflowInspectorProps) {
  const health: ReactNode = (
    <WorkflowHealth
      workflow={workflow}
      issues={issues}
      readOnly={readOnly}
      onSelectIssue={onSelectIssue}
      onAddStartNode={onAddStartNode}
      onLoadExample={onLoadExample}
      onOpenGenerate={onOpenGenerate}
    />
  )

  if (edge && workflow) {
    return <WorkflowEdgeInspector edge={edge} workflow={workflow} readOnly={readOnly} health={health} onUpdateEdge={onUpdateEdge} onDeleteEdge={onDeleteEdge} />
  }

  if (!node) {
    if (!workflow) {
      return <aside className="sg-workflow-inspector" aria-label="流程属性"><div className="sg-workflow-inspector__empty">选择一个节点查看属性</div></aside>
    }
    return <WorkflowSettingsInspector workflow={workflow} readOnly={readOnly} health={health} focusRequest={focusRequest} onUpdateWorkflow={onUpdateWorkflow} />
  }

  return <WorkflowNodeInspector node={node} workflow={workflow} readOnly={readOnly} health={health} onUpdateNode={onUpdateNode} onDeleteNode={onDeleteNode} />
}
