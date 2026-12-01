import { createClient } from '@/shared/supabase/server'
import type { AllProjectItem } from '@/features/portfolio/data/allProjects'
import { mapAllProjectRow, type AllProjectRow } from '@/features/portfolio/projects/mappers'

export interface AllProjectsPageData {
  projects: AllProjectItem[]
  error: Error | null
}

export async function fetchAllProjectsPageData(): Promise<AllProjectsPageData> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('all_projects')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })

  if (error) {
    return { projects: [], error: new Error(error.message) }
  }

  return {
    projects: (data as AllProjectRow[]).map(mapAllProjectRow),
    error: null,
  }
}

export async function fetchProjectBySlug(slug: string): Promise<AllProjectItem | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('all_projects')
    .select('*')
    .or(`slug.eq.${slug},id.eq.${slug}`)
    .maybeSingle()

  if (error || !data) {
    return null
  }

  return mapAllProjectRow(data as AllProjectRow)
}
