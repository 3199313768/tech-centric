'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, useState, type DragEventHandler } from 'react'
import { AppShell, StatusMessage } from '@oxygen-design/patterns'
import { Button, ConfigProvider, Typography } from '@oxygen-design/ui'
import { BookOpen, Boxes, LayoutDashboard, Settings, Sparkles, Workflow, type LucideIcon } from 'lucide-react'
import { ADMIN_NAV_ITEMS, type AdminNavHref, type AdminNavItem } from '@/features/admin/navigation'
import { createClient } from '@/shared/supabase/client'

const ADMIN_NAV_ICONS: Record<AdminNavHref, LucideIcon> = {
  '/admin': LayoutDashboard,
  '/admin/knowledge': BookOpen,
  '/admin/resources': Boxes,
  '/admin/skills': Sparkles,
  '/admin/workflows': Workflow,
  '/admin/settings': Settings,
}

type AdminNavEntry = AdminNavItem & { icon: LucideIcon }
const ADMIN_NAV_ENTRIES: readonly AdminNavEntry[] = ADMIN_NAV_ITEMS.map((item) => ({
  ...item,
  icon: ADMIN_NAV_ICONS[item.href],
}))

const ADMIN_NAV_METADATA_KEY = 'admin_nav_order'

function restoreNavItems(initialOrder: readonly string[] | undefined): readonly AdminNavEntry[] {
  if (!initialOrder?.length) return ADMIN_NAV_ENTRIES
  const restoredItems = initialOrder
    .filter((href): href is AdminNavHref => ADMIN_NAV_ENTRIES.some((item) => item.href === href))
    .map((href) => ADMIN_NAV_ENTRIES.find((item) => item.href === href))
    .filter((item): item is AdminNavEntry => item !== undefined)
  const restoredHrefs = new Set<AdminNavHref>(restoredItems.map((item) => item.href))
  const missingItems = ADMIN_NAV_ENTRIES.filter((item) => !restoredHrefs.has(item.href))
  return restoredItems.length > 0 ? [...restoredItems, ...missingItems] : ADMIN_NAV_ENTRIES
}

function isActivePath(pathname: string, href: AdminNavHref): boolean {
  return pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`))
}

interface AdminNavLinkProps {
  item: AdminNavEntry
  active: boolean
  mobile?: boolean
  dragging?: boolean
  dragOver?: boolean
  onDragStart?: DragEventHandler<HTMLAnchorElement>
  onDragEnd?: DragEventHandler<HTMLAnchorElement>
  onDragEnter?: DragEventHandler<HTMLAnchorElement>
  onDrop?: DragEventHandler<HTMLAnchorElement>
  onMoveByKeyboard?: (direction: -1 | 1) => void
}

function AdminNavLink({
  item,
  active,
  mobile = false,
  dragging = false,
  dragOver = false,
  onDragStart,
  onDragEnd,
  onDragEnter,
  onDrop,
  onMoveByKeyboard,
}: AdminNavLinkProps) {
  const Icon = item.icon

  return (
    <Button
      asChild
      variant={active ? 'secondary' : 'ghost'}
      className="oxygen-admin-nav__link"
      data-active={active ? 'true' : undefined}
      data-dragging={dragging ? 'true' : undefined}
      data-drag-over={dragOver ? 'true' : undefined}
    >
      <Link
        href={item.href}
        data-nav-href={item.href}
        aria-current={active ? 'page' : undefined}
        aria-keyshortcuts={mobile ? undefined : 'Alt+ArrowUp Alt+ArrowDown'}
        draggable={mobile ? false : undefined}
        onDragStart={mobile ? undefined : onDragStart}
        onDragEnd={mobile ? undefined : onDragEnd}
        onDragEnter={mobile ? undefined : onDragEnter}
        onDragOver={mobile ? undefined : (event) => event.preventDefault()}
        onDrop={mobile ? undefined : onDrop}
        onKeyDown={(event) => {
          if (mobile || !event.altKey || !onMoveByKeyboard) return
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          onMoveByKeyboard(event.key === 'ArrowUp' ? -1 : 1)
        }}
        title={mobile ? undefined : '拖动调整导航顺序，或按 Alt + ↑/↓'}
      >
        <Icon aria-hidden size={17} strokeWidth={1.8} />
        <span>{item.label}</span>
      </Link>
    </Button>
  )
}

export function AdminShell({ children, initialNavOrder }: { children: React.ReactNode; initialNavOrder?: readonly string[] }) {
  const pathname = usePathname()
  const [navItems, setNavItems] = useState<readonly AdminNavEntry[]>(() => restoreNavItems(initialNavOrder))
  const [draggedHref, setDraggedHref] = useState<string | null>(null)
  const [dragOverHref, setDragOverHref] = useState<string | null>(null)
  const [navStatus, setNavStatus] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const saveRequestRef = useRef(0)

  /** 所有排序入口（拖拽 / 键盘）都走这里，保证 UI 顺序与持久化顺序只有一个来源。 */
  const persistNavOrder = (nextItems: readonly AdminNavEntry[], message: string) => {
    setNavItems(nextItems)
    setSaveError(null)
    setNavStatus(message)
    const requestId = ++saveRequestRef.current
    void createClient().auth.updateUser({ data: { [ADMIN_NAV_METADATA_KEY]: nextItems.map((item) => item.href) } }).then(({ error }) => {
      if (requestId !== saveRequestRef.current) return
      if (error) {
        setSaveError('导航顺序保存失败，请稍后重试。')
        return
      }
      setNavStatus('导航顺序已保存。')
    }).catch(() => {
      // 网络异常不会走 then 的 error 分支；兜底成可重试状态，避免未处理的 Promise rejection。
      if (requestId !== saveRequestRef.current) return
      setSaveError('导航顺序保存失败，请检查网络后重试。')
    })
  }

  const handleDrop = (targetHref: string) => {
    if (!draggedHref || draggedHref === targetHref) {
      setDraggedHref(null)
      setDragOverHref(null)
      return
    }
    const fromIndex = navItems.findIndex((item) => item.href === draggedHref)
    const toIndex = navItems.findIndex((item) => item.href === targetHref)
    setDraggedHref(null)
    setDragOverHref(null)
    if (fromIndex < 0 || toIndex < 0) return
    const nextItems = [...navItems]
    const [movedItem] = nextItems.splice(fromIndex, 1)
    nextItems.splice(toIndex, 0, movedItem)
    persistNavOrder(nextItems, `已将「${movedItem.label}」移动到第 ${toIndex + 1} 位。`)
  }

  /** 键盘替代方案：Alt + ↑/↓ 调整顺序，避免 HTML5 拖拽只能用鼠标。 */
  const moveNavItem = (href: AdminNavHref, direction: -1 | 1) => {
    const fromIndex = navItems.findIndex((item) => item.href === href)
    const toIndex = fromIndex + direction
    if (fromIndex < 0) return
    if (toIndex < 0 || toIndex >= navItems.length) {
      setNavStatus(direction < 0 ? '已经是第一位。' : '已经是最后一位。')
      return
    }
    const nextItems = [...navItems]
    const [movedItem] = nextItems.splice(fromIndex, 1)
    nextItems.splice(toIndex, 0, movedItem)
    persistNavOrder(nextItems, `已将「${movedItem.label}」移动到第 ${toIndex + 1} 位。`)
    requestAnimationFrame(() => {
      document.querySelector<HTMLAnchorElement>(`a[data-nav-href="${href}"]`)?.focus()
    })
  }

  const renderNavigation = (mobile = false) => (
    <nav className="oxygen-admin-nav" aria-label={mobile ? '移动端管理导航' : '管理端导航'} aria-describedby={mobile ? undefined : 'admin-nav-order-hint'}>
      {navItems.map((item) => (
        <AdminNavLink
          key={item.href}
          item={item}
          active={isActivePath(pathname, item.href)}
          mobile={mobile}
          dragging={draggedHref === item.href}
          dragOver={dragOverHref === item.href && draggedHref !== item.href}
          onDragStart={(event) => {
            // Firefox 只有写入 dataTransfer 才会真正开始拖拽；这里顺带声明为移动操作。
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', item.href)
            setDraggedHref(item.href)
          }}
          onDragEnd={() => { setDraggedHref(null); setDragOverHref(null) }}
          onDragEnter={() => setDragOverHref(item.href)}
          onMoveByKeyboard={(direction) => moveNavItem(item.href, direction)}
          onDrop={(event) => {
            event.preventDefault()
            handleDrop(item.href)
          }}
        />
      ))}
    </nav>
  )

  return (
    <ConfigProvider theme="light">
      <AppShell
        className="sg-admin oxygen-admin-shell"
        title="管理工作台"
        sidebar={
          <div className="oxygen-admin-sidebar">
            <Link className="oxygen-admin-brand" href="/admin">
              <span className="oxygen-admin-brand__mark" aria-hidden>
                <Image
                  src="/spirit-garden/个人信使图标-彩色.png"
                  alt=""
                  width={36}
                  height={36}
                  priority
                />
              </span>
              <span>
                <Typography.Title level={4}>SpiritGarden</Typography.Title>
                <Typography.Text type="secondary">管理工作台</Typography.Text>
              </span>
            </Link>
            {renderNavigation()}
            <p id="admin-nav-order-hint" className="sg-sr-only">拖动导航项，或按 Alt 加上下方向键调整顺序。</p>
            <p className="sg-sr-only" aria-live="polite">{navStatus}</p>
            {saveError ? (
              <StatusMessage
                title="导航顺序未保存"
                tone="error"
                action={<Button size="sm" variant="secondary" onClick={() => persistNavOrder(navItems, '正在重新保存导航顺序。')}>重试保存</Button>}
              >
                {saveError}
              </StatusMessage>
            ) : null}
            <Button asChild variant="secondary" className="oxygen-admin-sidebar__back">
              <Link href="/">返回前台</Link>
            </Button>
          </div>
        }
        mobileNavigation={
          <div className="oxygen-admin-mobile-nav">
            {renderNavigation(true)}
            <Button asChild variant="secondary">
              <Link href="/">返回前台</Link>
            </Button>
          </div>
        }
        topbarActions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/">返回前台</Link>
          </Button>
        }
      >
        {children}
      </AppShell>
    </ConfigProvider>
  )
}
