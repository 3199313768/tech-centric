'use client'

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldControl,
  FieldError,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@oxygen-design/ui'
import { StatusMessage } from '@oxygen-design/patterns'
import { KB_RECORD_TYPES, isKbRecordType, type KbRecordType } from '@/features/content/knowledge/constants'
import type { KbRecord } from '@/features/content/knowledge/types'

export interface KnowledgeDraft {
  type: KbRecordType
  content: string
  tags: string
}

interface KnowledgeRecordDialogProps {
  open: boolean
  editingRecord: KbRecord | null
  draft: KnowledgeDraft
  isSaving: boolean
  formError: string | null
  contentError: string | null
  onChange: (patch: Partial<KnowledgeDraft>) => void
  onClose: () => void
  onSave: () => void
}

/** 知识新增/编辑弹窗：字段、校验提示和保存按钮集中在这里，页面只负责状态与提交。 */
export function KnowledgeRecordDialog({ open, editingRecord, draft, isSaving, formError, contentError, onChange, onClose, onSave }: KnowledgeRecordDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingRecord ? '编辑知识' : '新增知识'}</DialogTitle>
          <DialogDescription>填写知识类型、内容和标签；内容为必填项。</DialogDescription>
        </DialogHeader>

        {formError ? <StatusMessage title="保存失败" tone="error">{formError}</StatusMessage> : null}

        <div className="oxygen-admin-form">
          <Field required>
            <FieldLabel>类型</FieldLabel>
            <Select
              value={draft.type}
              onValueChange={(value) => {
                if (isKbRecordType(value)) onChange({ type: value })
              }}
            >
              <SelectTrigger aria-label="知识类型">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KB_RECORD_TYPES.map((recordType) => (
                  <SelectItem key={recordType.id} value={recordType.id}>{recordType.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field required invalid={Boolean(contentError)}>
            <FieldLabel>内容</FieldLabel>
            <FieldControl>
              <Textarea
                rows={6}
                value={draft.content}
                onChange={(event) => onChange({ content: event.target.value })}
              />
            </FieldControl>
            <FieldError>{contentError}</FieldError>
          </Field>

          <Field>
            <FieldLabel>标签</FieldLabel>
            <FieldControl>
              <Input
                value={draft.tags}
                onChange={(event) => onChange({ tags: event.target.value })}
                placeholder="多个标签用逗号分隔"
              />
            </FieldControl>
          </Field>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>取消</Button>
          <Button type="button" onClick={onSave} loading={isSaving}>
            {isSaving ? '保存中' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
