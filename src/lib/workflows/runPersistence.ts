import type { WorkflowRunMetadata } from './types'
import { createSaveCoordinator, type SaveCoordinator, type SaveState } from './saveCoordinator'

export type WorkflowRunSaveState = SaveState
export type WorkflowRunSaveCoordinator = SaveCoordinator<WorkflowRunMetadata>

/**
 * 运行记录的防抖保存入口。
 * 与画布保存共用 `saveCoordinator.ts`，避免两份实现后续出现行为分叉。
 */
export function createWorkflowRunSaveCoordinator(
  save: (metadata: WorkflowRunMetadata) => Promise<{ error: Error | null }>,
  delayMs = 450,
  onStateChange?: (state: WorkflowRunSaveState) => void,
): WorkflowRunSaveCoordinator {
  return createSaveCoordinator(save, delayMs, onStateChange)
}
