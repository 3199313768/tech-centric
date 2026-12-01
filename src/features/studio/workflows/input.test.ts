import { describe, expect, it } from 'vitest'
import { isWorkflowValue, parseInputValue } from './input'
import type { WorkflowPort } from './types'

const textPort: WorkflowPort = { id: 'topic', name: '主题', dataType: 'text' }
const requiredPort: WorkflowPort = { id: 'score', name: '分数', dataType: 'number', required: true }

describe('workflow input parsing', () => {
  it('rejects empty required values and keeps optional values empty', () => {
    expect(parseInputValue(requiredPort, '   ')).toEqual({ ok: false, error: '请填写「分数」。' })
    expect(parseInputValue(textPort, '   ')).toEqual({ ok: true, value: '' })
    expect(parseInputValue({ ...textPort, dataType: 'json' }, '')).toEqual({ ok: true, value: null })
  })

  it('parses numbers, booleans, text and JSON', () => {
    expect(parseInputValue({ ...textPort, dataType: 'number' }, '3.5')).toEqual({ ok: true, value: 3.5 })
    expect(parseInputValue({ ...textPort, dataType: 'number' }, 'abc')).toEqual({ ok: false, error: '「主题」需要数字。' })
    expect(parseInputValue({ ...textPort, dataType: 'boolean' }, 'false')).toEqual({ ok: true, value: false })
    expect(parseInputValue(textPort, '发布')).toEqual({ ok: true, value: '发布' })
    expect(parseInputValue({ ...textPort, dataType: 'json' }, '{"a":1}')).toEqual({ ok: true, value: { a: 1 } })
    expect(parseInputValue({ ...textPort, dataType: 'json' }, '{bad')).toEqual({ ok: false, error: '「主题」不是有效的 JSON。' })
  })

  it('limits JSON depth and nested array size via finite numbers', () => {
    expect(isWorkflowValue({ a: { b: { c: { d: { e: 1 } } } } })).toBe(false)
    expect(isWorkflowValue({ a: [1, 'x', true, null] })).toBe(true)
    expect(isWorkflowValue(Number.NaN)).toBe(false)
  })
})
