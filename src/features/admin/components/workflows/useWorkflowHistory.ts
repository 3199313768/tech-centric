'use client'

import { useRef, useState } from 'react'
import type { WorkflowCanvasMetadata } from '@/features/studio/workflows/types'

interface WorkflowHistoryOptions {
  getCurrent: () => WorkflowCanvasMetadata
  onRestore: (metadata: WorkflowCanvasMetadata, message: string) => void
}

/**
 * 画布撤销栈。
 *
 * 只维护“快照 + 游标”，不直接 dispatch 或保存；恢复动作由调用方注入，
 * 避免历史逻辑和持久化/UI 状态绑死。
 */
export function useWorkflowHistory({ getCurrent, onRestore }: WorkflowHistoryOptions) {
  const [info, setInfo] = useState({ canUndo: false, canRedo: false })
  const historyRef = useRef<{ past: WorkflowCanvasMetadata[]; future: WorkflowCanvasMetadata[] }>({ past: [], future: [] })
  const lastHistoryAtRef = useRef(0)

  /** 只在可用状态变化时更新按钮状态，避免拖动时产生多余渲染。 */
  const syncInfo = (history: { past: WorkflowCanvasMetadata[]; future: WorkflowCanvasMetadata[] }) => {
    const next = { canUndo: history.past.length > 0, canRedo: history.future.length > 0 }
    setInfo((current) => current.canUndo === next.canUndo && current.canRedo === next.canRedo ? current : next)
  }

  /** 记录撤销快照；600ms 内的连续变更（拖动、连续输入）合并为一步。 */
  const record = (snapshot: WorkflowCanvasMetadata) => {
    const now = Date.now()
    const history = historyRef.current
    history.future = []
    if (now - lastHistoryAtRef.current > 600 || history.past.length === 0) {
      history.past.push(snapshot)
      if (history.past.length > 50) history.past.shift()
    }
    lastHistoryAtRef.current = now
    syncInfo(history)
  }

  const undo = () => {
    const history = historyRef.current
    const previous = history.past.pop()
    if (!previous) return
    history.future.push(getCurrent())
    lastHistoryAtRef.current = 0
    syncInfo(history)
    onRestore(previous, '已撤销上一步。')
  }

  const redo = () => {
    const history = historyRef.current
    const next = history.future.pop()
    if (!next) return
    history.past.push(getCurrent())
    lastHistoryAtRef.current = 0
    syncInfo(history)
    onRestore(next, '已重做。')
  }

  return { canUndo: info.canUndo, canRedo: info.canRedo, record, undo, redo }
}
