import { evaluateWorkflowCondition } from './conditions'
import type {
  WorkflowDocument,
  WorkflowEdge,
  WorkflowNode,
  WorkflowRun,
  WorkflowRunHistoryItem,
  WorkflowValue,
  WorkflowValueMap,
  WorkflowWaitingState,
} from './types'

const DEFAULT_MAX_STEPS = 100
const SAFE_VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/

export type WorkflowAsyncExecutionInput = {
  workflow: WorkflowDocument
  run: WorkflowRun
  node: WorkflowNode
  attempt: number
  signal?: AbortSignal
}

export type WorkflowAsyncExecutionResult =
  | { ok: true; output: WorkflowValue; variables: WorkflowValueMap; usage?: { inputChars: number; outputChars: number } }
  | { ok: false; error: string; retryable: boolean }

export type WorkflowAsyncExecutor = (input: WorkflowAsyncExecutionInput) => Promise<WorkflowAsyncExecutionResult>

export type WorkflowAsyncStatus = 'executing' | 'retrying'

function now(): string {
  return new Date().toISOString()
}

function createRunId(): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  return uuid ? `run-${uuid}` : `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function withTimestamp(run: WorkflowRun, patch: Partial<WorkflowRun>): WorkflowRun {
  return { ...run, ...patch, updatedAt: now() }
}

function failRun(run: WorkflowRun, error: string): WorkflowRun {
  return withTimestamp(run, { status: 'failed', waiting: null, nextPortId: null, error })
}

function getNode(workflow: WorkflowDocument, nodeId: string | null): WorkflowNode | null {
  return nodeId ? workflow.nodes.find((node) => node.id === nodeId) ?? null : null
}

function getOutgoingEdge(workflow: WorkflowDocument, nodeId: string, portId: string): WorkflowEdge | null {
  return workflow.edges.find((edge) => edge.source.nodeId === nodeId && edge.source.portId === portId) ?? null
}

function parseSelectOptions(node: WorkflowNode): Array<{ value: string; label: string }> {
  if (typeof node.config.options !== 'string') return []
  return node.config.options.split(/[,\n]/).map((item) => item.trim()).filter(Boolean).map((item) => ({ value: item, label: item }))
}

function isAutoDecision(node: WorkflowNode): boolean {
  return node.kind === 'control' && node.subtype === 'decision' && node.config.decisionMode === 'auto'
}

type AutoDecisionResult = { ok: true; portId: 'yes' | 'no' } | { ok: false; error: string }

/** 自动判断：用 conditions 表达式决定走 yes 还是 no；表达式出错时给可定位的提示。 */
function resolveAutoDecision(node: WorkflowNode, run: WorkflowRun): AutoDecisionResult | null {
  if (!isAutoDecision(node)) return null
  const expression = typeof node.config.condition === 'string' ? node.config.condition : ''
  const result = evaluateWorkflowCondition(expression, { inputs: run.inputs, variables: run.variables, nodes: {} })
  if (!result.ok) return { ok: false, error: `判断节点「${node.title}」条件执行失败：${result.error}` }
  return { ok: true, portId: result.value ? 'yes' : 'no' }
}

function getWaitingState(node: WorkflowNode): WorkflowWaitingState | null {
  if (node.kind === 'control' && node.subtype === 'decision') {
    if (isAutoDecision(node)) return null
    const yesLabel = node.outputs.find((port) => port.id === 'yes')?.name.trim() || '是'
    const noLabel = node.outputs.find((port) => port.id === 'no')?.name.trim() || '否'
    return { nodeId: node.id, kind: 'select', prompt: node.description || '请选择下一条分支。', options: [{ value: 'yes', label: yesLabel }, { value: 'no', label: noLabel }] }
  }
  if (node.kind !== 'human') return null
  if (node.subtype === 'input') return { nodeId: node.id, kind: 'input', prompt: node.description || '请输入内容。' }
  if (node.subtype === 'approval' || node.subtype === 'confirm') return { nodeId: node.id, kind: 'confirm', prompt: node.description || '请确认是否继续。' }
  if (node.subtype === 'select') {
    const options = parseSelectOptions(node)
    return { nodeId: node.id, kind: 'select', prompt: node.description || '请选择一个选项。', ...(options.length > 0 ? { options } : {}) }
  }
  return null
}

function isExternalNode(node: WorkflowNode): boolean {
  return node.kind === 'ai' || node.kind === 'system' || node.execution.mode === 'disabled' || (node.execution.mode === 'configured' && Boolean(node.execution.provider))
}

function isConfiguredAiNode(node: WorkflowNode): boolean {
  return node.kind === 'ai' && node.execution.mode === 'configured' && node.execution.provider === 'ai'
}

function getMaxRetries(node: WorkflowNode): number {
  const value = node.config.ai
  if (typeof value !== 'object' || value === null || Array.isArray(value) || typeof value.maxRetries !== 'number' || !Number.isFinite(value.maxRetries)) return 0
  return Math.min(2, Math.max(0, Math.floor(value.maxRetries)))
}

type HistoryDetails = {
  status?: WorkflowRunHistoryItem['status']
  output?: WorkflowValueMap
  startedAt?: string
  error?: string
  usage?: { inputChars: number; outputChars: number }
}

function appendHistory(run: WorkflowRun, nodeId: string, details: HistoryDetails = {}): WorkflowRun {
  const at = now()
  const durationMs = details.startedAt ? Math.max(0, Date.parse(at) - Date.parse(details.startedAt)) : undefined
  const item: WorkflowRunHistoryItem = {
    nodeId,
    status: details.status ?? 'completed',
    ...(details.output ? { output: details.output } : {}),
    at,
    ...(details.startedAt ? { startedAt: details.startedAt } : {}),
    ...(durationMs !== undefined && Number.isFinite(durationMs) ? { durationMs } : {}),
    ...(details.error ? { error: details.error } : {}),
    ...(details.usage ? { usage: details.usage } : {}),
  }
  return { ...run, history: [...run.history, item] }
}

function routeToNext(run: WorkflowRun, workflow: WorkflowDocument, node: WorkflowNode, portId: string): WorkflowRun {
  const edge = getOutgoingEdge(workflow, node.id, portId)
  if (!edge) return withTimestamp(run, { status: 'completed', currentNodeId: node.id, nextPortId: null, waiting: null, error: null })
  return withTimestamp(run, { status: 'running', currentNodeId: edge.target.nodeId, nextPortId: null, waiting: null, error: null })
}

export function retryWorkflowNode(run: WorkflowRun): WorkflowRun {
  if (run.status !== 'failed' || !run.currentNodeId) return run
  return withTimestamp(run, { status: 'running', waiting: null, nextPortId: null, error: null })
}

export function followWorkflowError(run: WorkflowRun, workflow: WorkflowDocument): WorkflowRun {
  if (run.status !== 'failed' || !run.currentNodeId) return run
  const edge = getOutgoingEdge(workflow, run.currentNodeId, 'error')
  if (!edge) return run
  return withTimestamp(run, { status: 'running', currentNodeId: edge.target.nodeId, nextPortId: null, waiting: null, error: null })
}

/**
 * 执行器抛出未预期异常时，把运行落成明确的 failed 状态。
 * 之前只在 UI 上提示错误，持久化里仍是 running，刷新后会留下“僵尸运行”。
 */
export function failWorkflowRun(run: WorkflowRun, error: string): WorkflowRun {
  if (run.status === 'completed' || run.status === 'cancelled') return run
  return failRun(run, error)
}

export function startWorkflow(workflow: WorkflowDocument, inputs: WorkflowValueMap): WorkflowRun {
  const timestamp = now()
  const entryNodeId = workflow.settings.entryNodeId
  const entry = getNode(workflow, entryNodeId)
  const run: WorkflowRun = {
    version: 1,
    id: createRunId(),
    workflowId: workflow.id,
    status: entry ? 'running' : 'failed',
    currentNodeId: entry?.id ?? null,
    nextPortId: null,
    inputs: { ...inputs },
    variables: {},
    waiting: null,
    history: [],
    error: entry ? null : '流程没有有效的入口节点。',
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  return run
}

export function advanceWorkflow(run: WorkflowRun, workflow: WorkflowDocument, maxSteps = DEFAULT_MAX_STEPS): WorkflowRun {
  if (run.status !== 'running') return run
  let next = run
  const limit = Math.max(1, Math.floor(maxSteps))
  for (let step = 0; step < limit; step += 1) {
    const node = getNode(workflow, next.currentNodeId)
    if (!node) return failRun(next, '当前运行节点不存在，流程无法继续。')
    if (next.nextPortId) {
      const routed = routeToNext(next, workflow, node, next.nextPortId)
      if (routed.status === 'completed') return routed
      next = routed
      continue
    }
    const autoDecision = resolveAutoDecision(node, next)
    if (autoDecision) {
      if (!autoDecision.ok) {
        next = appendHistory(next, node.id, { status: 'failed', error: autoDecision.error, startedAt: now() })
        return failRun(next, autoDecision.error)
      }
      next = appendHistory(next, node.id, { startedAt: now() })
      const routed = routeToNext(next, workflow, node, autoDecision.portId)
      if (routed.status === 'completed') return routed
      next = routed
      continue
    }
    if (isExternalNode(node)) return failRun(next, `节点「${node.title}」需要第三阶段的外部执行能力。`)
    const waiting = getWaitingState(node)
    if (waiting) return withTimestamp(next, { status: 'waiting', waiting, error: null })
    next = appendHistory(next, node.id, { startedAt: now() })
    const routed = routeToNext(next, workflow, node, 'out')
    if (routed.status === 'completed') return routed
    next = routed
  }
  return failRun(next, `流程超过 ${limit} 步数上限，可能存在未收敛的循环。`)
}

export async function advanceWorkflowAsync(
  run: WorkflowRun,
  workflow: WorkflowDocument,
  execute: WorkflowAsyncExecutor,
  options: { maxSteps?: number; onStatus?: (status: WorkflowAsyncStatus, node: WorkflowNode, attempt: number) => void; signal?: AbortSignal } = {},
): Promise<WorkflowRun> {
  if (run.status !== 'running') return run
  let next = run
  const limit = Math.max(1, Math.floor(options.maxSteps ?? DEFAULT_MAX_STEPS))
  for (let step = 0; step < limit; step += 1) {
    const node = getNode(workflow, next.currentNodeId)
    if (!node) return failRun(next, '当前运行节点不存在，流程无法继续。')
    if (next.nextPortId) {
      const routed = routeToNext(next, workflow, node, next.nextPortId)
      if (routed.status === 'completed') return routed
      next = routed
      continue
    }
    const autoDecision = resolveAutoDecision(node, next)
    if (autoDecision) {
      if (!autoDecision.ok) {
        next = appendHistory(next, node.id, { status: 'failed', error: autoDecision.error, startedAt: now() })
        return failRun(next, autoDecision.error)
      }
      next = appendHistory(next, node.id, { startedAt: now() })
      const routed = routeToNext(next, workflow, node, autoDecision.portId)
      if (routed.status === 'completed') return routed
      next = routed
      continue
    }
    if (isConfiguredAiNode(node)) {
      const startedAt = now()
      const maxAttempts = getMaxRetries(node) + 1
      let result: WorkflowAsyncExecutionResult | null = null
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        options.onStatus?.(attempt === 1 ? 'executing' : 'retrying', node, attempt)
        result = await execute({ workflow, run: next, node, attempt, signal: options.signal })
        if (result.ok || !result.retryable || attempt === maxAttempts) break
      }
      if (!result || !result.ok) {
        const error = result?.error ?? 'AI 执行失败。'
        next = appendHistory(next, node.id, { status: 'failed', error, startedAt })
        return failRun(next, error)
      }
      next = appendHistory(next, node.id, { output: result.variables, startedAt, ...(result.usage ? { usage: result.usage } : {}) })
      next = withTimestamp(next, { variables: { ...next.variables, ...result.variables } })
      const routed = routeToNext(next, workflow, node, 'out')
      if (routed.status === 'completed') return routed
      next = routed
      continue
    }
    if (isExternalNode(node)) {
      const error = `节点「${node.title}」需要外部执行能力。`
      next = appendHistory(next, node.id, { status: 'failed', error, startedAt: now() })
      return failRun(next, error)
    }
    const waiting = getWaitingState(node)
    if (waiting) return withTimestamp(next, { status: 'waiting', waiting, error: null })
    next = appendHistory(next, node.id, { startedAt: now() })
    const routed = routeToNext(next, workflow, node, 'out')
    if (routed.status === 'completed') return routed
    next = routed
  }
  return failRun(next, `流程超过 ${limit} 步数上限，可能存在未收敛的循环。`)
}

export function resolveWaiting(run: WorkflowRun, response: WorkflowValue, workflow?: WorkflowDocument): WorkflowRun {
  if (run.status !== 'waiting' || !run.waiting || !run.currentNodeId) return run
  const waiting = run.waiting
  if (waiting.kind === 'input' && response === null) return failRun(run, '输入不能为空。')
  if (waiting.kind === 'confirm' && typeof response !== 'boolean') return failRun(run, '确认节点需要布尔值响应。')
  if (waiting.kind === 'select' && (typeof response !== 'string' || !response.trim())) return failRun(run, '选择节点需要有效的选项。')
  if (waiting.options && (typeof response !== 'string' || !waiting.options.some((option) => option.value === response))) return failRun(run, '所选选项已失效，请重新选择。')
  // 人工节点可以配置响应变量名；没配置时退回到节点 ID，保证旧运行仍可继续。
  const waitingNode = workflow?.nodes.find((node) => node.id === waiting.nodeId)
  const configuredName = waitingNode?.config.outputVariable
  const variableName = typeof configuredName === 'string' && SAFE_VARIABLE_NAME.test(configuredName.trim()) ? configuredName.trim() : waiting.nodeId
  const nextPortId = waiting.kind === 'select' && typeof response === 'string' && (response === 'yes' || response === 'no') ? response : 'out'
  return withTimestamp(appendHistory(run, waiting.nodeId, { output: { [variableName]: response }, startedAt: run.updatedAt }), {
    status: 'running',
    waiting: null,
    nextPortId,
    variables: { ...run.variables, [variableName]: response },
    error: null,
  })
}

export function cancelWorkflow(run: WorkflowRun): WorkflowRun {
  if (run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled') return run
  return withTimestamp(run, { status: 'cancelled', waiting: null, nextPortId: null, error: null })
}

export function getRunProgress(run: WorkflowRun, workflow: WorkflowDocument): { completed: number; total: number; currentTitle: string | null } {
  const completed = new Set(run.history.filter((item) => item.status === 'completed').map((item) => item.nodeId)).size
  return { completed, total: workflow.nodes.length, currentTitle: getNode(workflow, run.currentNodeId)?.title ?? null }
}
