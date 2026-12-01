import { describe, expect, it } from 'vitest'
import { createStarterWorkflow } from './starter'
import { parseWorkflowImport, serializeWorkflow, serializeWorkflowCollection } from './transfer'

describe('workflow import/export', () => {
  it('round-trips a workflow with new ids and the original name', () => {
    const starter = createStarterWorkflow()
    const result = parseWorkflowImport(serializeWorkflow(starter))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.workflows).toHaveLength(1)
    expect(result.workflows[0].name).toBe(starter.name)
    expect(result.workflows[0].id).not.toBe(starter.id)
    expect(result.workflows[0].nodes).toHaveLength(starter.nodes.length)
    expect(result.workflows[0].edges).toHaveLength(starter.edges.length)
    expect(result.workflows[0].nodes[0].id).not.toBe(starter.nodes[0].id)
  })

  it('imports a canvas collection', () => {
    const first = createStarterWorkflow({ name: 'A' })
    const second = createStarterWorkflow({ name: 'B' })
    const result = parseWorkflowImport(JSON.stringify({ version: 1, workflows: [first, second] }))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.workflows.map((workflow) => workflow.name)).toEqual(['A', 'B'])
  })

  it('exports and re-imports an all-flows backup', () => {
    const workflows = [createStarterWorkflow({ name: '备份 A' }), createStarterWorkflow({ name: '备份 B' })]
    const result = parseWorkflowImport(serializeWorkflowCollection(workflows, workflows[1].id))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.workflows.map((workflow) => workflow.name)).toEqual(['备份 A', '备份 B'])
  })

  it('rejects malformed or empty files', () => {
    expect(parseWorkflowImport('not json').ok).toBe(false)
    expect(parseWorkflowImport(JSON.stringify({ name: '没有节点' })).ok).toBe(false)
    expect(parseWorkflowImport(JSON.stringify({ workflows: [] })).ok).toBe(false)
    expect(parseWorkflowImport(JSON.stringify({ workflows: [{ nodes: [null] }] })).ok).toBe(false)
  })
})
