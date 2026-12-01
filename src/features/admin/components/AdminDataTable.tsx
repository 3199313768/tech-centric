'use client'

import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { EmptyState } from '@oxygen-design/patterns'
import { Button, Input, Pagination, Table, Tag, type TableColumn } from '@oxygen-design/ui'
import type { ResourceItem } from '@/features/content/resources/types'
import type { AgentSkill } from '@/features/portfolio/skills/queries'
import { getResourceCategoryLabel } from '@/features/content/resourceCategory'
import { useTableRegion } from './useTableRegion'

/** 后台列表统一分页大小：一屏可扫读，避免长列表把操作按钮推到首屏之外。 */
const ADMIN_TABLE_PAGE_SIZE = 10

const resourceColumns: TableColumn<ResourceItem>[] = [
  {
    key: 'name',
    dataIndex: 'name',
    title: '名称',
    render: (value, record) => (
      <span>
        {String(value)}
        {record.description ? (
          <span className="oxygen-admin-table__secondary">{record.description}</span>
        ) : null}
      </span>
    ),
  },
  {
    key: 'category',
    dataIndex: 'category',
    title: '分类',
    width: 110,
    render: (value) => getResourceCategoryLabel(String(value)),
  },
  {
    key: 'url',
    dataIndex: 'url',
    title: '链接',
    width: 96,
    render: (value, record) => (
      <Link
        className="oxygen-admin-link"
        href={String(value)}
        target="_blank"
        rel="noreferrer"
        aria-label={`打开资源：${record.name}（新窗口）`}
      >
        打开 <ExternalLink aria-hidden size={13} />
      </Link>
    ),
  },
  {
    key: 'clickCount',
    dataIndex: 'clickCount',
    title: '点击量',
    width: 88,
    align: 'right',
    render: (value) => <span className="oxygen-admin-table__number">{value == null ? '-' : String(value)}</span>,
  },
]

const skillColumns: TableColumn<AgentSkill>[] = [
  {
    key: 'name',
    dataIndex: 'name',
    title: '技能',
    width: 150,
    render: (value, record) => (
      <span>
        <span aria-hidden>{record.icon}</span> {String(value)}
      </span>
    ),
  },
  { key: 'description', dataIndex: 'description', title: '说明', ellipsis: true },
  {
    key: 'platform',
    dataIndex: 'platform',
    title: '平台',
    width: 110,
    render: (value) => value == null ? '-' : String(value),
  },
  {
    key: 'tags',
    dataIndex: 'tags',
    title: '标签',
    width: 180,
    render: (_, record) => record.tags.length > 0 ? (
      <span className="oxygen-admin-tag-list">
        {record.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
      </span>
    ) : '-',
  },
]

const resourceSearchText = (item: ResourceItem) =>
  `${item.name} ${item.description ?? ''} ${getResourceCategoryLabel(item.category)} ${(item.tags ?? []).join(' ')}`

const skillSearchText = (item: AgentSkill) =>
  `${item.name} ${item.description} ${item.platform ?? ''} ${item.tags.join(' ')}`

interface AdminTableProps<T> {
  items: T[]
  columns: TableColumn<T>[]
  entityLabel: string
  searchPlaceholder: string
  searchText: (item: T) => string
  emptyTitle: string
  emptyDescription: string
  ariaLabel: string
}

/**
 * 资源/技能共用的列表能力：搜索 + 分页 + 空结果。
 * 数据仍由页面一次传入，组件只维护“视图状态”，不复制业务数据。
 */
function AdminTable<T extends { id: string }>({
  items,
  columns,
  entityLabel,
  searchPlaceholder,
  searchText,
  emptyTitle,
  emptyDescription,
  ariaLabel,
}: AdminTableProps<T>) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const tableRef = useRef<HTMLTableElement>(null)
  const deferredQuery = useDeferredValue(query)
  const keyword = deferredQuery.trim().toLocaleLowerCase()

  const filtered = useMemo(() => {
    if (!keyword) return items
    return items.filter((item) => searchText(item).toLocaleLowerCase().includes(keyword))
  }, [items, keyword, searchText])

  const pageCount = Math.max(1, Math.ceil(filtered.length / ADMIN_TABLE_PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = filtered.slice(
    (currentPage - 1) * ADMIN_TABLE_PAGE_SIZE,
    currentPage * ADMIN_TABLE_PAGE_SIZE,
  )

  useTableRegion(tableRef, ariaLabel, filtered.length > 0)

  const clearSearch = () => {
    setQuery('')
    setPage(1)
  }

  return (
    <div className="oxygen-admin-table-stack">
      <div className="oxygen-admin-table-toolbar">
        <Input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setPage(1)
          }}
          placeholder={searchPlaceholder}
          aria-label={`搜索${entityLabel}`}
        />
        <span className="oxygen-admin-table-toolbar__count" aria-live="polite">
          {keyword ? `找到 ${filtered.length} 条` : `共 ${items.length} 条`}
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={<Button type="button" variant="secondary" onClick={clearSearch}>清除搜索</Button>}
        />
      ) : (
        <>
          <p className="oxygen-admin-table-scroll-hint">表格可左右滑动，查看完整列。</p>
          <Table
            ref={tableRef}
            className="oxygen-admin-table"
            columns={columns}
            dataSource={pageItems}
            rowKey={(record) => record.id}
            aria-label={ariaLabel}
          />
          <Pagination
            current={currentPage}
            pageSize={ADMIN_TABLE_PAGE_SIZE}
            total={filtered.length}
            onChange={(nextPage) => setPage(nextPage)}
            showTotal={(total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 条`}
            hideOnSinglePage
          />
        </>
      )}
    </div>
  )
}

export function ResourceAdminTable({ items }: { items: ResourceItem[] }) {
  return (
    <AdminTable
      items={items}
      columns={resourceColumns}
      entityLabel="资源"
      searchPlaceholder="搜索名称、分类或标签"
      searchText={resourceSearchText}
      emptyTitle="没有匹配的资源"
      emptyDescription="换个关键词，或清除搜索后再试。"
      ariaLabel="资源列表"
    />
  )
}

export function SkillAdminTable({ skills }: { skills: AgentSkill[] }) {
  return (
    <AdminTable
      items={skills}
      columns={skillColumns}
      entityLabel="技能"
      searchPlaceholder="搜索技能、平台或标签"
      searchText={skillSearchText}
      emptyTitle="没有匹配的技能"
      emptyDescription="换个关键词，或清除搜索后再试。"
      ariaLabel="技能列表"
    />
  )
}
