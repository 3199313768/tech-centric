'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState, PageHeader, StatusMessage } from '@oxygen-design/patterns'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Field,
  FieldControl,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  Tag,
  type TableColumn,
} from '@oxygen-design/ui'
import { createKbRecord, deleteKbRecord, updateKbRecord } from '@/features/content/knowledge/actions'
import { createClient } from '@/shared/supabase/client'
import { canStartDelete, filterKnowledgeRecords, parseKnowledgeTags, type KnowledgeFilters } from '@/features/content/knowledge/admin'
import { KB_RECORDS_PAGE_SIZE, KB_RECORD_TYPES, getKbRecordTypeLabel, isKbRecordType, type KbRecordType } from '@/features/content/knowledge/constants'
import { mapKbRecordRows } from '@/features/content/knowledge/rows'
import type { KbRecord } from '@/features/content/knowledge/types'
import { getAdminNavLabel } from '@/features/admin/navigation'
import { KnowledgeDeleteDialog } from './KnowledgeDeleteDialog'
import { KnowledgeRecordDialog, type KnowledgeDraft } from './KnowledgeRecordDialog'
import { useTableRegion } from './useTableRegion'

interface KnowledgeWorkbenchProps {
  initialRecords: KbRecord[]
  initialHasMore: boolean
  userId: string
}

const DEFAULT_TYPE: KbRecordType = KB_RECORD_TYPES[0].id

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
  /**
   * 服务端分页偏移量与“已加载条数”分开维护。
   * 本地新增/删除会改变 records.length，但服务端窗口没有移动；继续用 records.length 当 offset
   * 会跳过或重复记录。这里只在本页确实新增/删除成功后修正偏移量。
   */
  const nextOffsetRef = useRef(initialRecords.length)
  const supabase = useMemo(() => createClient(), [])
  const searchRef = useRef<HTMLInputElement>(null)

  // StrictMode 开发环境会“挂载→清理→再挂载”，setup 里必须复位，否则异步回调会一直以为已卸载。
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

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

  /** 打开/关闭表单时统一清理校验提示，避免新增、编辑、取消三个入口漏清某一个字段。 */
  const clearFormErrors = () => {
    setFormError(null)
    setContentError(null)
  }

  const updateDraft = (patch: Partial<KnowledgeDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    if (patch.content !== undefined && contentError) setContentError(null)
  }

  const openCreate = () => {
    setEditingRecord(null)
    setDraft({ type: DEFAULT_TYPE, content: '', tags: '' })
    setError(null)
    clearFormErrors()
    setIsCreating(true)
  }

  const openEdit = (record: KbRecord) => {
    setIsCreating(false)
    setEditingRecord(record)
    setDraft({ type: isKbRecordType(record.type) ? record.type : DEFAULT_TYPE, content: record.content, tags: (record.tags ?? []).join(', ') })
    setError(null)
    clearFormErrors()
  }

  const closeDialog = () => {
    if (!isSaving) {
      setIsCreating(false)
      setEditingRecord(null)
      setError(null)
      clearFormErrors()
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
    try {
      if (editingRecord) {
        const result = await updateKbRecord(editingRecord.id, input)
        if (!mountedRef.current) return
        if (result.error) {
          setFormError(result.error)
          return
        }
        setRecords((current) => current.map((record) => record.id === editingRecord.id ? { ...record, ...input } : record))
      } else {
        const result = await createKbRecord(input)
        if (!mountedRef.current) return
        if (result.error) {
          setFormError(result.error)
          return
        }
        const created = result.record
        if (created) {
          // 新记录插在列表顶部，后续服务端窗口整体后移一位。
          nextOffsetRef.current += 1
          setRecords((current) => [created, ...current])
        }
      }
      setIsCreating(false)
      setEditingRecord(null)
      clearFormErrors()
    } catch (caught) {
      // Server Action 网络失败会直接抛错；兜底成表单错误，避免按钮一直停在“保存中”。
      if (mountedRef.current) {
        setFormError(caught instanceof Error ? caught.message : '保存失败，请稍后重试。')
      }
    } finally {
      if (mountedRef.current) setIsSaving(false)
    }
  }

  /** 后台列表与首页使用同一套 50 条分页；之前只取首批数据且没有入口加载后续记录。 */
  const loadMore = async () => {
    if (loadingMoreRef.current || !hasMore) return
    loadingMoreRef.current = true
    setIsLoadingMore(true)
    setLoadMoreError(null)
    try {
      const offset = nextOffsetRef.current
      const { data, error: loadError } = await supabase
        .from('kb_records')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + KB_RECORDS_PAGE_SIZE - 1)
      if (!mountedRef.current) return
      if (loadError) {
        setLoadMoreError(loadError.message)
        return
      }
      const rows = data ?? []
      const nextRecords = mapKbRecordRows(rows)
      // 偏移量按服务端原始行数推进，坏行被丢弃时下一轮仍从正确位置继续。
      nextOffsetRef.current = offset + rows.length
      setRecords((current) => {
        const loadedIds = new Set(current.map((record) => record.id))
        return [...current, ...nextRecords.filter((record) => !loadedIds.has(record.id))]
      })
      setHasMore(rows.length === KB_RECORDS_PAGE_SIZE)
    } catch (caught) {
      if (mountedRef.current) {
        setLoadMoreError(caught instanceof Error ? caught.message : '加载更多失败，请稍后重试。')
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
    try {
      const result = await deleteKbRecord(recordId)
      if (!mountedRef.current) return
      if (result.error) {
        setError(result.error)
      } else {
        // 删除了一条已加载记录，服务端窗口起点随之前移一位。
        nextOffsetRef.current = Math.max(0, nextOffsetRef.current - 1)
        setRecords((current) => current.filter((record) => record.id !== recordId))
      }
    } catch (caught) {
      if (mountedRef.current) {
        setError(caught instanceof Error ? caught.message : '删除失败，请稍后重试。')
      }
    } finally {
      if (mountedRef.current) {
        setIsDeleting(false)
        setDeletingId(null)
      }
    }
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

      <KnowledgeRecordDialog
        open={isDialogOpen}
        editingRecord={editingRecord}
        draft={draft}
        isSaving={isSaving}
        formError={formError}
        contentError={contentError}
        onChange={updateDraft}
        onClose={closeDialog}
        onSave={handleSave}
      />

      <KnowledgeDeleteDialog
        record={deletingRecord}
        isDeleting={isDeleting}
        onCancel={() => setDeletingId(null)}
        onConfirm={() => {
          if (deletingId) void handleDelete(deletingId)
        }}
      />
    </div>
  )
}
