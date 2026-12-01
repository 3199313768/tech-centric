import { createClient } from '@/shared/supabase/server'
import type { ResourceItem } from '@/features/content/resources/types'
import { deriveResourceCategories, mapResourceRow, type ResourceRow } from '@/features/content/resources/mappers'

export interface ResourcesPageData {
  items: ResourceItem[]
  categories: string[]
  error: Error | null
}

/** 仪表盘只需要数量，避免为了一个数字拉取整张 resources 表。 */
export async function fetchResourceCount(): Promise<{ count: number | null; error: Error | null }> {
  const supabase = await createClient()
  const { count, error } = await supabase.from('resources').select('id', { count: 'exact', head: true })
  if (error) return { count: null, error: new Error(error.message) }
  return { count: count ?? 0, error: null }
}

export async function fetchResourcesPageData(): Promise<ResourcesPageData> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('resources').select('*')

  if (error) {
    return { items: [], categories: [...deriveResourceCategories([])], error: new Error(error.message) }
  }

  const items = (data as ResourceRow[]).map(mapResourceRow)
  return {
    items,
    categories: deriveResourceCategories(items),
    error: null,
  }
}
