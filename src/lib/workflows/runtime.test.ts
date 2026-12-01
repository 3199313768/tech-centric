import { describe, expect, it } from 'vitest'
import type { WorkflowDocument, WorkflowNode } from './types'
import { advanceWorkflow, cancelWorkflow, failWorkflowRun, getRunProgress, resolveWaiting, startWorkflow } from './runtime'

function makeNode(id: string, kind: WorkflowNode['kind'], subtype: string, outputs: WorkflowNode['outputs'] = [{ id: 'out', name: '下一步', dataType: 'json' }]): WorkflowNode {
  return {
    id,
    kind,
    subtype,
    position: { x: 0, y: 0 },
    title: id,
    description: '',
    color: 'green',
    config: {},
    inputs: kind === 'control' && subtype === 'start' ? [] : [{ id: 'in', name: '输入', dataType: 'json' }],
    outputs,
    execution: { mode: 'manual' },
  }
}

function makeWorkflow(nodes: WorkflowNode[], edges: WorkflowDocument['edges']): WorkflowDocument {
  return {
    version: 1,
    id: 'flow-runtime',
    name: '运行测试',
    description: '',
    inputs: [],
    variables: [],
    nodes,
    edges,
    settings: { entryNodeId: nodes[0]?.id ?? null, errorPolicy: 'stop' },
    viewport: { x: 0, y: 0, zoom: 1 },
    updatedAt: '2026-09-24T00:00:00.000Z',
  }
}

const linearWorkflow = makeWorkflow([
  makeNode('start', 'control', 'start'),
  makeNode('input', 'human', 'input'),
  makeNode('approval', 'human', 'approval'),
  makeNode('select', 'human', 'select'),
], [
  { id: 'e1', source: { nodeId: 'start', portId: 'out' }, target: { nodeId: 'input', portId: 'in' } },
  { id: 'e2', source: { nodeId: 'input', portId: 'out' }, target: { nodeId: 'approval', portId: 'in' } },
  { id: 'e3', source: { nodeId: 'approval', portId: 'out' }, target: { nodeId: 'select', portId: 'in' } },
])

const decisionWorkflow = makeWorkflow([
  makeNode('decision', 'control', 'decision', [
    { id: 'yes', name: '是', dataType: 'boolean' },
    { id: 'no', name: '否', dataType: 'boolean' },
  ]),
  makeNode('yes-target', 'thinking', 'conclusion'),
  makeNode('no-target', 'thinking', 'conclusion'),
], [
  { id: 'yes-edge', source: { nodeId: 'decision', portId: 'yes' }, target: { nodeId: 'yes-target', portId: 'in' } },
  { id: 'no-edge', source: { nodeId: 'decision', portId: 'no' }, target: { nodeId: 'no-target', portId: 'in' } },
])

describe('workflow runtime', () => {
  it('pauses at an input node and resumes with a typed value', () => {
    const started = startWorkflow(linearWorkflow, { topic: 'release' })
    const waiting = advanceWorkflow(started, linearWorkflow)
    expect(waiting.status).toBe('waiting')
    expect(waiting.waiting?.kind).toBe('input')

    const resumed = advanceWorkflow(resolveWaiting(waiting, 'approved'), linearWorkflow)
    expect(resumed.status).toBe('waiting')
    expect(resumed.waiting?.kind).toBe('confirm')
    expect(resumed.variables).toMatchObject({ input: 'approved' })
  })

  it('stores human responses under a configured variable name', () => {
    const namedWorkflow: WorkflowDocument = { ...linearWorkflow, nodes: linearWorkflow.nodes.map((node) => node.id === 'input' ? { ...node, config: { outputVariable: 'user_input' } } : node) }
    const waiting = advanceWorkflow(startWorkflow(namedWorkflow, {}), namedWorkflow)
    expect(waiting.status).toBe('waiting')
    const next = resolveWaiting(waiting, 'hello', namedWorkflow)
    expect(next.variables.user_input).toBe('hello')
    expect(next.history.at(-1)?.output).toEqual({ user_input: 'hello' })
  })

  it('uses the selected yes/no output for a decision node', () => {
    const waiting = advanceWorkflow(startWorkflow(decisionWorkflow, {}), decisionWorkflow)
    expect(waiting.waiting?.options).toEqual([{ value: 'yes', label: '是' }, { value: 'no', label: '否' }])
    const next = advanceWorkflow(resolveWaiting(waiting, 'yes'), decisionWorkflow)
    expect(next.currentNodeId).toBe('yes-target')
    expect(next.status).toBe('completed')
  })

  it('routes an auto decision by evaluating its condition expression', () => {
    const start = makeNode('start', 'control', 'start')
    const decision = { ...makeNode('decision', 'control', 'decision', [{ id: 'yes', name: '是', dataType: 'boolean' }, { id: 'no', name: '否', dataType: 'boolean' }]), config: { decisionMode: 'auto', condition: 'inputs.score >= 3' } }
    const yesTarget = makeNode('yes-target', 'control', 'end', [])
    const noTarget = makeNode('no-target', 'control', 'end', [])
    const workflow = makeWorkflow([start, decision, yesTarget, noTarget], [
      { id: 'e1', source: { nodeId: 'start', portId: 'out' }, target: { nodeId: 'decision', portId: 'in' } },
      { id: 'e2', source: { nodeId: 'decision', portId: 'yes' }, target: { nodeId: 'yes-target', portId: 'in' } },
      { id: 'e3', source: { nodeId: 'decision', portId: 'no' }, target: { nodeId: 'no-target', portId: 'in' } },
    ])

    const yesRun = advanceWorkflow(startWorkflow(workflow, { score: 5 }), workflow)
    expect(yesRun.status).toBe('completed')
    expect(yesRun.history.map((item) => item.nodeId)).toContain('yes-target')
    expect(yesRun.history.map((item) => item.nodeId)).not.toContain('no-target')

    const noRun = advanceWorkflow(startWorkflow(workflow, { score: 1 }), workflow)
    expect(noRun.status).toBe('completed')
    expect(noRun.history.map((item) => item.nodeId)).toContain('no-target')

    const brokenNode = { ...decision, config: { decisionMode: 'auto', condition: 'variables.missing == 1' } }
    const broken = makeWorkflow([start, brokenNode, yesTarget, noTarget], [
      { id: 'e1', source: { nodeId: 'start', portId: 'out' }, target: { nodeId: 'decision', portId: 'in' } },
      { id: 'e2', source: { nodeId: 'decision', portId: 'yes' }, target: { nodeId: 'yes-target', portId: 'in' } },
      { id: 'e3', source: { nodeId: 'decision', portId: 'no' }, target: { nodeId: 'no-target', portId: 'in' } },
    ])
    const failed = advanceWorkflow(startWorkflow(broken, { score: 1 }), broken)
    expect(failed.status).toBe('failed')
    expect(failed.error).toContain('变量路径不存在')
    expect(failed.history.at(-1)).toMatchObject({ nodeId: 'decision', status: 'failed' })
  })

  it('blocks external providers without making a network call', () => {
    const external = makeWorkflow([makeNode('ai', 'ai', 'analysis')], [])
    const result = advanceWorkflow(startWorkflow(external, {}), external)
    expect(result.status).toBe('failed')
    expect(result.error).toContain('第三阶段')
  })

  it('fails a cycle after the step limit', () => {
    const cyclic = makeWorkflow([makeNode('one', 'thinking', 'analysis'), makeNode('two', 'thinking', 'analysis')], [
      { id: 'forward', source: { nodeId: 'one', portId: 'out' }, target: { nodeId: 'two', portId: 'in' } },
      { id: 'back', source: { nodeId: 'two', portId: 'out' }, target: { nodeId: 'one', portId: 'in' } },
    ])
    const result = advanceWorkflow(startWorkflow(cyclic, {}), cyclic, 3)
    expect(result.status).toBe('failed')
    expect(result.error).toContain('步数')
  })

  it('marks an unexpected execution failure as failed without overwriting cancelled runs', () => {
    const running = startWorkflow(linearWorkflow, {})
    const failed = failWorkflowRun(running, 'AI 执行失败')
    expect(failed.status).toBe('failed')
    expect(failed.error).toBe('AI 执行失败')
    const cancelled = cancelWorkflow(running)
    expect(failWorkflowRun(cancelled, 'AI 执行失败')).toBe(cancelled)
  })

  it('cancels a waiting run and reports progress without division by zero', () => {
    const waiting = advanceWorkflow(startWorkflow(linearWorkflow, {}), linearWorkflow)
    const cancelled = cancelWorkflow(waiting)
    expect(cancelled.status).toBe('cancelled')
    expect(getRunProgress(cancelled, linearWorkflow)).toEqual({ completed: 1, total: 4, currentTitle: 'input' })
  })
})
