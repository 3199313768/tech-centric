import { describe, expect, it } from 'vitest'
import { normalizeWorkflowAiConfig, normalizeWorkflowCanvas } from './normalize'
import { advanceWorkflowAsync, resolveWaiting, startWorkflow } from './runtime'
import { createStarterWorkflow } from './starter'
import { renderWorkflowTemplate } from './templates'
import type { WorkflowDocument, WorkflowNode } from './types'

function outgoing(workflow: WorkflowDocument, node: WorkflowNode) {
  return workflow.edges.filter((edge) => edge.source.nodeId === node.id)
}

describe('starter workflow', () => {
  const starter = createStarterWorkflow()

  it('describes a complete start-to-end flow', () => {
    const start = starter.nodes.find((node) => node.subtype === 'start')
    const end = starter.nodes.find((node) => node.subtype === 'end')
    expect(start).toBeDefined()
    expect(end).toBeDefined()
    expect(end?.outputs).toEqual([])
    expect(starter.settings.entryNodeId).toBe(start?.id)
    expect(starter.inputs.map((port) => port.id)).toEqual(['topic', 'tone'])

    // 除结束节点外，每个节点都必须有下游，否则流程会断在半路。
    for (const node of starter.nodes.filter((item) => item.subtype !== 'end')) {
      expect(outgoing(starter, node).length, `节点「${node.title}」缺少下游连线`).toBeGreaterThan(0)
    }
  })

  it('keeps every edge and port reference valid', () => {
    const ports = new Map(starter.nodes.map((node) => [node.id, new Set([...node.inputs, ...node.outputs].map((port) => port.id))]))
    for (const edge of starter.edges) {
      expect(ports.get(edge.source.nodeId)?.has(edge.source.portId), `连线 ${edge.id} 的源端口不存在`).toBe(true)
      expect(ports.get(edge.target.nodeId)?.has(edge.target.portId), `连线 ${edge.id} 的目标端口不存在`).toBe(true)
    }
    const decision = starter.nodes.find((node) => node.subtype === 'decision')
    expect(decision?.outputs.map((port) => port.id)).toEqual(['yes', 'no'])
    for (const portId of ['yes', 'no']) {
      expect(starter.edges.some((edge) => edge.source.nodeId === decision?.id && edge.source.portId === portId)).toBe(true)
    }
  })

  it('ships configured AI nodes whose prompts only use available variables', () => {
    const aiNodes = starter.nodes.filter((node) => node.kind === 'ai')
    expect(aiNodes.length).toBeGreaterThan(0)
    const context = { inputs: { topic: '测试主题', tone: '' }, variables: { analysis: '已有分析' }, nodes: {} }
    for (const node of aiNodes) {
      expect(node.execution).toEqual({ mode: 'configured', provider: 'ai' })
      const config = normalizeWorkflowAiConfig(node.config.ai)
      expect(config).not.toBeNull()
      expect(config?.promptTemplate).toContain('{{inputs.topic}}')
      expect(renderWorkflowTemplate(config?.promptTemplate ?? '', context).ok).toBe(true)
      expect(renderWorkflowTemplate(config?.systemPrompt ?? '', context).ok).toBe(true)
    }
  })

  it('survives normalization and keeps the complete graph', () => {
    const normalized = normalizeWorkflowCanvas({ version: 1, activeWorkflowId: starter.id, workflows: [starter] })
    expect(normalized.activeWorkflowId).toBe(starter.id)
    expect(normalized.workflows[0].nodes).toHaveLength(starter.nodes.length)
    expect(normalized.workflows[0].edges).toHaveLength(starter.edges.length)
  })

  it('runs from start through the human decision to completion', async () => {
    let run = startWorkflow(starter, { topic: '给团队建立代码评审习惯', tone: '克制' })
    const executor = async () => ({ ok: true as const, output: '分析结果', variables: { analysis: '分析结果' } })

    run = await advanceWorkflowAsync(run, starter, executor)
    expect(run.status).toBe('waiting')
    expect(run.waiting?.nodeId).toBe('starter-decision')
    expect(run.waiting?.options?.map((option) => option.label)).toEqual(['满意', '需改写'])

    run = resolveWaiting(run, 'yes')
    run = await advanceWorkflowAsync(run, starter, executor)
    expect(run.status).toBe('waiting')
    expect(run.waiting?.nodeId).toBe('starter-approval')

    run = resolveWaiting(run, true)
    run = await advanceWorkflowAsync(run, starter, executor)
    expect(run.status).toBe('completed')
    expect(run.history.at(-1)?.nodeId).toBe('starter-end')
  })

  it('completes the rewrite branch', async () => {
    const executor = async () => ({ ok: true as const, output: '成稿', variables: { analysis: '分析结果', draft: '成稿' } })

    let run = startWorkflow(starter, { topic: '给团队建立代码评审习惯', tone: '' })
    run = await advanceWorkflowAsync(run, starter, executor)
    run = resolveWaiting(run, 'no')
    run = await advanceWorkflowAsync(run, starter, executor)
    expect(run.status).toBe('completed')
    expect(run.history.map((item) => item.nodeId)).toContain('starter-rewrite')
  })
})
