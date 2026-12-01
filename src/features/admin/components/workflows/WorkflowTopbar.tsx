'use client'

import { Command, Eye, PanelRight, Pencil, Play } from 'lucide-react'
import type { WorkbenchMode } from './useWorkflowShortcuts'

interface WorkflowTopbarProps {
  name: string
  saveLabel: string
  saveError: Error | null
  notice: string | null
  issueCount: number
  errorCount: number
  draft: boolean
  mode: WorkbenchMode
  inspectorOpen: boolean
  onRetrySave: () => void
  onChangeMode: (mode: WorkbenchMode) => void
  onOpenHealth: () => void
  onTogglePalette: () => void
  onToggleInspector: () => void
}

/** 工作台顶栏：标题、保存态、模式切换和命令/属性面板入口。 */
export function WorkflowTopbar({ name, saveLabel, saveError, notice, issueCount, errorCount, draft, mode, inspectorOpen, onRetrySave, onChangeMode, onOpenHealth, onTogglePalette, onToggleInspector }: WorkflowTopbarProps) {
  return (
    <header className="sg-workflow-topbar">
      <div className="sg-workflow-topbar__identity">
        <span className="sg-workflow-eyebrow">流程工作台</span>
        <div className="sg-workflow-topbar__title-row">
          <h1>{name}</h1>
          <div className="sg-workflow-statusbar">
            {saveError ? (
              <button type="button" className="sg-workflow-status sg-workflow-status--error" role="status" onClick={onRetrySave}>{saveLabel}</button>
            ) : (
              <span className="sg-workflow-status" role="status" title={saveLabel}>{saveLabel}</span>
            )}
            {notice ? <span className="sg-workflow-notice" aria-live="polite" title={notice}>{notice}</span> : null}
          </div>
        </div>
      </div>
      <div className="sg-workflow-topbar__actions">
        {draft ? (
          <button
            type="button"
            className="sg-workflow-health-pill sg-workflow-health-pill--draft"
            onClick={onOpenHealth}
            title="查看空白草稿的初始化引导"
          >
            空白草稿 · 待初始化
          </button>
        ) : issueCount > 0 ? (
          <button
            type="button"
            className={`sg-workflow-health-pill${errorCount > 0 ? ' sg-workflow-health-pill--error' : ''}`}
            onClick={onOpenHealth}
            title="查看流程检查"
          >
            {errorCount} 错误 · {issueCount - errorCount} 提醒
          </button>
        ) : <span className="sg-workflow-health-pill sg-workflow-health-pill--ok">检查通过</span>}
        <div className="sg-workflow-mode-switch" role="group" aria-label="工作模式">
          <button type="button" aria-pressed={mode === 'edit'} onClick={() => onChangeMode('edit')}><Pencil aria-hidden size={14} />编辑</button>
          <button type="button" aria-pressed={mode === 'preview'} onClick={() => onChangeMode('preview')}><Eye aria-hidden size={14} />预览</button>
        </div>
        <button type="button" className="sg-workflow-run-cta" aria-pressed={mode === 'run'} onClick={() => onChangeMode('run')}><Play aria-hidden size={14} />运行</button>
        <button type="button" className="sg-workflow-topbar__icon" aria-label="打开命令面板" title="命令面板（⌘K）" onClick={onTogglePalette}><Command aria-hidden size={15} /><span>⌘K</span></button>
        <button type="button" className="sg-workflow-topbar__icon" aria-label={inspectorOpen ? '收起属性面板' : '展开属性面板'} aria-expanded={inspectorOpen} title={inspectorOpen ? '收起属性面板' : '展开属性面板'} onClick={onToggleInspector}><PanelRight aria-hidden size={16} /></button>
      </div>
    </header>
  )
}
