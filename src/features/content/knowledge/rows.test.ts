import { describe, expect, it } from 'vitest'
import { mapKbRecordRow, mapKbRecordRows } from './rows'

describe('kb record row mapping', () => {
  it('keeps valid rows and normalizes optional fields', () => {
    expect(mapKbRecordRow({ id: 'r1', content: '正文', created_at: '2026-01-01T00:00:00Z', type: 'code', tags: ['a', 1, 'b'], is_public: 1 })).toMatchObject({
      id: 'r1',
      type: 'code',
      tags: ['a', 'b'],
      is_public: false,
    })
  })

  it('drops invalid rows instead of throwing during render', () => {
    expect(mapKbRecordRow(null)).toBeNull()
    expect(mapKbRecordRow({ id: 1, content: 'x', created_at: 'now' })).toBeNull()
    expect(mapKbRecordRow({ id: 'r1', content: 'x' })).toBeNull()
    expect(mapKbRecordRows({ id: 'r1' })).toEqual([])
    expect(mapKbRecordRows([
      { id: 'r1', content: 'a', created_at: '2026-01-01' },
      { id: 2, content: 'b', created_at: '2026-01-01' },
    ])).toHaveLength(1)
  })
})
