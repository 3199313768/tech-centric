import { evaluateWorkflowCondition } from './conditions'
import { normalizeWorkflowAiConfig } from './normalize'
import type { WorkflowDocument, WorkflowJsonValue, WorkflowNode } from './types'

export type WorkflowIssueSeverity = 'error' | 'warning'

export type WorkflowIssue = {
  id: string
  severity: WorkflowIssueSeverity
  code: string
  message: string
  nodeId?: string
  edgeId?: string
}

const SAFE_INPUT_ID = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/

function outgoingEdges(workflow: WorkflowDocument, nodeId: string) {
  return workflow.edges.filter((edge) => edge.source.nodeId === nodeId)
}

function reachableNodeIds(workflow: WorkflowDocument, entryNodeId: string): Set<string> {
  const reachable = new Set<string>([entryNodeId])
  const queue = [entryNodeId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) break
    for (const edge of workflow.edges) {
      if (edge.source.nodeId !== current || reachable.has(edge.target.nodeId)) continue
      reachable.add(edge.target.nodeId)
      queue.push(edge.target.nodeId)
    }
  }
  return reachable
}

function sampleValue(dataType: string): WorkflowJsonValue {
  if (dataType === 'number') return 0
  if (dataType === 'boolean') return false
  if (dataType === 'json') return {}
  return '示例'
}

function buildConditionSample(workflow: WorkflowDocument) {
  const inputs: Record<string, WorkflowJsonValue> = {}
  for (const port of workflow.inputs) inputs[port.id] = sampleValue(port.dataType)
  const variables: Record<string, WorkflowJsonValue> = {}
  for (const variable of workflow.variables) variables[variable.name] = sampleValue(variable.dataType)
  for (const node of workflow.nodes) {
    if (node.kind === 'ai') {
      const config = normalizeWorkflowAiConfig(node.config.ai)
      if (config) variables[config.outputVariable] = 0
      continue
    }
    if (node.kind === 'human' || (node.kind === 'control' && node.subtype === 'decision')) {
      const configured = node.config.outputVariable
      const name = typeof configured === 'string' && SAFE_INPUT_ID.test(configured.trim()) ? configured.trim() : node.id
      variables[name] = 0
    }
  }
  return { inputs, variables, nodes: {} }
}

/**
 * 运行前的静态检查。
 *
 * 只检查“能不能跑”和“值不值得跑”两类问题：
 * - error：运行一定会失败或必然阻断；
 * - warning：能跑，但结果不可信、体验不完整或容易踩坑。
 *
 * 该函数不抛异常，供画布、运行页和服务端共用。
 */
export function validateWorkflow(workflow: WorkflowDocument): WorkflowIssue[] {
  const issues: WorkflowIssue[] = []
  const push = (severity: WorkflowIssueSeverity, code: string, message: string, target?: { nodeId?: string; edgeId?: string }) => {
    const suffix = target?.nodeId ?? target?.edgeId ?? String(issues.length)
    issues.push({ id: `${code}:${suffix}`, severity, code, message, ...(target?.nodeId ? { nodeId: target.nodeId } : {}), ...(target?.edgeId ? { edgeId: target.edgeId } : {}) })
  }
  const nodeMap = new Map(workflow.nodes.map((node) => [node.id, node]))
  const entry = workflow.settings.entryNodeId ? nodeMap.get(workflow.settings.entryNodeId) ?? null : null

  if (workflow.nodes.length === 0) {
    push('error', 'empty-flow', '流程还没有节点，先添加一个「开始」节点。')
    return issues
  }
  const reachable = entry ? reachableNodeIds(workflow, entry.id) : new Set<string>()
  if (!entry) {
    push('error', 'missing-entry', '没有设置入口节点，流程无法运行。请在右侧「流程设置」里选择入口。')
  } else {
    if (entry.kind !== 'control' || entry.subtype !== 'start') {
      push('warning', 'entry-not-start', `入口「${entry.title}」不是「开始」节点，运行会直接从该节点开始。`, { nodeId: entry.id })
    }
    for (const node of workflow.nodes) {
      if (!reachable.has(node.id)) push('warning', 'unreachable', `节点「${node.title}」从入口不可达，永远不会被执行。`, { nodeId: node.id })
    }
  }

  if (!workflow.nodes.some((node) => node.kind === 'control' && node.subtype === 'end')) {
    push('warning', 'no-end', '流程没有「结束」节点，走到末端会直接判定完成。')
  }

  const outputVariables = new Map<string, WorkflowNode[]>()
  const inputIds = new Set<string>()

  for (const node of workflow.nodes) {
    // 不可达节点已经有 unreachable 提醒，不再重复报执行配置错误，避免“一个孤立节点拦住整条流程”。
    const unreachable = Boolean(entry && !reachable.has(node.id))
    if (node.execution.mode === 'disabled') {
      if (!unreachable) push('error', 'disabled', `节点「${node.title}」尚未配置或已禁用，无法运行。`, { nodeId: node.id })
      continue
    }
    if (unreachable) continue

    const outgoing = outgoingEdges(workflow, node.id)
    const isEnd = node.kind === 'control' && node.subtype === 'end'
    if (!isEnd && outgoing.length === 0) {
      push('warning', 'dead-end', `节点「${node.title}」没有下游，流程会在这里提前结束。`, { nodeId: node.id })
    }

    if (node.kind === 'control' && node.subtype === 'decision') {
      for (const port of node.outputs) {
        if (!outgoing.some((edge) => edge.source.portId === port.id)) {
          push('warning', 'missing-branch', `判断节点「${node.title}」的「${port.name}」分支还没有连线。`, { nodeId: node.id })
        }
      }
      if (node.config.decisionMode === 'auto') {
        const expression = typeof node.config.condition === 'string' ? node.config.condition.trim() : ''
        if (!expression) {
          push('error', 'auto-condition-missing', `自动判断节点「${node.title}」还没有填写条件表达式。`, { nodeId: node.id })
        } else {
          const result = evaluateWorkflowCondition(expression, buildConditionSample(workflow))
          if (!result.ok) push('warning', 'auto-condition-invalid', `自动判断节点「${node.title}」的条件无法通过静态校验：${result.error}`, { nodeId: node.id })
        }
      }
    }

    if (node.kind === 'ai') {
      if (node.execution.mode !== 'configured' || node.execution.provider !== 'ai') {
        push('error', 'ai-not-configured', `AI 节点「${node.title}」还没有启用执行，运行会在这里阻断。`, { nodeId: node.id })
        continue
      }
      const config = normalizeWorkflowAiConfig(node.config.ai)
      if (!config) {
        push('error', 'ai-config-invalid', `AI 节点「${node.title}」的 Prompt 配置无效，运行会失败。`, { nodeId: node.id })
        continue
      }
      const group = outputVariables.get(config.outputVariable) ?? []
      group.push(node)
      outputVariables.set(config.outputVariable, group)
    }

    if (node.kind === 'system') {
      push('error', 'unsupported-external', `系统节点「${node.title}」的外部执行能力还没有接入，运行会阻断。`, { nodeId: node.id })
    }

    if (node.kind === 'control' && node.subtype === 'loop') {
      push('warning', 'loop-unsupported', `循环节点「${node.title}」暂未实现循环语义，运行时会当作普通节点通过一次。`, { nodeId: node.id })
    }

    if (node.kind === 'human' || (node.kind === 'control' && node.subtype === 'decision')) {
      const responseVariable = node.config.outputVariable
      if (typeof responseVariable === 'string' && responseVariable.trim() && !SAFE_INPUT_ID.test(responseVariable.trim())) {
        push('warning', 'invalid-response-variable', `节点「${node.title}」的响应变量名「${responseVariable}」不符合引用规则，运行时会退回节点 ID。`, { nodeId: node.id })
      }
    }

    if (node.kind !== 'ai' && node.execution.mode === 'configured' && node.execution.provider && node.execution.provider !== 'ai') {
      push('warning', 'unsupported-provider', `节点「${node.title}」配置了尚未接入的 ${node.execution.provider} 执行能力。`, { nodeId: node.id })
    }
  }

  for (const [variable, nodes] of outputVariables) {
    if (nodes.length < 2) continue
    push('warning', 'duplicate-output', `多个 AI 节点都输出到变量「${variable}」（${nodes.map((node) => `「${node.title}」`).join('、')}），后执行的会覆盖先执行的。`, { nodeId: nodes[nodes.length - 1].id })
  }

  for (const input of workflow.inputs) {
    if (!SAFE_INPUT_ID.test(input.id)) {
      push('warning', 'invalid-input-id', `运行输入「${input.name}」的 ID「${input.id}」不符合模板引用规则，Prompt 中将无法引用。`)
      continue
    }
    if (inputIds.has(input.id)) push('warning', 'duplicate-input-id', `运行输入 ID「${input.id}」重复了，运行表单只会保留一个。`)
    inputIds.add(input.id)
  }

  return issues.sort((left, right) => left.severity === right.severity ? 0 : left.severity === 'error' ? -1 : 1)
}

export function getWorkflowErrors(workflow: WorkflowDocument): WorkflowIssue[] {
  return validateWorkflow(workflow).filter((issue) => issue.severity === 'error')
}
