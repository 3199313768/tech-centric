'use client'

import { Copy, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { WORKFLOW_NODE_GROUPS } from '@/features/studio/workflows/catalog'
import { WORKFLOW_TEMPLATES } from '@/features/studio/workflows/library'
import type { WorkflowDocument, WorkflowNodeKind } from '@/features/studio/workflows/types'

export type WorkflowRailTab = 'flows' | 'nodes' | 'templates'

const RAIL_TABS = ['flows', 'nodes', 'templates'] as const

interface WorkflowSidebarProps {
  workflows: WorkflowDocument[]
  activeWorkflowId: string | null
  readOnly: boolean
  tab: WorkflowRailTab
  onTabChange: (tab: WorkflowRailTab) => void
  onSelectWorkflow: (workflowId: string) => void
  onCreateWorkflow: () => void
  onCreateTemplate: (templateId: string) => void
  onImportWorkflow: (file: File) => void
  onExportWorkflow: () => void
  onExportAllWorkflows: () => void
  onRenameWorkflow: (workflowId: string, name: string) => void
  onDuplicateWorkflow: (workflowId: string) => void
  onDeleteWorkflow: (workflowId: string) => void
  onAddNode: (kind: WorkflowNodeKind, subtype: string, title: string) => void
  onOpenPalette: () => void
  onOpenGenerate: () => void
}

export function WorkflowSidebar({
  workflows,
  activeWorkflowId,
  readOnly,
  tab,
  onTabChange,
  onSelectWorkflow,
  onCreateWorkflow,
  onCreateTemplate,
  onImportWorkflow,
  onExportWorkflow,
  onExportAllWorkflows,
  onRenameWorkflow,
  onDuplicateWorkflow,
  onDeleteWorkflow,
  onAddNode,
  onOpenPalette,
  onOpenGenerate,
}: WorkflowSidebarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [nodeQuery, setNodeQuery] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  /** 防止 Enter / Esc 提交后，随后的 blur 又把同一次重命名执行一遍。 */
  const renameSettledRef = useRef(false)

  /** WAI-ARIA tabs 键盘约定：左右方向键切换，Home/End 跳到首尾。 */
  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? RAIL_TABS.length - 1
        : event.key === 'ArrowRight'
          ? (index + 1) % RAIL_TABS.length
          : (index - 1 + RAIL_TABS.length) % RAIL_TABS.length
    onTabChange(RAIL_TABS[nextIndex])
    const tablist = event.currentTarget.closest('[role="tablist"]')
    tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus()
  }

  const beginRename = (workflow: WorkflowDocument) => {
    if (readOnly) return
    renameSettledRef.current = false
    setRenamingId(workflow.id)
    setRenameValue(workflow.name)
  }

  /** 回车或失焦提交；空名称视为取消，避免把流程改成空白。 */
  const finishRename = () => {
    if (renameSettledRef.current) return
    renameSettledRef.current = true
    const nextName = renameValue.trim()
    if (renamingId && nextName) onRenameWorkflow(renamingId, nextName)
    setRenamingId(null)
    setRenameValue('')
  }

  /** Esc 只退出编辑，不写回；随后的 blur 会被 renameSettledRef 拦掉。 */
  const cancelRename = () => {
    if (renameSettledRef.current) return
    renameSettledRef.current = true
    setRenamingId(null)
    setRenameValue('')
  }

  const filteredGroups = useMemo(() => {
    const keyword = nodeQuery.trim().toLowerCase()
    if (!keyword) return WORKFLOW_NODE_GROUPS
    return WORKFLOW_NODE_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => `${item.label} ${item.keywords ?? ''}`.toLowerCase().includes(keyword)),
    })).filter((group) => group.items.length > 0)
  }, [nodeQuery])

  return (
    <aside className="sg-workflow-sidebar" aria-label="流程和节点">
      <div className="sg-workflow-rail-tabs" role="tablist" aria-label="侧栏" aria-orientation="horizontal">
        {RAIL_TABS.map((item, index) => (
          <button
            key={item}
            id={`workflow-rail-tab-${item}`}
            type="button"
            role="tab"
            aria-selected={tab === item}
            tabIndex={tab === item ? 0 : -1}
            className={`sg-workflow-rail-tabs__item${tab === item ? ' sg-workflow-rail-tabs__item--active' : ''}`}
            onClick={() => onTabChange(item)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {item === 'flows' ? `流程 ${workflows.length}` : item === 'nodes' ? '节点' : '模板'}
          </button>
        ))}
      </div>

      {tab === 'flows' ? (
        <div className="sg-workflow-rail-panel" id="workflow-rail-panel-flows" role="tabpanel" aria-labelledby="workflow-rail-tab-flows">
          <div className="sg-workflow-rail-heading">
            <h2>我的流程</h2>
            <button type="button" className="sg-icon-btn" aria-label="新建空白流程" title="新建空白流程" disabled={readOnly} onClick={onCreateWorkflow}><Plus aria-hidden size={16} /></button>
          </div>
          <div className="sg-workflow-list">
            {workflows.map((workflow) => (
              <div key={workflow.id} className={`sg-workflow-list__item${activeWorkflowId === workflow.id ? ' sg-workflow-list__item--active' : ''}`}>
                {renamingId === workflow.id ? (
                  <input
                    autoFocus
                    className="sg-workflow-list__rename"
                    value={renameValue}
                    aria-label="流程名称"
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => setRenameValue(event.target.value)}
                    onBlur={finishRename}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { event.preventDefault(); finishRename() }
                      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelRename() }
                    }}
                  />
                ) : (
                  <button type="button" className="sg-workflow-list__select" title={workflow.name} onClick={() => onSelectWorkflow(workflow.id)} aria-current={activeWorkflowId === workflow.id ? 'page' : undefined}>{workflow.name}</button>
                )}
                {renamingId === workflow.id ? null : (
                  <span className="sg-workflow-list__actions">
                    <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label={`重命名流程：${workflow.name}`} title="重命名流程（Enter 确认 / Esc 取消）" disabled={readOnly} onClick={() => beginRename(workflow)}><Pencil aria-hidden size={12} /></button>
                    <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label={`复制流程：${workflow.name}`} title="复制流程" disabled={readOnly} onClick={() => onDuplicateWorkflow(workflow.id)}><Copy aria-hidden size={13} /></button>
                    <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label={`删除流程：${workflow.name}`} title="删除流程" disabled={readOnly} onClick={() => onDeleteWorkflow(workflow.id)}><Trash2 aria-hidden size={13} /></button>
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="sg-workflow-rail-section sg-workflow-rail-section--transfer">
            <h3>导入 / 导出</h3>
            <div className="sg-workflow-transfer">
              <button type="button" className="sg-btn sg-btn--ghost" title="导出当前流程" aria-label="导出当前流程" onClick={onExportWorkflow} disabled={!activeWorkflowId}>导出当前</button>
              <button type="button" className="sg-btn sg-btn--ghost" title="导出全部流程" aria-label="导出全部流程" onClick={onExportAllWorkflows} disabled={workflows.length === 0}>导出全部</button>
              <button type="button" className="sg-btn sg-btn--ghost" title="导入流程 JSON" aria-label="导入流程 JSON" onClick={() => fileInputRef.current?.click()} disabled={readOnly}>导入 JSON</button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="sg-workflow-file-input"
                aria-label="选择要导入的流程 JSON 文件"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) onImportWorkflow(file)
                  event.target.value = ''
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'nodes' ? (
        <div className="sg-workflow-rail-panel" id="workflow-rail-panel-nodes" role="tabpanel" aria-labelledby="workflow-rail-tab-nodes">
          <div className="sg-workflow-rail-heading"><h2>节点</h2><span>{readOnly ? '只读模式' : '点击或拖入画布'}</span></div>
          <button type="button" className="sg-workflow-rail-command" onClick={onOpenPalette}><Search aria-hidden size={14} /><span>搜索节点</span><kbd>⌘K</kbd></button>
          <label className="sg-workflow-node-search"><span className="sg-sr-only">筛选节点</span><input className="sg-form-input" value={nodeQuery} onChange={(event) => setNodeQuery(event.target.value)} placeholder="筛选节点，例如：AI / 判断" /></label>
          {filteredGroups.length === 0 ? <p className="sg-workflow-sidebar__note">没有匹配的节点。</p> : null}
          {filteredGroups.map((group) => (
            <div className="sg-workflow-node-group" key={group.label}>
              <h3>{group.label}</h3>
              <div className="sg-workflow-node-palette">
                {group.items.map((item) => (
                  <button
                    type="button"
                    draggable={!readOnly && !item.unavailable}
                    className={`sg-workflow-node-palette__item${item.unavailable ? ' sg-workflow-node-palette__item--unavailable' : ''}`}
                    key={`${item.kind}-${item.subtype}`}
                    disabled={readOnly || item.unavailable}
                    title={item.unavailable ? '外部执行能力尚未接入，暂不可添加' : undefined}
                    onClick={() => { if (!item.unavailable) onAddNode(item.kind, item.subtype, item.label) }}
                    onDragStart={(event) => { if (!item.unavailable) event.dataTransfer.setData('application/x-workflow-node', JSON.stringify(item)) }}
                  >
                    <span aria-hidden className={`sg-workflow-node-palette__dot sg-workflow-node-palette__dot--${item.kind}`} />
                    <span>{item.label}</span>
                    {item.unavailable ? <em>未接入</em> : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="sg-workflow-sidebar__note">标「未接入」的节点暂不能执行，后续版本开放。</p>
        </div>
      ) : null}

      {tab === 'templates' ? (
        <div className="sg-workflow-rail-panel" id="workflow-rail-panel-templates" role="tabpanel" aria-labelledby="workflow-rail-tab-templates">
          <div className="sg-workflow-rail-heading"><h2>从模板开始</h2><span>{WORKFLOW_TEMPLATES.length} 条</span></div>
          <div className="sg-workflow-templates__list">
            <button type="button" className="sg-workflow-template sg-workflow-template--ai" disabled={readOnly} onClick={onOpenGenerate}>
              <span className="sg-workflow-template__category">AI</span>
              <strong>用一句话生成流程</strong>
              <span className="sg-workflow-template__desc">描述你要做什么，AI 会画出完整可执行流程。</span>
            </button>
            {WORKFLOW_TEMPLATES.map((template) => (
              <button type="button" className="sg-workflow-template" key={template.id} disabled={readOnly} onClick={() => onCreateTemplate(template.id)}>
                <span className="sg-workflow-template__category">{template.category}</span>
                <strong>{template.name}</strong>
                <span className="sg-workflow-template__desc">{template.description}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </aside>
  )
}
