import type { KbRecord } from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 把 Supabase 返回的未知行收敛成 KbRecord。
 *
 * 之前直接 `data as KbRecord[]`，后端字段缺失/类型变化时会在表格渲染阶段才报错；
 * 这里做最小校验并补默认值，坏行直接丢弃，页面仍可展示其余记录。
 */
export function mapKbRecordRow(value: unknown): KbRecord | null {
  if (!isRecord(value)) return null
  const { id, content, created_at: createdAt } = value
  if (typeof id !== 'string' || typeof content !== 'string' || typeof createdAt !== 'string') return null

  const tags = Array.isArray(value.tags)
    ? value.tags.filter((tag): tag is string => typeof tag === 'string')
    : []

  return {
    ...value,
    id,
    user_id: typeof value.user_id === 'string' ? value.user_id : '',
    type: typeof value.type === 'string' ? value.type : 'text',
    content,
    tags,
    is_public: typeof value.is_public === 'boolean' ? value.is_public : false,
    created_at: createdAt,
  }
}

export function mapKbRecordRows(value: unknown): KbRecord[] {
  if (!Array.isArray(value)) return []
  return value
    .map((row) => mapKbRecordRow(row))
    .filter((record): record is KbRecord => record !== null)
}
