'use client'

import { useRef } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { normalizeWorkflowAiConfig } from '@/lib/workflows/normalize'
import type { WorkflowAiConfig, WorkflowDocument, WorkflowEdge, WorkflowNode, WorkflowNodeColor, WorkflowNodeExecution, WorkflowNodeKind, WorkflowPort, WorkflowPortDataType } from '@/lib/workflows/types'
import type { WorkflowIssue } from '@/lib/workflows/validation'
import { WorkflowHealth } from './WorkflowHealth'

export type WorkflowMetaPatch = Partial<Pick<WorkflowDocument, 'name' | 'description' | 'inputs' | 'variables' | 'settings'>>

interface WorkflowInspectorProps {
  node: WorkflowNode | null
  edge: WorkflowEdge | null
  workflow: WorkflowDocument | null
  readOnly: boolean
  onUpdateNode: (nodeId: string, patch: Partial<Pick<WorkflowNode, 'title' | 'description' | 'color' | 'execution' | 'config'>>) => void
  onUpdateWorkflow: (patch: WorkflowMetaPatch) => void
  onUpdateEdge: (edgeId: string, label: string) => void
  onDeleteNode: (nodeId: string) => void
  onDeleteEdge: (edgeId: string) => void
  issues: WorkflowIssue[]
  onSelectIssue: (issue: WorkflowIssue) => void
}

const COLORS: WorkflowNodeColor[] = ['green', 'gold', 'rose', 'blue', 'slate']
const COLOR_LABELS: Record<WorkflowNodeColor, string> = { green: '绿色', gold: '金色', rose: '红色', blue: '蓝色', slate: '墨色' }
const KIND_LABELS: Record<WorkflowNodeKind, string> = {
  thinking: '思维节点',
  human: '人工节点',
  ai: 'AI 节点',
  system: '系统节点',
  control: '控制节点',
}
const DATA_TYPES: Array<{ value: WorkflowPortDataType; label: string }> = [
  { value: 'text', label: '文本' },
  { value: 'number', label: '数字' },
  { value: 'boolean', label: '布尔' },
  { value: 'json', label: 'JSON' },
]
const SAFE_VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/

/** 沿入边反向遍历，找出当前节点之前会执行到的节点，用于提示可用变量。 */
function upstreamNodeIds(workflow: WorkflowDocument, nodeId: string): Set<string> {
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

type VariableHint = { token: string; label: string }

function collectVariableHints(workflow: WorkflowDocument, node: WorkflowNode): VariableHint[] {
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

function findUnknownTokens(template: string, allowed: Set<string>): string[] {
  const unknown = new Set<string>()
  for (const match of template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    const token = match[1].trim()
    if (token && !allowed.has(token)) unknown.add(token)
  }
  return [...unknown]
}

/** 生成不会冲突的输入字段 ID；ID 会作为 `{{inputs.ID}}` 的引用名。 */
function clampNumber(value: string, min: number, max: number, fallback: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

function nextInputId(inputs: WorkflowPort[]): string {
  let index = inputs.length + 1
  while (inputs.some((port) => port.id === `input_${index}`)) index += 1
  return `input_${index}`
}

export function WorkflowInspector({ node, edge, workflow, readOnly, onUpdateNode, onUpdateWorkflow, onUpdateEdge, onDeleteNode, onDeleteEdge, issues, onSelectIssue }: WorkflowInspectorProps) {
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const conditionRef = useRef<HTMLTextAreaElement>(null)
  const health = <WorkflowHealth issues={issues} onSelectIssue={onSelectIssue} />

  if (edge && workflow) {
    const source = workflow.nodes.find((item) => item.id === edge.source.nodeId)
    const target = workflow.nodes.find((item) => item.id === edge.target.nodeId)
    return (
      <aside className="sg-workflow-inspector" aria-label="连线属性">
        {health}
        <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">连线属性</span><h2>{source?.title ?? '未知节点'} → {target?.title ?? '未知节点'}</h2></div><span className="sg-workflow-kind">连线</span></div>
        <label className="sg-workflow-field"><span>连线说明</span><input className="sg-form-input" value={edge.condition?.label ?? ''} disabled={readOnly} onChange={(event) => onUpdateEdge(edge.id, event.target.value)} placeholder="例如：分析完成 / 满意" /></label>
        <label className="sg-workflow-field"><span>源端口</span><input className="sg-form-input" value={edge.source.portId} disabled readOnly /></label>
        <label className="sg-workflow-field"><span>目标端口</span><input className="sg-form-input" value={edge.target.portId} disabled readOnly /></label>
        <p className="sg-workflow-inspector__hint">说明只显示在画布连线上，不参与运行判断；实际分支由输出端口决定。</p>
        <div className="sg-workflow-inspector__actions">
          <button type="button" className="sg-btn sg-btn--ghost sg-workflow-inspector__danger" disabled={readOnly} onClick={() => onDeleteEdge(edge.id)}><Trash2 aria-hidden size={14} />删除连线</button>
          <span className="sg-workflow-inspector__hint">删除后可用工具栏「撤销」恢复。</span>
        </div>
      </aside>
    )
  }

  if (!node) {
    if (!workflow) {
      return <aside className="sg-workflow-inspector" aria-label="流程属性"><div className="sg-workflow-inspector__empty">选择一个节点查看属性</div></aside>
    }
    const updateInput = (portId: string, patch: Partial<WorkflowPort>) => onUpdateWorkflow({ inputs: workflow.inputs.map((port) => port.id === portId ? { ...port, ...patch } : port) })
    const removeInput = (portId: string) => onUpdateWorkflow({ inputs: workflow.inputs.filter((port) => port.id !== portId) })
    const addInput = () => onUpdateWorkflow({ inputs: [...workflow.inputs, { id: nextInputId(workflow.inputs), name: `输入 ${workflow.inputs.length + 1}`, dataType: 'text' }] })
    return (
      <aside className="sg-workflow-inspector" aria-label="流程属性">
        {health}
        <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">流程设置</span><h2>{workflow.name}</h2></div><span className="sg-workflow-kind">{workflow.nodes.length} 节点</span></div>
        <label className="sg-workflow-field"><span>流程名称</span><input className="sg-form-input" value={workflow.name} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ name: event.target.value })} /></label>
        <label className="sg-workflow-field"><span>流程说明</span><textarea className="sg-form-textarea" rows={3} value={workflow.description} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ description: event.target.value })} /></label>
        <label className="sg-workflow-field"><span>入口节点</span><select className="sg-form-input" value={workflow.settings.entryNodeId ?? ''} disabled={readOnly} onChange={(event) => onUpdateWorkflow({ settings: { ...workflow.settings, entryNodeId: event.target.value || null } })}><option value="">未设置</option>{workflow.nodes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>

        <div className="sg-workflow-inspector__section-title">运行输入</div>
        <p className="sg-workflow-inspector__hint">运行时会按这些字段收集输入；Prompt 中用 <code>{'{{inputs.字段ID}}'}</code> 引用。</p>
        <div className="sg-workflow-settings__list">
          {workflow.inputs.length === 0 ? <p className="sg-workflow-inspector__hint">还没有输入字段。</p> : workflow.inputs.map((port) => (
            <div className="sg-workflow-settings__row" key={port.id}>
              <input className="sg-form-input" aria-label={`输入名称：${port.id}`} value={port.name} disabled={readOnly} onChange={(event) => updateInput(port.id, { name: event.target.value })} />
              <div className="sg-workflow-settings__row-controls">
                <select className="sg-form-input" aria-label={`输入类型：${port.name}`} value={port.dataType} disabled={readOnly} onChange={(event) => updateInput(port.id, { dataType: event.target.value as WorkflowPortDataType })}>
                  {DATA_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                </select>
                <label className="sg-workflow-settings__check"><input type="checkbox" checked={Boolean(port.required)} disabled={readOnly} onChange={(event) => updateInput(port.id, { required: event.target.checked })} />必填</label>
                <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label={`删除输入：${port.name}`} title="删除输入" disabled={readOnly} onClick={() => removeInput(port.id)}><Trash2 aria-hidden size={13} /></button>
              </div>
              <small className="sg-workflow-settings__id">{`{{inputs.${port.id}}}`}</small>
            </div>
          ))}
        </div>
        <button type="button" className="sg-btn sg-btn--ghost" onClick={addInput} disabled={readOnly}><Plus aria-hidden size={14} />新增输入</button>

        <div className="sg-workflow-inspector__section-title">流程概览</div>
        <p className="sg-workflow-inspector__hint">{workflow.nodes.length} 个节点 · {workflow.edges.length} 条连线 · 入口 {workflow.settings.entryNodeId ? '已设置' : '未设置'}</p>
        <p className="sg-workflow-inspector__hint">选中节点后可编辑属性；删除节点会同时移除相连的连线。</p>
      </aside>
    )
  }

  const updateExecution = (mode: WorkflowNodeExecution['mode']) => onUpdateNode(node.id, { execution: { ...node.execution, mode } })
  const decisionMode = node.kind === 'control' && node.subtype === 'decision' && node.config.decisionMode === 'auto' ? 'auto' : 'human'
  const conditionExpression = typeof node.config.condition === 'string' ? node.config.condition : ''
  const responseVariable = typeof node.config.outputVariable === 'string' ? node.config.outputVariable : ''
  const responseVariableValid = !responseVariable.trim() || SAFE_VARIABLE_NAME.test(responseVariable.trim())
  const aiConfig: WorkflowAiConfig = normalizeWorkflowAiConfig(node.config.ai) ?? {
    provider: 'deepseek',
    systemPrompt: '',
    promptTemplate: '请处理：{{inputs.text}}',
    temperature: 0.2,
    responseFormat: 'text',
    outputVariable: 'ai_output',
    maxRetries: 2,
    timeoutMs: 30_000,
  }
  const updateAiConfig = (patch: Partial<WorkflowAiConfig>) => onUpdateNode(node.id, { config: { ...node.config, ai: { ...aiConfig, ...patch } } })
  const variableHints = workflow ? collectVariableHints(workflow, node) : []
  const allowedTokens = new Set(variableHints.map((hint) => hint.token.slice(2, -2).trim()))
  const unknownTokens = [...new Set([...findUnknownTokens(aiConfig.promptTemplate, allowedTokens), ...findUnknownTokens(aiConfig.systemPrompt, allowedTokens)])]
  const expressionPaths = [...new Set([...conditionExpression.matchAll(/\b(?:inputs|variables)\.[A-Za-z_][A-Za-z0-9_.-]*/g)].map((match) => match[0]))]
  const unknownExpressionPaths = expressionPaths.filter((path) => !allowedTokens.has(path))
  const insertConditionPath = (path: string) => {
    const textarea = conditionRef.current
    const focused = Boolean(textarea && document.activeElement === textarea)
    const start = focused && textarea ? textarea.selectionStart : textarea?.value.length ?? conditionExpression.length
    const end = focused && textarea ? textarea.selectionEnd : start
    const next = `${conditionExpression.slice(0, start)}${path}${conditionExpression.slice(end)}`
    onUpdateNode(node.id, { config: { ...node.config, condition: next } })
    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus()
        textarea.setSelectionRange(start + path.length, start + path.length)
      })
    }
  }

  const insertToken = (token: string) => {
    const textarea = promptRef.current
    const focused = Boolean(textarea && document.activeElement === textarea)
    const start = focused && textarea ? textarea.selectionStart : textarea?.value.length ?? aiConfig.promptTemplate.length
    const end = focused && textarea ? textarea.selectionEnd : start
    const next = `${aiConfig.promptTemplate.slice(0, start)}${token}${aiConfig.promptTemplate.slice(end)}`
    updateAiConfig({ promptTemplate: next })
    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus()
        textarea.setSelectionRange(start + token.length, start + token.length)
      })
    }
  }

  return (
    <aside className="sg-workflow-inspector" aria-label="节点属性">
      {health}
      <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">节点属性</span><h2>{node.title}</h2></div><span className={`sg-workflow-kind sg-workflow-kind--${node.kind}`}>{KIND_LABELS[node.kind]}</span></div>
      <label className="sg-workflow-field"><span>名称</span><input className="sg-form-input" value={node.title} disabled={readOnly} onChange={(event) => onUpdateNode(node.id, { title: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>说明</span><textarea className="sg-form-textarea" rows={5} value={node.description} disabled={readOnly} onChange={(event) => onUpdateNode(node.id, { description: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>类型</span><input className="sg-form-input" value={`${KIND_LABELS[node.kind]} · ${node.subtype}`} disabled readOnly /></label>
      <div className="sg-workflow-field"><span>节点颜色</span><div className="sg-workflow-color-list">{COLORS.map((color) => <button type="button" key={color} className={`sg-workflow-color sg-workflow-color--${color}${node.color === color ? ' sg-workflow-color--active' : ''}`} aria-label={`颜色：${COLOR_LABELS[color]}`} title={COLOR_LABELS[color]} disabled={readOnly} onClick={() => onUpdateNode(node.id, { color })} />)}</div></div>
      <label className="sg-workflow-field"><span>执行方式</span><select className="sg-form-input" value={node.execution.mode} disabled={readOnly} onChange={(event) => updateExecution(event.target.value as WorkflowNodeExecution['mode'])}><option value="manual">人工/仅记录</option><option value="configured">已配置</option><option value="disabled">暂不执行</option></select></label>
      {node.kind === 'control' && node.subtype === 'decision' ? <>
        <label className="sg-workflow-field"><span>判断方式</span><select className="sg-form-input" value={decisionMode} disabled={readOnly} onChange={(event) => onUpdateNode(node.id, { config: { ...node.config, decisionMode: event.target.value } })}><option value="human">人工选择</option><option value="auto">自动条件</option></select></label>
        {decisionMode === 'auto' ? <>
          <label className="sg-workflow-field"><span>条件表达式</span><textarea ref={conditionRef} className="sg-form-textarea" rows={3} value={conditionExpression} disabled={readOnly} placeholder="例如：inputs.score >= 3 && variables.approved == true" onChange={(event) => onUpdateNode(node.id, { config: { ...node.config, condition: event.target.value } })} /></label>
          <p className="sg-workflow-inspector__hint">支持 <code>== != &gt; &gt;= &lt; &lt;= && ||</code> 和括号；用 <code>inputs.xxx</code> / <code>variables.xxx</code> 引用变量。为真走「是」，为假走「否」。</p>
          <div className="sg-workflow-vars"><div className="sg-workflow-inspector__section-title">可用变量</div>{variableHints.length > 0 ? <div className="sg-workflow-vars__list">{variableHints.map((hint) => <button type="button" className="sg-workflow-vars__item" key={hint.token} title={`${hint.label}：${hint.token}`} disabled={readOnly} onClick={() => insertConditionPath(hint.token.slice(2, -2))}>{hint.token.slice(2, -2)}</button>)}</div> : <p className="sg-workflow-inspector__hint">还没有可引用的变量，先在「流程设置」里添加运行输入。</p>}{unknownExpressionPaths.length > 0 ? <p className="sg-workflow-inspector__notice sg-workflow-inspector__notice--muted">未识别变量：{unknownExpressionPaths.join('、')}。运行时会报“变量路径不存在”。</p> : null}</div>
        </> : null}
      </> : null}
      {node.kind === 'human' || (node.kind === 'control' && node.subtype === 'decision' && decisionMode === 'human') ? <>
        <label className="sg-workflow-field"><span>响应变量名</span><input className="sg-form-input" value={responseVariable} placeholder={node.id} disabled={readOnly} onChange={(event) => onUpdateNode(node.id, { config: { ...node.config, outputVariable: event.target.value } })} /></label>
        <p className="sg-workflow-inspector__hint">用户在这里的响应会存成 <code>{'{{variables.' + (responseVariable.trim() || node.id) + '}}'}</code>；留空则使用节点 ID。</p>
        {responseVariableValid ? null : <p className="sg-workflow-inspector__notice sg-workflow-inspector__notice--muted">变量名只能使用字母、数字、下划线、连字符和点，且不能以数字开头。</p>}
      </> : null}
      {node.kind === 'ai' ? <div className="sg-workflow-inspector__ai-config">
        <div className="sg-workflow-inspector__section-title">AI 执行配置</div>
        <label className="sg-workflow-field"><span>服务提供方</span><select className="sg-form-input" value={aiConfig.provider} disabled><option value="deepseek">DeepSeek（不可用时自动切换）</option></select></label>
        <label className="sg-workflow-field"><span>系统提示词</span><textarea className="sg-form-textarea" rows={4} value={aiConfig.systemPrompt} disabled={readOnly} onChange={(event) => updateAiConfig({ systemPrompt: event.target.value })} /></label>
        <label className="sg-workflow-field"><span>Prompt 模板</span><textarea ref={promptRef} className="sg-form-textarea" rows={5} value={aiConfig.promptTemplate} disabled={readOnly} onChange={(event) => updateAiConfig({ promptTemplate: event.target.value })} /></label>
        <div className="sg-workflow-vars"><div className="sg-workflow-inspector__section-title">可用变量</div>{variableHints.length > 0 ? <div className="sg-workflow-vars__list">{variableHints.map((hint) => <button type="button" className="sg-workflow-vars__item" key={hint.token} title={`${hint.label}：${hint.token}`} disabled={readOnly} onClick={() => insertToken(hint.token)}>{hint.token}</button>)}</div> : <p className="sg-workflow-inspector__hint">还没有可引用的变量，先在「流程设置」里添加运行输入。</p>}{unknownTokens.length > 0 ? <p className="sg-workflow-inspector__notice sg-workflow-inspector__notice--muted">未识别变量：{unknownTokens.join('、')}。运行时会报“变量路径不存在”。</p> : null}</div>
        <label className="sg-workflow-field"><span>输出格式</span><select className="sg-form-input" value={aiConfig.responseFormat} disabled={readOnly} onChange={(event) => updateAiConfig({ responseFormat: event.target.value as WorkflowAiConfig['responseFormat'] })}><option value="text">文本</option><option value="json">JSON</option></select></label>
        <label className="sg-workflow-field"><span>输出变量</span><input className="sg-form-input" value={aiConfig.outputVariable} disabled={readOnly} onChange={(event) => updateAiConfig({ outputVariable: event.target.value })} /></label>
        <label className="sg-workflow-field"><span>温度</span><input className="sg-form-input" type="number" min="0" max="2" step="0.1" value={aiConfig.temperature} disabled={readOnly} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) updateAiConfig({ temperature: next }) }} onBlur={(event) => updateAiConfig({ temperature: clampNumber(event.target.value, 0, 2, aiConfig.temperature) })} /></label>
        <label className="sg-workflow-field"><span>最大重试</span><input className="sg-form-input" type="number" min="0" max="2" step="1" value={aiConfig.maxRetries} disabled={readOnly} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) updateAiConfig({ maxRetries: next }) }} onBlur={(event) => updateAiConfig({ maxRetries: Math.round(clampNumber(event.target.value, 0, 2, aiConfig.maxRetries)) })} /></label>
        <label className="sg-workflow-field"><span>超时（毫秒）</span><input className="sg-form-input" type="number" min="5000" max="60000" step="1000" value={aiConfig.timeoutMs} disabled={readOnly} onChange={(event) => { const next = Number(event.target.value); if (Number.isFinite(next)) updateAiConfig({ timeoutMs: next }) }} onBlur={(event) => updateAiConfig({ timeoutMs: Math.round(clampNumber(event.target.value, 5000, 60000, aiConfig.timeoutMs)) })} /></label>
      </div> : null}
      {node.kind !== 'ai' && node.execution.mode === 'configured' ? <p className="sg-workflow-inspector__notice">当前节点的外部执行能力尚未接入。</p> : null}
      {node.kind === 'ai' && node.execution.mode === 'configured' ? <p className="sg-workflow-inspector__notice">AI 请求由服务端统一执行；DeepSeek 不可用时会尝试备用模型。账号元数据中不会保存密钥。</p> : null}
      {node.execution.mode === 'disabled' ? <p className="sg-workflow-inspector__notice sg-workflow-inspector__notice--muted">运行时会在此节点阻断，并说明原因。</p> : null}
      <div className="sg-workflow-inspector__actions">
        <button type="button" className="sg-btn sg-btn--ghost sg-workflow-inspector__danger" disabled={readOnly} onClick={() => onDeleteNode(node.id)}><Trash2 aria-hidden size={14} />删除节点</button>
        <span className="sg-workflow-inspector__hint">删除会同时移除相连的连线，可用工具栏「撤销」恢复。</span>
      </div>
    </aside>
  )
}
