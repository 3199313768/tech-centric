'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/shared/supabase/client'
import { createWorkflowSaveCoordinator, type WorkflowSaveState } from '@/features/studio/workflows/persistence'
import { createWorkflowRunSaveCoordinator, type WorkflowRunSaveState } from '@/features/studio/workflows/runPersistence'
import { saveWorkflowCanvas, saveWorkflowRuns as persistWorkflowRuns } from '@/features/studio/workflows/stateStore'

/**
 * 画布与运行记录的两条保存通道。
 *
 * 拆出组件的理由：保存状态、防抖协调器、卸载 flush 与组件业务无关；
 * 放在页面里会让 Workbench 同时承担“编排 + 持久化 + UI”三种职责。
 */
export function useWorkflowPersistence(userId: string) {
  const [saveState, setSaveState] = useState<WorkflowSaveState>({ pending: false, error: null })
  const [runSaveState, setRunSaveState] = useState<WorkflowRunSaveState>({ pending: false, error: null })

  const saveCoordinator = useMemo(() => createWorkflowSaveCoordinator(async (nextMetadata) => {
    const { error } = await saveWorkflowCanvas(createClient(), userId, nextMetadata)
    return { error: error ? new Error(error) : null }
  }, 450, setSaveState), [userId])

  const runSaveCoordinator = useMemo(() => createWorkflowRunSaveCoordinator(async (nextRuns) => {
    const { error } = await persistWorkflowRuns(createClient(), userId, nextRuns)
    return { error: error ? new Error(error) : null }
  }, 450, setRunSaveState), [userId])

  useEffect(() => () => {
    // 先 flush 再 dispose：450ms 防抖窗口内的最后一次修改也会写回。
    void saveCoordinator.flush()
    void runSaveCoordinator.flush()
    saveCoordinator.dispose()
    runSaveCoordinator.dispose()
  }, [runSaveCoordinator, saveCoordinator])

  return { saveState, runSaveState, saveCoordinator, runSaveCoordinator }
}
