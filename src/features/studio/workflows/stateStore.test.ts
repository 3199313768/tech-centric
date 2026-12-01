import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { WorkflowCanvasMetadata, WorkflowRunMetadata } from '@/features/studio/workflows/types'
import { readWorkflowState, saveWorkflowCanvas, saveWorkflowRuns } from '@/features/studio/workflows/stateStore'

const canvas: WorkflowCanvasMetadata = { version: 1, activeWorkflowId: 'flow-1', workflows: [] }
const runs: WorkflowRunMetadata = { version: 1, activeRunId: null, runs: [] }

function client(options: {
  data?: unknown
  error?: { message: string } | null
  onUpsert?: (values: Record<string, unknown>) => void
}): SupabaseClient {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: options.data ?? null, error: options.error ?? null }),
        }),
      }),
      upsert: async (values: Record<string, unknown>) => {
        options.onUpsert?.(values)
        return { error: options.error ?? null }
      },
    }),
  } as unknown as SupabaseClient
}

describe('workflow state store', () => {
  it('reads canvas and runs for the signed-in user', async () => {
    const state = await readWorkflowState(client({ data: { canvas, runs } }), 'user-1')
    expect(state).toEqual({ canvas, runs, error: null })
  })

  it('returns an empty state when the user has no row', async () => {
    const state = await readWorkflowState(client({ data: null }), 'user-1')
    expect(state).toEqual({ canvas: null, runs: null, error: null })
  })

  it('surfaces the database error without dropping a partial row', async () => {
    const state = await readWorkflowState(client({ data: { canvas }, error: { message: '读取失败' } }), 'user-1')
    expect(state).toEqual({ canvas: null, runs: null, error: '读取失败' })
  })

  it('writes canvas and runs as separate columns', async () => {
    const canvasWrite = vi.fn()
    const runsWrite = vi.fn()
    await saveWorkflowCanvas(client({ onUpsert: canvasWrite }), 'user-1', canvas)
    await saveWorkflowRuns(client({ onUpsert: runsWrite }), 'user-1', runs)
    expect(canvasWrite).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'user-1', canvas }))
    expect(canvasWrite.mock.calls[0][0]).not.toHaveProperty('runs')
    expect(runsWrite).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'user-1', runs }))
    expect(runsWrite.mock.calls[0][0]).not.toHaveProperty('canvas')
  })
})
