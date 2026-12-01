import type { SupabaseClient } from '@supabase/supabase-js'
import type { WorkflowCanvasMetadata, WorkflowRunMetadata } from '@/features/studio/workflows/types'

const TABLE = 'workflow_user_state'

export type WorkflowStateRecord = {
  canvas: unknown
  runs: unknown
  error: string | null
}

function isStateRow(value: unknown): value is { canvas: unknown; runs: unknown } {
  return typeof value === 'object' && value !== null && 'canvas' in value && 'runs' in value
}

export async function readWorkflowState(supabase: SupabaseClient, userId: string): Promise<WorkflowStateRecord> {
  const { data, error } = await supabase.from(TABLE).select('canvas, runs').eq('user_id', userId).maybeSingle()
  if (error) return { canvas: null, runs: null, error: error.message }
  if (!isStateRow(data)) return { canvas: null, runs: null, error: null }
  return { canvas: data.canvas, runs: data.runs, error: null }
}

export async function saveWorkflowCanvas(
  supabase: SupabaseClient,
  userId: string,
  canvas: WorkflowCanvasMetadata,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from(TABLE).upsert(
    { user_id: userId, canvas, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' },
  )
  return { error: error?.message ?? null }
}

export async function saveWorkflowRuns(
  supabase: SupabaseClient,
  userId: string,
  runs: WorkflowRunMetadata,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from(TABLE).upsert(
    { user_id: userId, runs, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' },
  )
  return { error: error?.message ?? null }
}
