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
import type { WorkflowDocument } from '@/features/studio/workflows/types'

interface WorkflowDeleteDialogProps {
  workflow: WorkflowDocument | null
  onCancel: () => void
  onConfirm: () => void
}

/** 删除流程确认框；删除动作由 Workbench 负责中止运行与落库。 */
export function WorkflowDeleteDialog({ workflow, onCancel, onConfirm }: WorkflowDeleteDialogProps) {
  return (
    <AlertDialog open={workflow !== null} onOpenChange={(open) => { if (!open) onCancel() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认删除流程？</AlertDialogTitle>
          <AlertDialogDescription>
            {workflow
              ? `「${workflow.name}」包含 ${workflow.nodes.length} 个节点，删除后可用工具栏「撤销」恢复。`
              : '删除后可用工具栏「撤销」恢复。'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={(event) => { event.preventDefault(); onConfirm() }}>
            确认删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
