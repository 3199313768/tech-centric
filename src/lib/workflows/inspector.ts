import { normalizeWorkflowAiConfig } from './normalize'
import type { WorkflowDocument, WorkflowNode, WorkflowPort } from './types'

export const SAFE_VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/

/** 沿入边反向遍历，找出当前节点之前会执行到的节点，用于提示可用变量。 */
export function upstreamNodeIds(workflow: WorkflowDocument, nodeId: string): Set<string> {
  const incoming = new Map<string, string[]>()
  for (const edge of workflow.edges) {
    const sources = incoming.get(edge.target.nodeId) ?? []
    sources.push(edge.source.nodeId)
    incoming.set(edge.target.nodeId, sources)
  }
  const seen = new Set<string>([nodeId])
  const queue = [nodeId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) break
    for (const source of incoming.get(current) ?? []) {
      if (seen.has(source)) continue
      seen.add(source)
      queue.push(source)
    }
  }
  return seen
}

export type VariableHint = { token: string; label: string }

export function collectVariableHints(workflow: WorkflowDocument, node: WorkflowNode): VariableHint[] {
  const upstream = upstreamNodeIds(workflow, node.id)
  const hints: VariableHint[] = [
    ...workflow.inputs.map((port) => ({ token: `{{inputs.${port.id}}}`, label: `运行输入 · ${port.name}` })),
    ...workflow.variables.map((variable) => ({ token: `{{variables.${variable.name}}}`, label: `流程变量 · ${variable.name}` })),
  ]
  for (const candidate of workflow.nodes) {
    if (candidate.id === node.id || !upstream.has(candidate.id)) continue
    if (candidate.kind === 'ai') {
      const config = normalizeWorkflowAiConfig(candidate.config.ai)
      if (config) hints.push({ token: `{{variables.${config.outputVariable}}}`, label: `上游「${candidate.title}」输出` })
      continue
    }
    if (candidate.kind === 'human' || (candidate.kind === 'control' && candidate.subtype === 'decision')) {
      const configured = candidate.config.outputVariable
      const variableName = typeof configured === 'string' && SAFE_VARIABLE_NAME.test(configured.trim()) ? configured.trim() : candidate.id
      hints.push({ token: `{{variables.${variableName}}}`, label: `上游「${candidate.title}」响应` })
    }
  }
  const seen = new Set<string>()
  return hints.filter((hint) => {
    if (seen.has(hint.token)) return false
    seen.add(hint.token)
    return true
  })
}

export function findUnknownTokens(template: string, allowed: Set<string>): string[] {
  const unknown = new Set<string>()
  for (const match of template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const token = match[1].trim()
    if (token && !allowed.has(token)) unknown.add(token)
  }
  return [...unknown]
}

/** 把输入框里的数字收敛到允许区间；非法输入回退到旧值，避免写进流程配置。 */
export function clampNumber(value: string, min: number, max: number, fallback: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

/** 生成不会冲突的输入字段 ID；ID 会作为 `{{inputs.ID}}` 的引用名。 */
export function nextInputId(inputs: WorkflowPort[]): string {
  let index = inputs.length + 1
  while (inputs.some((port) => port.id === `input_${index}`)) index += 1
  return `input_${index}`
}
