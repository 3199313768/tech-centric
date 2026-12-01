'use client'

import type { WorkflowDocument } from '@/features/studio/workflows/types'
import type { WorkflowIssue } from '@/features/studio/workflows/validation'

interface WorkflowHealthProps {
  workflow: WorkflowDocument | null
  issues: WorkflowIssue[]
  readOnly: boolean
  onSelectIssue: (issue: WorkflowIssue) => void
  onAddStartNode: () => void
  onLoadExample: () => void
  onOpenGenerate: () => void
}

/**
 * 右侧常驻的流程检查面板：把“运行了才知道画错”提前到编辑阶段。
 *
 * 空白草稿不展示阻断性红错，而是给出初始化引导；只有在用户已经放入节点、
 * 但仍存在结构/配置问题时，才把校验结果按错误/提醒分级展示。
 */
export function WorkflowHealth({ workflow, issues, readOnly, onSelectIssue, onAddStartNode, onLoadExample, onOpenGenerate }: WorkflowHealthProps) {
  if (!workflow) return null

  if (workflow.nodes.length === 0) {
    return (
      <section className="sg-workflow-health sg-workflow-health--draft" aria-label="流程检查">
        <div className="sg-workflow-health__head"><strong>空白草稿</strong><span>等待第一个节点</span></div>
        <p className="sg-workflow-health__draft-text">当前还没有任何节点，不产生校验错误。可添加「开始」节点、载入一条示例流程，或让 AI 生成完整流程。</p>
        {readOnly ? (
          <p className="sg-workflow-health__draft-text">切换到「编辑」后即可添加节点或生成流程。</p>
        ) : (
          <div className="sg-workflow-health__draft-actions">
            <button type="button" className="sg-btn sg-btn--primary" onClick={onAddStartNode}>添加「开始」节点</button>
            <button type="button" className="sg-btn sg-btn--ghost" onClick={onLoadExample}>载入示例</button>
            <button type="button" className="sg-btn sg-btn--ghost" onClick={onOpenGenerate}>AI 生成</button>
          </div>
        )}
      </section>
    )
  }

  if (issues.length === 0) return null

  const errors = issues.filter((issue) => issue.severity === 'error').length
  const warnings = issues.length - errors
  const tone = errors > 0 ? 'error' : 'warn'
  const visible = issues.slice(0, 6)
  return (
    <section className={`sg-workflow-health sg-workflow-health--${tone}`} aria-label="流程检查">
      <div className="sg-workflow-health__head">
        <strong>{errors > 0 ? '流程检查' : '流程提醒'}</strong>
        <span>{errors > 0 ? `${errors} 个错误 · ${warnings} 个提醒` : `${warnings} 条提醒 · 可运行`}</span>
      </div>
      <ul className="sg-workflow-health__list">
        {visible.map((issue) => (
          <li key={issue.id}>
            <button type="button" className={`sg-workflow-health__item sg-workflow-health__item--${issue.severity}`} title="点击定位到对应节点或设置" onClick={() => onSelectIssue(issue)}>
              <span className="sg-workflow-health__dot" aria-hidden />
              <span>{issue.message}</span>
            </button>
          </li>
        ))}
      </ul>
      {issues.length > visible.length ? <p className="sg-workflow-health__more">还有 {issues.length - visible.length} 条，修复后自动更新。</p> : null}
    </section>
  )
}
