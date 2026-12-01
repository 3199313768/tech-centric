import type { WorkflowDocument } from './types'
import { validateWorkflow, type WorkflowIssue } from './validation'

export type WorkflowRunBlockerCode = 'empty' | 'missing-start' | 'missing-entry' | 'validation'

/** 前置条件对应的修复动作，UI 据此决定按钮文案和点击后的定位行为。 */
export type WorkflowRunBlockerAction = 'add-start' | 'open-settings' | 'open-health' | 'select-node'

export type WorkflowRunBlocker = {
  code: WorkflowRunBlockerCode
  message: string
  action: WorkflowRunBlockerAction
  /** 校验问题指向的节点；只有 select-node 动作会用到。 */
  nodeId?: string
}

export type WorkflowRunReadiness = {
  ready: boolean
  blockers: WorkflowRunBlocker[]
  issues: WorkflowIssue[]
}

/**
 * 判断流程是否满足「可以开始运行」的最小条件。
 *
 * 与 `validateWorkflow` 的区别：
 * - `validateWorkflow` 是给检查面板用的全量体检（error + warning）；
 * - 这里只回答“点击运行后会不会立刻失败”，并把每个阻塞项翻译成可操作的引导。
 *
 * 空白流程不展示“红色错误”，而是返回一条温和的初始化阻塞项；只有当用户
 * 已经放了节点、但入口或配置不完整时，才把校验错误升级成阻塞项。
 */
export function getWorkflowRunReadiness(
  workflow: WorkflowDocument,
  issues: WorkflowIssue[] = validateWorkflow(workflow),
): WorkflowRunReadiness {
  const blockers: WorkflowRunBlocker[] = []

  if (workflow.nodes.length === 0) {
    blockers.push({
      code: 'empty',
      message: '当前还是空白流程，先添加一个「开始」节点，或载入示例流程。',
      action: 'add-start',
    })
    return { ready: false, blockers, issues }
  }

  const hasStartNode = workflow.nodes.some((node) => node.kind === 'control' && node.subtype === 'start')
  const entryNode = workflow.settings.entryNodeId
    ? workflow.nodes.find((node) => node.id === workflow.settings.entryNodeId) ?? null
    : null

  // 入口是运行时的硬前提；缺失或指向已删除节点都归到这里，避免重复报错。
  if (!entryNode) {
    if (!hasStartNode) {
      blockers.push({
        code: 'missing-start',
        message: '缺少「开始」节点，流程还没有明确的入口。',
        action: 'add-start',
      })
    }
    blockers.push({
      code: 'missing-entry',
      message: '入口节点未设置：请在右侧「流程设置」里选择入口节点。',
      action: 'open-settings',
    })
  }

  for (const issue of issues) {
    if (issue.severity !== 'error') continue
    // 空白流程与入口问题已由上面的专用提示覆盖，不再重复列出。
    if (issue.code === 'empty-flow' || issue.code === 'missing-entry') continue
    blockers.push({
      code: 'validation',
      message: issue.message,
      action: issue.nodeId ? 'select-node' : 'open-health',
      ...(issue.nodeId ? { nodeId: issue.nodeId } : {}),
    })
  }

  return { ready: blockers.length === 0, blockers, issues }
}
