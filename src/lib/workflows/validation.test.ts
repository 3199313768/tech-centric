import { describe, expect, it } from 'vitest'
import { addEdge, addNode, createWorkflow, updateNode } from './graph'
import { createEmptyWorkflow } from './normalize'
import { createStarterWorkflow } from './starter'
import { validateWorkflow } from './validation'

const aiConfig = {
  provider: 'deepseek',
  systemPrompt: '你是助手',
  promptTemplate: '主题：{{inputs.topic}}',
  temperature: 0.2,
  responseFormat: 'text',
  outputVariable: 'analysis',
  maxRetries: 2,
  timeoutMs: 30_000,
}

describe('workflow validation', () => {
  it('passes the shipped starter workflow', () => {
    expect(validateWorkflow(createStarterWorkflow())).toEqual([])
  })

  it('blocks empty flows and missing entries', () => {
    expect(validateWorkflow(createEmptyWorkflow()).map((issue) => issue.code)).toContain('empty-flow')

    const withStart = addNode(createWorkflow('无入口'), { kind: 'control', subtype: 'start', position: { x: 0, y: 0 } })
    const noEntry = { ...withStart, settings: { ...withStart.settings, entryNodeId: null } }
    expect(validateWorkflow(noEntry).some((issue) => issue.code === 'missing-entry' && issue.severity === 'error')).toBe(true)
  })

  it('warns about unreachable nodes and missing decision branches', () => {
    const start = addNode(createWorkflow('分支'), { kind: 'control', subtype: 'start', position: { x: 0, y: 0 } })
    const decision = addNode(start, { kind: 'control', subtype: 'decision', position: { x: 200, y: 0 } })
    const end = addNode(decision, { kind: 'control', subtype: 'end', position: { x: 400, y: 0 } })
    const startId = start.nodes[0].id
    const decisionId = decision.nodes[1].id
    const endId = end.nodes[2].id
    const linked = addEdge(addEdge(end, { nodeId: startId, portId: 'out' }, { nodeId: decisionId, portId: 'in' }), { nodeId: decisionId, portId: 'yes' }, { nodeId: endId, portId: 'in' })
    const stray = addNode(linked, { kind: 'thinking', subtype: 'analysis', position: { x: 0, y: 200 } })
    const codes = validateWorkflow(stray).map((issue) => issue.code)
    expect(codes).toContain('missing-branch')
    expect(codes).toContain('unreachable')
  })

  it('flags AI nodes that cannot execute and unsupported system nodes', () => {
    const start = addNode(createWorkflow('AI'), { kind: 'control', subtype: 'start', position: { x: 0, y: 0 } })
    const ai = addNode(start, { kind: 'ai', subtype: 'analysis', position: { x: 200, y: 0 } })
    const system = addNode(ai, { kind: 'system', subtype: 'http', position: { x: 400, y: 0 } })
    const linked = addEdge(addEdge(system, { nodeId: start.nodes[0].id, portId: 'out' }, { nodeId: ai.nodes[1].id, portId: 'in' }), { nodeId: ai.nodes[1].id, portId: 'out' }, { nodeId: system.nodes[2].id, portId: 'in' })
    const codes = validateWorkflow(linked).map((issue) => issue.code)
    expect(codes).toContain('ai-not-configured')
    expect(codes).toContain('unsupported-external')
  })

  it('does not let an unreachable broken node block the run', () => {
    const start = addNode(createWorkflow('孤立节点'), { kind: 'control', subtype: 'start', position: { x: 0, y: 0 } })
    const stray = addNode(start, { kind: 'system', subtype: 'http', position: { x: 200, y: 0 } })
    const codes = validateWorkflow(stray).map((issue) => issue.code)
    expect(codes).toContain('unreachable')
    expect(codes).not.toContain('unsupported-external')
    expect(validateWorkflow(stray).every((issue) => issue.severity === 'warning')).toBe(true)
  })

  it('validates automatic decision expressions', () => {
    const start = addNode(createWorkflow('自动判断'), { kind: 'control', subtype: 'start', position: { x: 0, y: 0 } })
    const decision = addNode(start, { kind: 'control', subtype: 'decision', position: { x: 200, y: 0 } })
    const yesEnd = addNode(decision, { kind: 'control', subtype: 'end', position: { x: 0, y: 200 } })
    const noEnd = addNode(yesEnd, { kind: 'control', subtype: 'end', position: { x: 400, y: 200 } })
    const startId = start.nodes[0].id
    const decisionId = decision.nodes[1].id
    const yesId = yesEnd.nodes[2].id
    const noId = noEnd.nodes[3].id
    const linked = addEdge(addEdge(addEdge(noEnd, { nodeId: startId, portId: 'out' }, { nodeId: decisionId, portId: 'in' }), { nodeId: decisionId, portId: 'yes' }, { nodeId: yesId, portId: 'in' }), { nodeId: decisionId, portId: 'no' }, { nodeId: noId, portId: 'in' })

    const missing = updateNode(linked, decisionId, { config: { decisionMode: 'auto' } })
    expect(validateWorkflow(missing).some((issue) => issue.code === 'auto-condition-missing')).toBe(true)

    const invalid = updateNode(linked, decisionId, { config: { decisionMode: 'auto', condition: 'variables.missing == 1' } })
    expect(validateWorkflow(invalid).some((issue) => issue.code === 'auto-condition-invalid')).toBe(true)

    const valid = updateNode(linked, decisionId, { config: { decisionMode: 'auto', condition: 'true' } })
    expect(validateWorkflow(valid).some((issue) => issue.code.startsWith('auto-condition'))).toBe(false)
  })

  it('warns when two AI nodes write the same output variable', () => {
    const withStart = addNode(createWorkflow('重复输出'), { kind: 'control', subtype: 'start', position: { x: 0, y: 0 } })
    const first = addNode(withStart, { kind: 'ai', subtype: 'analysis', position: { x: 200, y: 0 } })
    const second = addNode(first, { kind: 'ai', subtype: 'generate', position: { x: 400, y: 0 } })
    const firstId = first.nodes[1].id
    const secondId = second.nodes[2].id
    const configured = updateNode(updateNode(second, firstId, { execution: { mode: 'configured', provider: 'ai' }, config: { ai: aiConfig } }), secondId, { execution: { mode: 'configured', provider: 'ai' }, config: { ai: aiConfig } })
    const linked = addEdge(addEdge(configured, { nodeId: configured.nodes[0].id, portId: 'out' }, { nodeId: firstId, portId: 'in' }), { nodeId: firstId, portId: 'out' }, { nodeId: secondId, portId: 'in' })
    const issues = validateWorkflow(linked)
    expect(issues.some((issue) => issue.code === 'duplicate-output' && issue.severity === 'warning')).toBe(true)
  })
})
