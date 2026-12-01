import type { WorkflowCanvasMetadata } from './types'
import { createSaveCoordinator, type SaveCoordinator, type SaveState } from './saveCoordinator'

export type WorkflowSaveState = SaveState
export type WorkflowSaveCoordinator = SaveCoordinator<WorkflowCanvasMetadata>

/**
 * 画布元数据的防抖保存入口。
 * 具体调度逻辑见 `saveCoordinator.ts`，这里只负责绑定画布类型，保持原有调用方 API 不变。
 */
export function createWorkflowSaveCoordinator(
  save: (metadata: WorkflowCanvasMetadata) => Promise<{ error: Error | null }>,
  delayMs = 450,
  onStateChange?: (state: WorkflowSaveState) => void,
): WorkflowSaveCoordinator {
  return createSaveCoordinator(save, delayMs, onStateChange)
}
