import type { KbRecord } from '@/features/content/knowledge/types'

export interface KnowledgeFilters {
  keyword: string
  type: string
  tag: string
}

export function canStartDelete(deletingId: string | null, recordId: string): boolean {
  return deletingId === null || deletingId === recordId
}

export function parseKnowledgeTags(value: string): string[] {
  return Array.from(new Set(value.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean)))
}

export function filterKnowledgeRecords(records: KbRecord[], filters: KnowledgeFilters): KbRecord[] {
  const keyword = filters.keyword.trim().toLocaleLowerCase()
  return records.filter((record) => {
    // 搜索同时覆盖类型、正文和标签，避免用户搜索标签时得到“没有结果”的错误反馈。
    const haystack = `${record.type} ${record.content} ${(record.tags ?? []).join(' ')}`.toLocaleLowerCase()
    const matchesKeyword = !keyword || haystack.includes(keyword)
    const matchesType = !filters.type || record.type === filters.type
    const matchesTag = !filters.tag || record.tags?.includes(filters.tag)
    return matchesKeyword && matchesType && matchesTag
  })
}
