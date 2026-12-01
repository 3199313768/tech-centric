import { createClient } from '@/shared/supabase/server'
import { KB_RECORDS_PAGE_SIZE, KB_TAGS_PAGE_SIZE } from '@/features/content/knowledge/constants'
import { mapKbRecordRow, mapKbRecordRows } from '@/features/content/knowledge/rows'
import type { KnowledgePageData, KnowledgeSearchParams, KbRecord } from '@/features/content/knowledge/types'

async function fetchAllUserTagsViaRpc(userId: string): Promise<string[] | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_kb_user_tags', { p_user_id: userId })

  if (error) return null

  const tags = (data as string[] | null) ?? []
  return tags.sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

async function fetchAllUserTagsFallback(userId: string): Promise<string[]> {
  const supabase = await createClient()
  const tagSet = new Set<string>()
  let offset = 0

  while (true) {
    const { data, error } = await supabase
      .from('kb_records')
      .select('tags')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + KB_TAGS_PAGE_SIZE - 1)

    if (error) throw error
    if (!data?.length) break

    for (const row of data) {
      for (const tag of row.tags ?? []) {
        tagSet.add(tag)
      }
    }

    if (data.length < KB_TAGS_PAGE_SIZE) break
    offset += KB_TAGS_PAGE_SIZE
  }

  return Array.from(tagSet).sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

async function fetchAllUserTags(userId: string): Promise<string[]> {
  const rpcTags = await fetchAllUserTagsViaRpc(userId)
  if (rpcTags) return rpcTags
  return fetchAllUserTagsFallback(userId)
}

export async function fetchKnowledgePageData(
  userId: string,
  params: KnowledgeSearchParams,
): Promise<KnowledgePageData> {
  const supabase = await createClient()

  let dbQuery = supabase
    .from('kb_records')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (params.query) {
    dbQuery = dbQuery.textSearch('content', params.query, {
      type: 'websearch',
    })
  }

  if (params.tagsFilter.length > 0) {
    dbQuery = dbQuery.contains('tags', params.tagsFilter)
  }

  if (params.typeFilter) {
    dbQuery = dbQuery.eq('type', params.typeFilter)
  }

  const [{ data: records, error: recordsError }, uniqueTags] = await Promise.all([
    dbQuery.limit(KB_RECORDS_PAGE_SIZE),
    fetchAllUserTags(userId),
  ])

  const rawRecords = records ?? []
  const recordList = mapKbRecordRows(rawRecords)

  return {
    records: recordList,
    uniqueTags,
    hasMore: rawRecords.length === KB_RECORDS_PAGE_SIZE,
    recordsError: recordsError ? new Error(recordsError.message) : null,
  }
}


/** 仪表盘需要的精确条目数；与列表分页解耦，避免把“50 条上限”误当成总数。 */
export async function fetchKnowledgeRecordCount(userId: string): Promise<{
  count: number | null
  error: Error | null
}> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from('kb_records')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)

  if (error) return { count: null, error: new Error(error.message) }
  return { count: count ?? 0, error: null }
}

export async function fetchPublicKbRecord(id: string): Promise<KbRecord | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('kb_records')
    .select('*')
    .eq('id', id)
    .eq('is_public', true)
    .maybeSingle()

  if (error || !data) {
    return null
  }

  return mapKbRecordRow(data)
}
