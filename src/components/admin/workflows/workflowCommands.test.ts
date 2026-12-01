import { describe, expect, it } from 'vitest'
import { buildWorkflowCommands } from './workflowCommands'

describe('workflow palette commands', () => {
  it('exposes node/template/AI commands in edit mode only', () => {
    const editable = buildWorkflowCommands({ readOnly: false, inspectorOpen: true })
    expect(editable.some((command) => command.data.kind === 'node')).toBe(true)
    expect(editable.some((command) => command.data.kind === 'template')).toBe(true)
    expect(editable.some((command) => command.id === 'ai:generate')).toBe(true)
    expect(editable.some((command) => command.id === 'edit:undo')).toBe(true)

    const readOnly = buildWorkflowCommands({ readOnly: true, inspectorOpen: true })
    expect(readOnly.some((command) => command.data.kind === 'node')).toBe(false)
    expect(readOnly.some((command) => command.data.kind === 'template')).toBe(false)
    expect(readOnly.some((command) => command.id === 'edit:undo')).toBe(false)
    expect(readOnly.some((command) => command.id === 'view:fit')).toBe(true)
  })

  it('reflects inspector state and keeps payloads serializable', () => {
    expect(buildWorkflowCommands({ readOnly: false, inspectorOpen: true }).find((command) => command.id === 'view:inspector')?.label).toBe('收起属性面板')
    expect(buildWorkflowCommands({ readOnly: false, inspectorOpen: false }).find((command) => command.id === 'view:inspector')?.label).toBe('展开属性面板')

    const nodeCommand = buildWorkflowCommands({ readOnly: false, inspectorOpen: true }).find((command) => command.data.kind === 'node')
    expect(nodeCommand?.data).toMatchObject({ kind: 'node' })
    expect(() => JSON.stringify(nodeCommand)).not.toThrow()
  })
})
