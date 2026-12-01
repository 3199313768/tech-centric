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
import type { KbRecord } from '@/features/content/knowledge/types'

interface KnowledgeDeleteDialogProps {
  record: KbRecord | null
  isDeleting: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** 删除确认弹窗：只负责展示与确认，删除请求由页面发起。 */
export function KnowledgeDeleteDialog({ record, isDeleting, onCancel, onConfirm }: KnowledgeDeleteDialogProps) {
  return (
    <AlertDialog open={record !== null} onOpenChange={(open) => { if (!open && !isDeleting) onCancel() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认删除知识？</AlertDialogTitle>
          <AlertDialogDescription>
            {record ? `“${record.content.slice(0, 60)}”删除后无法恢复。` : '删除后无法恢复。'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isDeleting}
            onClick={(event) => {
              event.preventDefault()
              onConfirm()
            }}
          >
            {isDeleting ? '删除中' : '确认删除'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
