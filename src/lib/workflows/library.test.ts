import { describe, expect, it } from 'vitest'
import { createTemplateWorkflow, WORKFLOW_TEMPLATES } from './library'
import { validateWorkflow } from './validation'

describe('workflow template library', () => {
  it('ships four runnable templates with unique ids', () => {
    expect(WORKFLOW_TEMPLATES).toHaveLength(4)
    expect(new Set(WORKFLOW_TEMPLATES.map((template) => template.id)).size).toBe(WORKFLOW_TEMPLATES.length)
  })

  it.each(WORKFLOW_TEMPLATES.map((template) => [template.id, template] as const))('builds a valid complete flow for %s', (_id, template) => {
    const workflow = template.create()
    expect(workflow.name).toBe(template.name)
    expect(workflow.nodes.length).toBeGreaterThan(2)
    expect(new Set(workflow.nodes.map((node) => node.id)).size).toBe(workflow.nodes.length)
    expect(workflow.settings.entryNodeId).toBe(workflow.nodes[0].id)
    expect(workflow.nodes.some((node) => node.kind === 'control' && node.subtype === 'end')).toBe(true)
    expect(validateWorkflow(workflow)).toEqual([])
  })

  it('returns null for an unknown template id', () => {
    expect(createTemplateWorkflow('missing')).toBeNull()
  })
})
