'use client'

import { FileText, Code2, Image as ImageIcon, Link as LinkIcon, type LucideIcon } from 'lucide-react'
import { KB_RECORD_TYPES, type KbRecordType } from '@/features/content/knowledge/constants'

/**
 * 图标只属于展示层，类型 id/label 统一来自 `KB_RECORD_TYPES`。
 * 这样新增类型时只需改一处，过滤器和表单下拉会一起更新。
 */
const RECORD_TYPE_ICONS: Record<KbRecordType, LucideIcon> = {
  text: FileText,
  code: Code2,
  image: ImageIcon,
  file: LinkIcon,
}

export const RECORD_TYPES = KB_RECORD_TYPES.map((recordType) => ({
  ...recordType,
  icon: RECORD_TYPE_ICONS[recordType.id],
}))

export type RecordTypeId = KbRecordType

interface RecordTypeTabsProps {
  value: string
  onChange: (typeId: string) => void
  mode?: 'filter' | 'select'
  showLabels?: boolean
}

export function RecordTypeTabs({
  value,
  onChange,
  mode = 'filter',
  showLabels = true,
}: RecordTypeTabsProps) {
  return (
    <div className="sg-filter-bar sg-kb-type-tabs">
      {RECORD_TYPES.map((t) => {
        const isActive = value === t.id
        const Icon = t.icon

        if (mode === 'filter') {
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(isActive ? '' : t.id)}
              className={`sg-filter-chip${isActive ? ' sg-filter-chip--active' : ''}`}
            >
              <Icon className="sg-kb-type-tabs__icon" aria-hidden />
              {showLabels ? <span>{t.label}</span> : null}
            </button>
          )
        }

        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`sg-filter-chip${isActive ? ' sg-filter-chip--active' : ''}`}
          >
            <Icon className="sg-kb-type-tabs__icon" aria-hidden />
            {showLabels ? <span>{t.label}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
