'use client'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@oxygen-design/ui'
import type { WorkflowImportMode } from '@/features/studio/workflows/transfer'
import type { PendingWorkflowImport } from './useWorkflowTransfer'

interface WorkflowImportDialogProps {
  pending: PendingWorkflowImport | null
  onCancel: () => void
  onResolve: (mode: WorkflowImportMode) => void
}

const REASON_LABELS = { id: 'ID 相同', name: '重名' } as const

/**
 * 导入冲突确认框。
 * 默认动作是「新建副本」，覆盖需要用户明确点选，避免一次误操作替换已有流程。
 */
export function WorkflowImportDialog({ pending, onCancel, onResolve }: WorkflowImportDialogProps) {
  const conflicts = pending?.conflicts ?? []
  const visible = conflicts.slice(0, 4)
  return (
    <AlertDialog open={pending !== null} onOpenChange={(open) => { if (!open) onCancel() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>导入流程有 {conflicts.length} 处冲突</AlertDialogTitle>
          <AlertDialogDescription>
            文件中的流程与现有流程重名或 ID 相同{pending?.fileName ? `（来源：「${pending.fileName}」）` : ''}。你可以保留原流程并导入副本，或明确选择覆盖。
          </AlertDialogDescription>
        </AlertDialogHeader>
        {visible.length > 0 ? (
          <ul className="sg-workflow-import__conflicts">
            {visible.map((conflict) => (
              <li className="sg-workflow-import__conflict" key={`${conflict.entry.sourceId}-${conflict.entry.sourceName}`}>
                <strong>{conflict.entry.sourceName}</strong>
                <span className="sg-workflow-import__reason">{conflict.reasons.map((reason) => REASON_LABELS[reason]).join(' · ')}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {conflicts.length > visible.length ? <p className="sg-workflow-import__more">还有 {conflicts.length - visible.length} 条冲突未列出，处理方式同上。</p> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>取消导入</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); onResolve('copy') }}>新建副本</AlertDialogAction>
          <AlertDialogAction variant="destructive" onClick={(event) => { event.preventDefault(); onResolve('overwrite') }}>覆盖现有流程</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
