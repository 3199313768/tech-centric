'use client'

import { useEffect, useRef } from 'react'

export type WorkbenchMode = 'edit' | 'preview' | 'run'

type WorkflowShortcutState = {
  /** 有弹窗/对话框时暂停全局快捷键，避免 Delete、⌘K 穿透到画布。 */
  modalOpen: boolean
  mode: WorkbenchMode
  selectedNodeIds: string[]
  selectedEdgeId: string | null
  onTogglePalette: () => void
  onUndo: () => void
  onRedo: () => void
  onDeleteNodes: (nodeIds: string[]) => void
  onDeleteEdge: (edgeId: string) => void
  onClearSelection: () => void
}

/** 全局快捷键：⌘K 命令面板、⌘Z 撤销、Delete 删除、Esc 取消选中。 */
export function useWorkflowShortcuts(state: WorkflowShortcutState) {
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = stateRef.current
      // 弹窗打开时让弹窗自己处理键盘（Esc/Tab/⌘K），避免画布快捷键穿透。
      if (current.modalOpen) return
      const target = event.target
      const typing = target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        current.onTogglePalette()
        return
      }
      if (typing) return
      if (current.mode === 'edit' && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) current.onRedo()
        else current.onUndo()
        return
      }
      if (current.mode === 'edit' && (event.key === 'Delete' || event.key === 'Backspace')) {
        if (current.selectedEdgeId) {
          event.preventDefault()
          current.onDeleteEdge(current.selectedEdgeId)
          return
        }
        if (current.selectedNodeIds.length > 0) {
          event.preventDefault()
          current.onDeleteNodes(current.selectedNodeIds)
          return
        }
      }
      if (event.key === 'Escape') current.onClearSelection()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
