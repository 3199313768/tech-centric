import { describe, expect, it } from 'vitest'
import { isWorkflowExecutionMode, isWorkflowNodeColor, isWorkflowNodeKind, isWorkflowPortDataType, isWorkflowResponseFormat } from './guards'

describe('workflow enum guards', () => {
  it('accepts known values and rejects unknown strings', () => {
    expect(isWorkflowNodeKind('ai')).toBe(true)
    expect(isWorkflowNodeKind('external')).toBe(false)
    expect(isWorkflowNodeColor('rose')).toBe(true)
    expect(isWorkflowNodeColor('pink')).toBe(false)
    expect(isWorkflowPortDataType('json')).toBe(true)
    expect(isWorkflowPortDataType('date')).toBe(false)
    expect(isWorkflowExecutionMode('configured')).toBe(true)
    expect(isWorkflowExecutionMode('auto')).toBe(false)
    expect(isWorkflowResponseFormat('text')).toBe(true)
    expect(isWorkflowResponseFormat('yaml')).toBe(false)
  })
})
