'use client'

import type { WorkflowIssue } from '@/features/studio/workflows/validation'

interface WorkflowHealthProps {
  issues: WorkflowIssue[]
  onSelectIssue: (issue: WorkflowIssue) => void
}

/** 右侧常驻的流程检查面板：把“运行了才知道画错”提前到编辑阶段。 */
export function WorkflowHealth({ issues, onSelectIssue }: WorkflowHealthProps) {
  if (issues.length === 0) return null

  const errors = issues.filter((issue) => issue.severity === 'error').length
  const visible = issues.slice(0, 6)
  return (
    <section className="sg-workflow-health" aria-label="流程检查">
      <div className="sg-workflow-health__head"><strong>流程检查</strong><span>{errors} 个错误 · {issues.length - errors} 个提醒</span></div>
      <ul className="sg-workflow-health__list">
        {visible.map((issue) => (
          <li key={issue.id}>
            <button type="button" className={`sg-workflow-health__item sg-workflow-health__item--${issue.severity}`} onClick={() => onSelectIssue(issue)}>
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
