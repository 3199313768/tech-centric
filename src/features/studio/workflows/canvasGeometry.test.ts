import { describe, expect, it } from 'vitest'
import { edgeGeometry, portPoint } from './canvasGeometry'
import { WORKFLOW_NODE_HEIGHT, WORKFLOW_NODE_WIDTH } from './geometry'
import type { WorkflowNode } from './types'

function node(id: string, x: number, y: number, outputs = ['out', 'error']): WorkflowNode {
  return {
    id,
    kind: 'ai',
    subtype: 'analysis',
    position: { x, y },
    title: id,
    description: '',
    color: 'green',
    config: {},
    inputs: [{ id: 'in', name: '输入', dataType: 'json' }],
    outputs: outputs.map((portId) => ({ id: portId, name: portId, dataType: 'json' as const })),
    execution: { mode: 'manual' },
  }
}

describe('workflow canvas geometry', () => {
  it('anchors the first output at the node bottom center', () => {
    const source = node('a', 100, 50, ['out'])
    expect(portPoint(source, 'output', 'out')).toEqual({ x: 100 + WORKFLOW_NODE_WIDTH / 2, y: 50 + WORKFLOW_NODE_HEIGHT })
    expect(portPoint(source, 'input', 'in')).toEqual({ x: 100 + WORKFLOW_NODE_WIDTH / 2, y: 50 })
  })

  it('returns null when either endpoint is missing', () => {
    const nodes = new Map([['a', node('a', 0, 0)]])
    expect(edgeGeometry({ id: 'e', source: { nodeId: 'a', portId: 'out' }, target: { nodeId: 'missing', portId: 'in' } }, nodes)).toBeNull()
  })

  it('routes error edges to the right without crossing the node body', () => {
    const source = node('a', 0, 0)
    const target = node('b', 0, 240)
    const nodes = new Map([[source.id, source], [target.id, target]])
    const normal = edgeGeometry({ id: 'e1', source: { nodeId: 'a', portId: 'out' }, target: { nodeId: 'b', portId: 'in' } }, nodes)
    const error = edgeGeometry({ id: 'e2', source: { nodeId: 'a', portId: 'error' }, target: { nodeId: 'b', portId: 'in' } }, nodes)
    expect(normal).not.toBeNull()
    expect(error).not.toBeNull()
    expect(error!.path).not.toBe(normal!.path)
    expect(error!.path).toContain('C')
  })
})
