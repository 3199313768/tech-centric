'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState, PageHeader, StatusMessage } from '@oxygen-design/patterns'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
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
  Table,
  Tag,
  Textarea,
  type TableColumn,
} from '@oxygen-design/ui'
import { createKbRecord, deleteKbRecord, updateKbRecord } from '@/lib/knowledge/actions'
import { createClient } from '@/lib/supabase/client'
import { canStartDelete, filterKnowledgeRecords, parseKnowledgeTags, type KnowledgeFilters } from '@/lib/knowledge/admin'
import { KB_RECORDS_PAGE_SIZE, KB_RECORD_TYPES, getKbRecordTypeLabel, isKbRecordType, type KbRecordType } from '@/lib/knowledge/constants'
import type { KbRecord } from '@/lib/knowledge/types'
import { getAdminNavLabel } from '@/lib/admin/navigation'
import { useTableRegion } from './useTableRegion'

interface KnowledgeWorkbenchProps {
  initialRecords: KbRecord[]
  initialHasMore: boolean
  userId: string
}

interface KnowledgeDraft {
  type: KbRecordType
  content: string
  tags: string
}

const DEFAULT_TYPE = 'text'

export function KnowledgeWorkbench({ initialRecords, initialHasMore, userId }: KnowledgeWorkbenchProps) {
  const [records, setRecords] = useState(initialRecords)
  const [hasMore, setHasMore] = useState(initialHasMore)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const [filters, setFilters] = useState<KnowledgeFilters>({ keyword: '', type: '', tag: '' })
  const [draft, setDraft] = useState<KnowledgeDraft>({ type: DEFAULT_TYPE, content: '', tags: '' })
  const [editingRecord, setEditingRecord] = useState<KbRecord | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [contentError, setContentError] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const loadingMoreRef = useRef(false)
  const supabase = useMemo(() => createClient(), [])
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => { mountedRef.current = false }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const typing = target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape' && !isSaving && !isDeleting) {
        setIsCreating(false)
        setEditingRecord(null)
        setDeletingId(null)
        setError(null)
        setFormError(null)
        setContentError(null)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isDeleting, isSaving])

  const tags = useMemo(() => Array.from(new Set(records.flatMap((record) => record.tags ?? []))).sort(), [records])
  // 标签被编辑/删除后，旧筛选值会落空；用派生值回落到“全部”，不额外制造一份筛选状态。
  const activeTag = filters.tag && tags.includes(filters.tag) ? filters.tag : ''
  const activeType = KB_RECORD_TYPES.some((recordType) => recordType.id === filters.type) ? filters.type : ''
  const visibleRecords = useMemo(
    () => filterKnowledgeRecords(records, { ...filters, type: activeType, tag: activeTag }),
    [records, filters, activeTag, activeType],
  )
  const deletingRecord = deletingId ? records.find((record) => record.id === deletingId) ?? null : null
  const isDialogOpen = isCreating || editingRecord !== null
  const tableRef = useRef<HTMLTableElement>(null)
  useTableRegion(tableRef, '知识记录列表', visibleRecords.length > 0)

  const openCreate = () => {
    setEditingRecord(null)
    setDraft({ type: DEFAULT_TYPE, content: '', tags: '' })
    setError(null)
    setFormError(null)
    setContentError(null)
    setIsCreating(true)
  }

  const openEdit = (record: KbRecord) => {
    setIsCreating(false)
    setEditingRecord(record)
    setDraft({ type: isKbRecordType(record.type) ? record.type : DEFAULT_TYPE, content: record.content, tags: (record.tags ?? []).join(', ') })
    setError(null)
    setFormError(null)
    setContentError(null)
  }

  const closeDialog = () => {
    if (!isSaving) {
      setIsCreating(false)
      setEditingRecord(null)
      setError(null)
      setFormError(null)
      setContentError(null)
    }
  }

  const handleSave = async () => {
    if (isSaving) return
    const content = draft.content.trim()
    if (!content) {
      setContentError('内容不能为空')
      return
    }
    setContentError(null)
    setFormError(null)
    setIsSaving(true)
    const input = { type: draft.type, content, tags: parseKnowledgeTags(draft.tags) }
    if (editingRecord) {
      const result = await updateKbRecord(editingRecord.id, input)
      if (!mountedRef.current) return
      if (result.error) {
        setFormError(result.error)
        setIsSaving(false)
        return
      }
      setRecords((current) => current.map((record) => record.id === editingRecord.id ? { ...record, ...input } : record))
    } else {
      const result = await createKbRecord(input)
      if (!mountedRef.current) return
      if (result.error) {
        setFormError(result.error)
        setIsSaving(false)
        return
      }
      if (result.record) setRecords((current) => [result.record as KbRecord, ...current])
    }
    setIsSaving(false)
    setIsCreating(false)
    setEditingRecord(null)
    setFormError(null)
    setContentError(null)
  }

  /** 后台列表与首页使用同一套 50 条分页；之前只取首批数据且没有入口加载后续记录。 */
  const loadMore = async () => {
    if (loadingMoreRef.current || !hasMore) return
    loadingMoreRef.current = true
    setIsLoadingMore(true)
    setLoadMoreError(null)
    try {
      const { data, error: loadError } = await supabase
        .from('kb_records')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(records.length, records.length + KB_RECORDS_PAGE_SIZE - 1)
      if (!mountedRef.current) return
      if (loadError) {
        setLoadMoreError(loadError.message)
        return
      }
      const nextRecords = (data ?? []) as KbRecord[]
      setRecords((current) => {
        const loadedIds = new Set(current.map((record) => record.id))
        return [...current, ...nextRecords.filter((record) => !loadedIds.has(record.id))]
      })
      setHasMore(nextRecords.length === KB_RECORDS_PAGE_SIZE)
    } catch (error) {
      if (mountedRef.current) {
        setLoadMoreError(error instanceof Error ? error.message : '加载更多失败，请稍后重试。')
      }
    } finally {
      loadingMoreRef.current = false
      if (mountedRef.current) setIsLoadingMore(false)
    }
  }

  const handleDelete = async (recordId: string) => {
    if (isDeleting || !canStartDelete(deletingId, recordId)) return
    setIsDeleting(true)
    setError(null)
    const result = await deleteKbRecord(recordId)
    if (!mountedRef.current) return
    if (result.error) {
      setError(result.error)
    } else {
      setRecords((current) => current.filter((record) => record.id !== recordId))
    }
    setIsDeleting(false)
    setDeletingId(null)
  }

  const columns: TableColumn<KbRecord>[] = [
    {
      key: 'type',
      dataIndex: 'type',
      title: '类型',
      width: 88,
      render: (value) => <Badge variant="secondary">{getKbRecordTypeLabel(String(value))}</Badge>,
    },
    {
      key: 'content',
      dataIndex: 'content',
      title: '内容',
      ellipsis: true,
      render: (value) => <span title={String(value)}>{String(value)}</span>,
    },
    {
      key: 'tags',
      dataIndex: 'tags',
      title: '标签',
      width: 150,
      render: (_, record) => record.tags?.length ? (
        <span className="oxygen-admin-tag-list">
          {record.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
        </span>
      ) : '-',
    },
    {
      key: 'created_at',
      dataIndex: 'created_at',
      title: '创建时间',
      width: 128,
      render: (value) => <time dateTime={String(value)}>{new Date(String(value)).toLocaleDateString('zh-CN')}</time>,
    },
    {
      key: 'actions',
      title: '操作',
      width: 132,
      render: (_, record) => (
        <div className="oxygen-admin-row-actions">
          <Button type="button" variant="link" size="sm" onClick={() => openEdit(record)}>编辑</Button>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="oxygen-admin-action--danger"
            onClick={() => {
              setError(null)
              setDeletingId(record.id)
            }}
          >
            删除
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="oxygen-admin-page">
      <PageHeader
        title={getAdminNavLabel('/admin/knowledge')}
        description="筛选、整理和维护站内知识记录。"
        actions={<Button onClick={openCreate}>新增知识</Button>}
      />

      <Card>
        <CardContent>
          <div className="oxygen-admin-toolbar">
            <Field className="oxygen-admin-toolbar__search">
              <FieldLabel>搜索知识内容</FieldLabel>
              <FieldControl>
                <Input
                  ref={searchRef}
                  value={filters.keyword}
                  onChange={(event) => setFilters({ ...filters, keyword: event.target.value })}
                  placeholder="输入关键词"
                />
              </FieldControl>
            </Field>

            <Field>
              <FieldLabel>类型</FieldLabel>
              <Select
                value={activeType || 'all'}
                onValueChange={(value) => setFilters({ ...filters, type: value === 'all' ? '' : value })}
              >
                <SelectTrigger aria-label="按类型筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部类型</SelectItem>
                  {KB_RECORD_TYPES.map((recordType) => (
                    <SelectItem key={recordType.id} value={recordType.id}>{recordType.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>标签</FieldLabel>
              <Select
                value={activeTag || 'all'}
                onValueChange={(value) => setFilters({ ...filters, tag: value === 'all' ? '' : value })}
              >
                <SelectTrigger aria-label="按标签筛选">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部标签</SelectItem>
                  {tags.map((tag) => <SelectItem key={tag} value={tag}>{tag}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
        </CardContent>
      </Card>

      {error && !isDialogOpen && deletingId === null ? (
        <StatusMessage title="操作失败" tone="error">{error}</StatusMessage>
      ) : null}

      {visibleRecords.length === 0 ? (
        <Card>
          <EmptyState
            title={records.length === 0 ? '还没有知识记录' : hasMore ? '已加载记录中没有匹配项' : '没有符合条件的记录'}
            description={
              records.length === 0
                ? '使用“新增知识”创建第一条记录。'
                : hasMore
                  ? `搜索与筛选只作用于已加载的 ${records.length} 条记录；可以继续加载更多后再试。`
                  : '调整搜索关键词或筛选项后再试。'
            }
            action={
              records.length === 0 ? (
                <Button type="button" onClick={openCreate}>新增知识</Button>
              ) : hasMore ? (
                <Button type="button" variant="secondary" onClick={() => void loadMore()} loading={isLoadingMore}>
                  加载更多记录
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <p className="oxygen-admin-table-scroll-hint">表格可左右滑动，查看完整列。</p>
          <Table
            ref={tableRef}
            className="oxygen-admin-table"
            columns={columns}
            dataSource={visibleRecords}
            rowKey="id"
            aria-label="知识记录列表"
            emptyText={records.length === 0 ? '还没有知识记录。' : '没有符合条件的记录。'}
          />
        </>
      )}

      {records.length > 0 ? (
        <div className="oxygen-admin-table-footer">
          <span className="oxygen-admin-table-footer__count" aria-live="polite">
            已加载 {records.length} 条{hasMore ? '，还有更多' : '，已全部加载'}
            {hasMore ? '（搜索仅覆盖已加载记录）' : ''}
          </span>
          {hasMore ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => void loadMore()} loading={isLoadingMore}>
              加载更多
            </Button>
          ) : null}
        </div>
      ) : null}

      {loadMoreError ? (
        <StatusMessage
          title="加载更多失败"
          tone="error"
          action={<Button type="button" variant="secondary" size="sm" onClick={() => void loadMore()}>重试</Button>}
        >
          {loadMoreError}
        </StatusMessage>
      ) : null}

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) closeDialog() }}>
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
                  if (isKbRecordType(value)) setDraft({ ...draft, type: value })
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
                  onChange={(event) => {
                    setDraft({ ...draft, content: event.target.value })
                    if (contentError) setContentError(null)
                  }}
                />
              </FieldControl>
              <FieldError>{contentError}</FieldError>
            </Field>

            <Field>
              <FieldLabel>标签</FieldLabel>
              <FieldControl>
                <Input
                  value={draft.tags}
                  onChange={(event) => setDraft({ ...draft, tags: event.target.value })}
                  placeholder="多个标签用逗号分隔"
                />
              </FieldControl>
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={closeDialog} disabled={isSaving}>取消</Button>
            <Button type="button" onClick={handleSave} loading={isSaving}>
              {isSaving ? '保存中' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deletingId !== null} onOpenChange={(open) => { if (!open && !isDeleting) setDeletingId(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除知识？</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingRecord ? `“${deletingRecord.content.slice(0, 60)}”删除后无法恢复。` : '删除后无法恢复。'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault()
                if (deletingId) void handleDelete(deletingId)
              }}
            >
              {isDeleting ? '删除中' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
