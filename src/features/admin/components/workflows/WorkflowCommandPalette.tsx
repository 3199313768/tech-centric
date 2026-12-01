'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { WorkflowNodeKind } from '@/features/studio/workflows/types'

/** 命令只描述“要做什么”，执行由调用方在事件阶段完成，避免在渲染期捕获 ref。 */
export type WorkflowCommandData =
  | { kind: 'node'; nodeKind: WorkflowNodeKind; subtype: string; title: string }
  | { kind: 'template'; templateId: string }
  | { kind: 'mode'; mode: 'edit' | 'preview' | 'run' }
  | { kind: 'action'; action: 'new-flow' | 'generate' | 'fit' | 'toggle-inspector' | 'export-current' | 'export-all' | 'undo' | 'redo' }

export type WorkflowCommand = {
  id: string
  label: string
  group: string
  hint?: string
  keywords?: string
  data: WorkflowCommandData
}

interface WorkflowCommandPaletteProps {
  open: boolean
  commands: WorkflowCommand[]
  onClose: () => void
  onRun: (command: WorkflowCommand) => void
}

/** ⌘K 命令面板：搜索节点、模板和常用操作，避免在侧栏里翻找。 */
export function WorkflowCommandPalette({ open, commands, onClose, onRun }: WorkflowCommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return commands
    return commands.filter((command) => `${command.label} ${command.group} ${command.keywords ?? ''}`.toLowerCase().includes(keyword))
  }, [commands, query])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [open])

  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  if (!open) return null

  const closePalette = () => {
    setQuery('')
    setActiveIndex(0)
    onClose()
  }

  const runCommand = (command: WorkflowCommand | undefined) => {
    if (!command) return
    onRun(command)
    closePalette()
  }

  return (
    <div className="sg-workflow-command" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closePalette() }}>
      <div
        className="sg-workflow-command__panel"
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            closePalette()
            return
          }
          if (event.key === 'Tab') {
            const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('input, button')]
            if (focusable.length === 0) return
            const first = focusable[0]
            const last = focusable[focusable.length - 1]
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault()
              last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first.focus()
            }
            return
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setActiveIndex((current) => filtered.length === 0 ? 0 : (current + 1) % filtered.length)
            return
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActiveIndex((current) => filtered.length === 0 ? 0 : (current - 1 + filtered.length) % filtered.length)
            return
          }
          if (event.key === 'Enter') {
            event.preventDefault()
            runCommand(filtered[activeIndex])
          }
        }}
      >
        <div className="sg-workflow-command__search">
          <Search aria-hidden size={16} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActiveIndex(0) }}
            placeholder="搜索节点、模板或操作…"
            aria-label="搜索命令"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="sg-workflow-command__list" ref={listRef} role="listbox" aria-label="命令列表">
          {filtered.length === 0 ? <p className="sg-workflow-command__empty">没有匹配的命令，换个关键词试试。</p> : filtered.map((command, index) => {
            const previous = filtered[index - 1]
            const showGroup = !previous || previous.group !== command.group
            return (
              <div key={command.id} className="sg-workflow-command__group">
                {showGroup ? <div className="sg-workflow-command__group-title">{command.group}</div> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  data-active={index === activeIndex}
                  className="sg-workflow-command__item"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runCommand(command)}
                >
                  <span>{command.label}</span>
                  {command.hint ? <kbd>{command.hint}</kbd> : null}
                </button>
              </div>
            )
          })}
        </div>
        <div className="sg-workflow-command__footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>↵</kbd> 执行</span>
          <span><kbd>Esc</kbd> 关闭</span>
        </div>
      </div>
    </div>
  )
}
