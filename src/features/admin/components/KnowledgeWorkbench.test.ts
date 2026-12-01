import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = [
  'src/features/admin/components/KnowledgeWorkbench.tsx',
  'src/features/admin/components/KnowledgeRecordDialog.tsx',
  'src/features/admin/components/KnowledgeDeleteDialog.tsx',
].map((file) => readFileSync(file, 'utf8')).join('\n')
const pageSource = readFileSync('src/app/admin/knowledge/page.tsx', 'utf8')

describe('knowledge workbench Oxygen controls', () => {
  it('uses Oxygen dialogs, form controls, states, and table', () => {
    expect(source).toContain("from '@oxygen-design/patterns'")
    expect(source).toContain("from '@oxygen-design/ui'")
    for (const component of [
      'AlertDialog',
      'Button',
      'Dialog',
      'EmptyState',
      'Field',
      'Input',
      'PageHeader',
      'Select',
      'StatusMessage',
      'Table',
      'Textarea',
    ]) {
      expect(source).toContain(component)
    }
  })

  it('preserves database-backed record types and removes raw admin controls', () => {
    expect(source).toContain('KB_RECORD_TYPES.map')
    expect(source).toContain('getKbRecordTypeLabel')
    expect(source).toContain('initialHasMore')
    expect(source).toContain('KB_RECORDS_PAGE_SIZE')
    expect(source).toContain('加载更多')
    expect(source).toContain('useTableRegion')
    expect(source).not.toContain('sg-modal-backdrop')
    expect(source).not.toContain('sg-admin-table')
    expect(source).not.toContain('<select')
    expect(source).not.toContain('<table')
  })

  it('uses Oxygen status presentation when knowledge loading fails', () => {
    expect(pageSource).toContain('StatusMessage')
    expect(pageSource).not.toContain('sg-admin-state')
  })
})
