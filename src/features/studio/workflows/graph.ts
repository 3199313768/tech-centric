import { createEmptyWorkflow } from './normalize'
import { getWorkflowErrors } from './validation'
import type {
  WorkflowDocument,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeKind,
  WorkflowPort,
  WorkflowPortRef,
} from './types'

export interface AddNodeInput {
  kind: WorkflowNodeKind
  subtype: string
  title?: string
  position: { x: number; y: number }
}

export type WorkflowNodePatch = Partial<Pick<WorkflowNode, 'title' | 'description' | 'color' | 'config' | 'execution'>>

function createId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  return uuid ? `${prefix}-${uuid}` : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createPorts(kind: WorkflowNodeKind, subtype: string): { inputs: WorkflowPort[]; outputs: WorkflowPort[] } {
  const inputs = kind === 'control' && subtype === 'start' ? [] : [{ id: 'in', name: '输入', dataType: 'json' as const }]
  if (kind === 'control' && subtype === 'end') {
    // 结束节点没有输出端口，运行时到达这里即视为流程完成。
    return { inputs, outputs: [] }
  }
  if (kind === 'control' && subtype === 'decision') {
    return {
      inputs,
      outputs: [
        { id: 'yes', name: '是', dataType: 'boolean' },
        { id: 'no', name: '否', dataType: 'boolean' },
      ],
    }
  }
  if (kind === 'ai') return { inputs, outputs: [{ id: 'out', name: '成功', dataType: 'json' }, { id: 'error', name: '错误', dataType: 'json' }] }
  return { inputs, outputs: [{ id: 'out', name: '下一步', dataType: 'json' }] }
}

export function createWorkflow(name = '未命名流程'): WorkflowDocument {
  return createEmptyWorkflow(name)
}

/**
 * 新建空白流程时先放入一个「开始」节点。
 *
 * 用户点「新建空白流程」的心理预期是“马上能画第一步”，而不是面对一张
 * 什么都没有、且检查面板报错的画布。开始节点同时成为入口，后续添加的
 * 第一个节点会由 Workbench 自动连到它后面（见 handleAddNode）。
 */
export function createBlankWorkflow(name = '未命名流程'): WorkflowDocument {
  return addNode(createEmptyWorkflow(name), {
    kind: 'control',
    subtype: 'start',
    title: '开始',
    position: { x: 240, y: 60 },
  })
}

export function addNode(workflow: WorkflowDocument, input: AddNodeInput): WorkflowDocument {
  const ports = createPorts(input.kind, input.subtype)
  const node: WorkflowNode = {
    id: createId('node'),
    kind: input.kind,
    subtype: input.subtype,
    position: { ...input.position },
    title: input.title?.trim() || '新节点',
    description: '',
    color: 'green',
    config: {},
    inputs: ports.inputs,
    outputs: ports.outputs,
    execution: { mode: 'manual' },
  }
  return {
    ...workflow,
    nodes: [...workflow.nodes, node],
    settings: { ...workflow.settings, entryNodeId: workflow.settings.entryNodeId ?? node.id },
    updatedAt: new Date().toISOString(),
  }
}

export function moveNodes(workflow: WorkflowDocument, nodeIds: string[], delta: { x: number; y: number }): WorkflowDocument {
  const selected = new Set(nodeIds)
  return {
    ...workflow,
    nodes: workflow.nodes.map((node) => selected.has(node.id)
      ? { ...node, position: { x: node.position.x + delta.x, y: node.position.y + delta.y } }
      : node),
    updatedAt: new Date().toISOString(),
  }
}

export function updateNode(workflow: WorkflowDocument, nodeId: string, patch: WorkflowNodePatch): WorkflowDocument {
  return {
    ...workflow,
    nodes: workflow.nodes.map((node) => node.id === nodeId
      ? {
          ...node,
          ...patch,
          ...(patch.config ? { config: { ...node.config, ...patch.config } } : {}),
          ...(patch.execution ? { execution: { ...node.execution, ...patch.execution } } : {}),
        }
      : node),
    updatedAt: new Date().toISOString(),
  }
}

export function removeNodes(workflow: WorkflowDocument, nodeIds: string[]): WorkflowDocument {
  const removed = new Set(nodeIds)
  const nodes = workflow.nodes.filter((node) => !removed.has(node.id))
  const entryStillExists = Boolean(workflow.settings.entryNodeId && nodes.some((node) => node.id === workflow.settings.entryNodeId))
  // 入口节点被删除时自动改选：优先保留一个「开始」节点，否则退到第一个节点。
  const fallbackEntry = nodes.find((node) => node.kind === 'control' && node.subtype === 'start') ?? nodes[0]
  return {
    ...workflow,
    nodes,
    edges: workflow.edges.filter((edge) => !removed.has(edge.source.nodeId) && !removed.has(edge.target.nodeId)),
    settings: {
      ...workflow.settings,
      entryNodeId: entryStillExists ? workflow.settings.entryNodeId : fallbackEntry?.id ?? null,
    },
    updatedAt: new Date().toISOString(),
  }
}

function hasPort(workflow: WorkflowDocument, reference: WorkflowPortRef): boolean {
  const node = workflow.nodes.find((item) => item.id === reference.nodeId)
  return Boolean(node && [...node.inputs, ...node.outputs].some((port) => port.id === reference.portId))
}

export function addEdge(workflow: WorkflowDocument, source: WorkflowPortRef, target: WorkflowPortRef, condition?: WorkflowEdge['condition']): WorkflowDocument {
  if (source.nodeId === target.nodeId || !hasPort(workflow, source) || !hasPort(workflow, target)) return workflow
  if (workflow.edges.some((edge) => edge.source.nodeId === source.nodeId && edge.source.portId === source.portId && edge.target.nodeId === target.nodeId && edge.target.portId === target.portId)) return workflow
  const edge: WorkflowEdge = { id: createId('edge'), source: { ...source }, target: { ...target }, ...(condition ? { condition: { ...condition } } : {}) }
  return { ...workflow, edges: [...workflow.edges, edge], updatedAt: new Date().toISOString() }
}

export function removeEdge(workflow: WorkflowDocument, edgeId: string): WorkflowDocument {
  return { ...workflow, edges: workflow.edges.filter((edge) => edge.id !== edgeId), updatedAt: new Date().toISOString() }
}

export function updateEdgeLabel(workflow: WorkflowDocument, edgeId: string, label: string): WorkflowDocument {
  const trimmed = label.trim()
  return {
    ...workflow,
    edges: workflow.edges.map((edge) => edge.id === edgeId
      ? { ...edge, condition: trimmed ? { ...edge.condition, label: trimmed } : undefined }
      : edge),
    updatedAt: new Date().toISOString(),
  }
}

export function duplicateWorkflow(workflow: WorkflowDocument): WorkflowDocument {
  const nodeIdMap = new Map(workflow.nodes.map((node) => [node.id, createId('node')]))
  const edgeIdMap = new Map(workflow.edges.map((edge) => [edge.id, createId('edge')]))
  return {
    ...workflow,
    id: createId('flow'),
    name: `${workflow.name} 副本`,
    nodes: workflow.nodes.map((node) => ({ ...node, id: nodeIdMap.get(node.id) ?? createId('node'), position: { ...node.position }, inputs: node.inputs.map((port) => ({ ...port })), outputs: node.outputs.map((port) => ({ ...port })) })),
    edges: workflow.edges.map((edge) => ({
      ...edge,
      id: edgeIdMap.get(edge.id) ?? createId('edge'),
      source: { ...edge.source, nodeId: nodeIdMap.get(edge.source.nodeId) ?? edge.source.nodeId },
      target: { ...edge.target, nodeId: nodeIdMap.get(edge.target.nodeId) ?? edge.target.nodeId },
      ...(edge.condition ? { condition: { ...edge.condition } } : {}),
    })),
    settings: { ...workflow.settings, entryNodeId: workflow.settings.entryNodeId ? nodeIdMap.get(workflow.settings.entryNodeId) ?? null : null },
    viewport: { ...workflow.viewport },
    updatedAt: new Date().toISOString(),
  }
}

export function getRunBlockReason(workflow: WorkflowDocument): string | null {
  return getWorkflowErrors(workflow)[0]?.message ?? null
}
