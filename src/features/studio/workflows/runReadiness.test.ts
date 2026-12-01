import { describe, expect, it } from 'vitest'
import { addEdge, addNode, createBlankWorkflow } from './graph'
import { createEmptyWorkflow } from './normalize'
import { getWorkflowRunReadiness } from './runReadiness'
import { validateWorkflow } from './validation'

describe('workflow run readiness', () => {
  it('treats a truly empty workflow as a gentle draft blocker', () => {
    const readiness = getWorkflowRunReadiness(createEmptyWorkflow())
    expect(readiness.ready).toBe(false)
    expect(readiness.blockers).toHaveLength(1)
    expect(readiness.blockers[0]).toMatchObject({ code: 'empty', action: 'add-start' })
    expect(readiness.blockers[0].message).toContain('空白流程')
  })

  it('is ready after a blank workflow seeds a start node as the entry', () => {
    const readiness = getWorkflowRunReadiness(createBlankWorkflow('空白流程'))
    expect(readiness.ready).toBe(true)
    expect(readiness.blockers).toEqual([])
  })

  it('blocks a non-empty workflow without an entry and points at the settings panel', () => {
    const workflow = createBlankWorkflow('无入口')
    const noEntry = { ...workflow, settings: { ...workflow.settings, entryNodeId: null } }
    const readiness = getWorkflowRunReadiness(noEntry)
    expect(readiness.ready).toBe(false)
    expect(readiness.blockers.map((blocker) => blocker.code)).toContain('missing-entry')
    expect(readiness.blockers.find((blocker) => blocker.code === 'missing-entry')?.action).toBe('open-settings')
  })

  it('reports both missing start and missing entry when the entry is unset', () => {
    const workflow = addNode(createEmptyWorkflow('只有 AI'), { kind: 'ai', subtype: 'analysis', position: { x: 0, y: 0 } })
    const noEntry = { ...workflow, settings: { ...workflow.settings, entryNodeId: null } }
    const codes = getWorkflowRunReadiness(noEntry).blockers.map((blocker) => blocker.code)
    expect(codes).toContain('missing-start')
    expect(codes).toContain('missing-entry')
  })

  it('turns configuration errors into selectable blockers without duplicating the entry error', () => {
    const withStart = createBlankWorkflow('AI 节点')
    const withAi = addNode(withStart, { kind: 'ai', subtype: 'analysis', position: { x: 240, y: 240 } })
    const linked = addEdge(withAi, { nodeId: withStart.nodes[0].id, portId: 'out' }, { nodeId: withAi.nodes[1].id, portId: 'in' })
    const readiness = getWorkflowRunReadiness(linked, validateWorkflow(linked))
    expect(readiness.ready).toBe(false)
    expect(readiness.blockers.filter((blocker) => blocker.code === 'missing-entry')).toHaveLength(0)
    const aiBlocker = readiness.blockers.find((blocker) => blocker.code === 'validation')
    expect(aiBlocker?.action).toBe('select-node')
    expect(aiBlocker?.nodeId).toBe(withAi.nodes[1].id)
  })

  it('allows an entry that is intentionally not a start node, matching validation severity', () => {
    const workflow = addNode(createEmptyWorkflow('从分析开始'), { kind: 'thinking', subtype: 'analysis', position: { x: 0, y: 0 } })
    expect(workflow.settings.entryNodeId).toBe(workflow.nodes[0].id)
    expect(validateWorkflow(workflow).some((issue) => issue.severity === 'error')).toBe(false)
    expect(getWorkflowRunReadiness(workflow).ready).toBe(true)
  })
})
