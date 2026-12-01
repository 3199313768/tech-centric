import { describe, expect, it } from 'vitest'
import { clampNumber, findUnknownTokens, collectVariableHints, nextInputId, SAFE_VARIABLE_NAME, upstreamNodeIds } from './inspector'
import { addNode, addEdge, updateNode } from './graph'
import { createEmptyWorkflow } from './normalize'

const base = createEmptyWorkflow('变量提示')
const start = addNode(base, { kind: 'control', subtype: 'start', title: '开始', position: { x: 0, y: 0 } })
const ai = addNode(start, { kind: 'ai', subtype: 'analysis', title: 'AI 分析', position: { x: 0, y: 200 } })
const human = addNode(ai, { kind: 'human', subtype: 'input', title: '人工输入', position: { x: 0, y: 400 } })
const configuredAi = updateNode(human, human.nodes[1].id, {
  config: {
    ai: {
      provider: 'deepseek',
      systemPrompt: '',
      promptTemplate: '{{inputs.topic}}',
      temperature: 0.2,
      responseFormat: 'text',
      outputVariable: 'analysis',
      maxRetries: 0,
      timeoutMs: 30_000,
    },
  },
})

describe('workflow inspector helpers', () => {
  it('walks upstream nodes and stops at the current node', () => {
    const workflow = addEdge(addEdge(configuredAi, { nodeId: start.nodes[0].id, portId: 'out' }, { nodeId: ai.nodes[1].id, portId: 'in' }), { nodeId: ai.nodes[1].id, portId: 'out' }, { nodeId: human.nodes[2].id, portId: 'in' })
    expect([...upstreamNodeIds(workflow, human.nodes[2].id)]).toEqual([human.nodes[2].id, ai.nodes[1].id, start.nodes[0].id])
    expect([...upstreamNodeIds(workflow, start.nodes[0].id)]).toEqual([start.nodes[0].id])
  })

  it('collects upstream AI/human outputs plus workflow inputs, de-duplicated', () => {
    const workflow = addEdge(addEdge(configuredAi, { nodeId: start.nodes[0].id, portId: 'out' }, { nodeId: ai.nodes[1].id, portId: 'in' }), { nodeId: ai.nodes[1].id, portId: 'out' }, { nodeId: human.nodes[2].id, portId: 'in' })
    const workflowWithInput = { ...workflow, inputs: [{ id: 'topic', name: '主题', dataType: 'text' as const }] }
    const hints = collectVariableHints(workflowWithInput, human.nodes[2])
    expect(hints.map((hint) => hint.token)).toEqual([
      '{{inputs.topic}}',
      '{{variables.analysis}}',
    ])
  })

  it('validates variable names and finds unknown tokens', () => {
    expect(SAFE_VARIABLE_NAME.test('result_1')).toBe(true)
    expect(SAFE_VARIABLE_NAME.test('1result')).toBe(false)
    expect(findUnknownTokens('{{inputs.a}} {{ variables.b }} {{bad}}', new Set(['inputs.a']))).toEqual(['variables.b', 'bad'])
  })

  it('clamps numeric input and allocates non-conflicting input ids', () => {
    expect(clampNumber('9', 0, 2, 1)).toBe(2)
    expect(clampNumber('-1', 0, 2, 1)).toBe(0)
    expect(clampNumber('oops', 0, 2, 1)).toBe(1)
    expect(nextInputId([{ id: 'input_1', name: '一', dataType: 'text' }])).toBe('input_2')
    expect(nextInputId([{ id: 'input_1', name: '一', dataType: 'text' }, { id: 'input_2', name: '二', dataType: 'text' }])).toBe('input_3')
  })
})
