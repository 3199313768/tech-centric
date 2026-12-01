import { describe, expect, it } from 'vitest'
import { addEdge, addNode, createBlankWorkflow, createWorkflow, getRunBlockReason, removeEdge, removeNodes, updateEdgeLabel, updateNode } from './graph'

const first = addNode(createWorkflow('Fixture'), { kind: 'thinking', subtype: 'question', title: 'Question', position: { x: 0, y: 0 } })
const fixtureWorkflow = updateNode(first, first.nodes[0].id, { execution: { mode: 'disabled' } })

describe('workflow graph mutations', () => {
  it('creates an edge only when source and target ports exist', () => {
    const withTarget = addNode(fixtureWorkflow, { kind: 'thinking', subtype: 'analysis', title: 'Analysis', position: { x: 160, y: 0 } })
    const targetId = withTarget.nodes[1].id
    const next = addEdge(withTarget, { nodeId: withTarget.nodes[0].id, portId: 'out' }, { nodeId: targetId, portId: 'in' })
    expect(next.edges).toHaveLength(1)
    expect(addEdge(next, { nodeId: 'missing', portId: 'out' }, { nodeId: targetId, portId: 'in' })).toEqual(next)
  })

  it('blocks run mode when a node is not configured', () => {
    expect(getRunBlockReason(fixtureWorkflow)).toContain('尚未配置')
  })

  it('does not mutate the original workflow when moving or updating nodes', () => {
    const moved = addNode(createWorkflow('Fixture'), { kind: 'thinking', subtype: 'question', position: { x: 0, y: 0 } })
    const next = updateNode(moved, moved.nodes[0].id, { title: '更新后的节点' })
    expect(next).not.toBe(moved)
    expect(moved.nodes[0].title).toBe('新节点')
    expect(next.nodes[0].title).toBe('更新后的节点')
  })

  it('creates end nodes without outgoing ports', () => {
    const workflow = addNode(createWorkflow('Fixture'), { kind: 'control', subtype: 'end', title: '结束', position: { x: 0, y: 0 } })
    expect(workflow.nodes[0].inputs).toHaveLength(1)
    expect(workflow.nodes[0].outputs).toEqual([])
  })

  it('seeds a blank workflow with an entry start node', () => {
    const workflow = createBlankWorkflow('新流程')
    expect(workflow.name).toBe('新流程')
    expect(workflow.nodes).toHaveLength(1)
    expect(workflow.nodes[0]).toMatchObject({ kind: 'control', subtype: 'start', title: '开始' })
    expect(workflow.settings.entryNodeId).toBe(workflow.nodes[0].id)
  })

  it('updates and clears edge labels', () => {
    const withSource = addNode(createWorkflow('Fixture'), { kind: 'thinking', subtype: 'question', position: { x: 0, y: 0 } })
    const withTarget = addNode(withSource, { kind: 'thinking', subtype: 'analysis', position: { x: 200, y: 0 } })
    const sourceId = withTarget.nodes[0].id
    const targetId = withTarget.nodes[1].id
    const linked = addEdge(withTarget, { nodeId: sourceId, portId: 'out' }, { nodeId: targetId, portId: 'in' }, { label: '旧标签' })
    const renamed = updateEdgeLabel(linked, linked.edges[0].id, '新标签')
    expect(renamed.edges[0].condition?.label).toBe('新标签')
    const cleared = updateEdgeLabel(renamed, renamed.edges[0].id, '  ')
    expect(cleared.edges[0].condition).toBeUndefined()
    expect(removeEdge(cleared, cleared.edges[0].id).edges).toEqual([])
  })

  it('reassigns the entry when the entry node is deleted', () => {
    const withStart = addNode(createWorkflow('Fixture'), { kind: 'control', subtype: 'start', title: '开始', position: { x: 0, y: 0 } })
    const withQuestion = addNode(withStart, { kind: 'thinking', subtype: 'question', title: '问题', position: { x: 220, y: 0 } })
    const startId = withStart.nodes[0].id
    const questionId = withQuestion.nodes[1].id
    const next = removeNodes(withQuestion, [startId])
    expect(next.nodes).toHaveLength(1)
    expect(next.settings.entryNodeId).toBe(questionId)
  })
})
