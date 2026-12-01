import { describe, expect, it } from 'vitest'
import { createStarterWorkflow } from './starter'
import {
  findWorkflowImportConflicts,
  mergeWorkflowImport,
  parseWorkflowImport,
  serializeWorkflow,
  serializeWorkflowCollection,
} from './transfer'
import type { WorkflowCanvasMetadata } from './types'

function metadataWith(...workflows: ReturnType<typeof createStarterWorkflow>[]): WorkflowCanvasMetadata {
  return { version: 1, activeWorkflowId: workflows[0]?.id ?? null, workflows }
}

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
    expect(result.entries[0].sourceId).toBe(starter.id)
    expect(result.entries[0].sourceName).toBe(starter.name)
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

  it('adds export metadata without breaking re-import', () => {
    const starter = createStarterWorkflow({ name: '元信息' })
    const exportedAt = '2026-12-01T08:00:00.000Z'
    const parsed = JSON.parse(serializeWorkflow(starter, { exportedAt })) as Record<string, unknown>
    expect(parsed.version).toBe(1)
    expect(parsed.exportedAt).toBe(exportedAt)
    expect(parsed.exportedFrom).toBe('tech-centric-workflow')

    const collection = JSON.parse(serializeWorkflowCollection([starter], starter.id, { exportedAt })) as Record<string, unknown>
    expect(collection.exportedAt).toBe(exportedAt)
    expect(collection.version).toBe(1)
    expect(collection.workflows).toHaveLength(1)
    expect(parseWorkflowImport(serializeWorkflow(starter, { exportedAt })).ok).toBe(true)
  })

  it('detects name conflicts and supports copy / overwrite strategies', () => {
    const existing = createStarterWorkflow({ name: '同名流程' })
    const imported = parseWorkflowImport(serializeWorkflow(existing))
    expect(imported.ok).toBe(true)
    if (!imported.ok) return

    // 导入后 ID 会重排，但原始 ID 与名称仍然能和现有流程对上。
    expect(imported.workflows[0].id).not.toBe(existing.id)
    const conflicts = findWorkflowImportConflicts(imported.entries, [existing])
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].reasons).toEqual(['id', 'name'])

    const copy = mergeWorkflowImport(metadataWith(existing), imported.entries, 'copy')
    expect(copy.metadata.workflows).toHaveLength(2)
    expect(copy.metadata.workflows[1].name).toBe('同名流程 副本')
    expect(copy.overwritten).toBe(0)
    expect(copy.renamed).toBe(1)

    const overwrite = mergeWorkflowImport(metadataWith(existing), imported.entries, 'overwrite')
    expect(overwrite.metadata.workflows).toHaveLength(1)
    expect(overwrite.metadata.workflows[0].id).toBe(existing.id)
    expect(overwrite.metadata.activeWorkflowId).toBe(existing.id)
    expect(overwrite.overwritten).toBe(1)
  })

  it('overwrites by original id even when the imported name changed', () => {
    const existing = createStarterWorkflow({ name: '旧名称' })
    const renamed = { ...createStarterWorkflow({ name: '新名称' }), id: existing.id }
    const imported = parseWorkflowImport(serializeWorkflow(renamed))
    expect(imported.ok).toBe(true)
    if (!imported.ok) return

    const conflicts = findWorkflowImportConflicts(imported.entries, [existing])
    expect(conflicts[0].reasons).toEqual(['id'])

    const overwrite = mergeWorkflowImport(metadataWith(existing), imported.entries, 'overwrite')
    expect(overwrite.metadata.workflows).toHaveLength(1)
    expect(overwrite.metadata.workflows[0].id).toBe(existing.id)
    expect(overwrite.metadata.workflows[0].name).toBe('新名称')
  })
})
