'use client'

import { useRef, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { isWorkflowExecutionMode, isWorkflowResponseFormat } from '@/features/studio/workflows/guards'
import { clampNumber, collectVariableHints, findUnknownTokens, SAFE_VARIABLE_NAME } from '@/features/studio/workflows/inspector'
import {
  WORKFLOW_EXECUTION_MODES,
  WORKFLOW_NODE_COLORS,
  WORKFLOW_NODE_COLOR_LABELS,
  WORKFLOW_NODE_KIND_LABELS,
  WORKFLOW_RESPONSE_FORMATS,
} from '@/features/studio/workflows/labels'
import { normalizeWorkflowAiConfig } from '@/features/studio/workflows/normalize'
import type { WorkflowAiConfig, WorkflowDocument, WorkflowNode, WorkflowNodeExecution } from '@/features/studio/workflows/types'

interface WorkflowNodeInspectorProps {
  node: WorkflowNode
  workflow: WorkflowDocument | null
  readOnly: boolean
  health: ReactNode
  onUpdateNode: (nodeId: string, patch: Partial<Pick<WorkflowNode, 'title' | 'description' | 'color' | 'execution' | 'config'>>) => void
  onDeleteNode: (nodeId: string) => void
}

/** 节点属性面板：基础信息、执行方式、判断分支和 AI 配置。 */
export function WorkflowNodeInspector({ node, workflow, readOnly, health, onUpdateNode, onDeleteNode }: WorkflowNodeInspectorProps) {
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const conditionRef = useRef<HTMLTextAreaElement>(null)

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

  /** 在光标处插入变量路径；没有焦点时追加到末尾。 */
  const insertAtCursor = (textarea: HTMLTextAreaElement | null, current: string, text: string, apply: (next: string) => void) => {
    const focused = Boolean(textarea && document.activeElement === textarea)
    const start = focused && textarea ? textarea.selectionStart : textarea?.value.length ?? current.length
    const end = focused && textarea ? textarea.selectionEnd : start
    apply(`${current.slice(0, start)}${text}${current.slice(end)}`)
    if (textarea) {
      requestAnimationFrame(() => {
        textarea.focus()
        textarea.setSelectionRange(start + text.length, start + text.length)
      })
    }
  }

  const insertConditionPath = (path: string) => insertAtCursor(conditionRef.current, conditionExpression, path, (next) => onUpdateNode(node.id, { config: { ...node.config, condition: next } }))
  const insertToken = (token: string) => insertAtCursor(promptRef.current, aiConfig.promptTemplate, token, (next) => updateAiConfig({ promptTemplate: next }))

  return (
    <aside className="sg-workflow-inspector" aria-label="节点属性">
      {health}
      <div className="sg-workflow-inspector__heading"><div><span className="sg-workflow-eyebrow">节点属性</span><h2>{node.title}</h2></div><span className={`sg-workflow-kind sg-workflow-kind--${node.kind}`}>{WORKFLOW_NODE_KIND_LABELS[node.kind]}</span></div>
      <label className="sg-workflow-field"><span>名称</span><input className="sg-form-input" value={node.title} disabled={readOnly} onChange={(event) => onUpdateNode(node.id, { title: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>说明</span><textarea className="sg-form-textarea" rows={3} value={node.description} disabled={readOnly} onChange={(event) => onUpdateNode(node.id, { description: event.target.value })} /></label>
      <label className="sg-workflow-field"><span>类型</span><input className="sg-form-input" value={`${WORKFLOW_NODE_KIND_LABELS[node.kind]} · ${node.subtype}`} disabled readOnly /></label>
      <div className="sg-workflow-field"><span>节点颜色</span><div className="sg-workflow-color-list">{WORKFLOW_NODE_COLORS.map((color) => <button type="button" key={color} className={`sg-workflow-color sg-workflow-color--${color}${node.color === color ? ' sg-workflow-color--active' : ''}`} aria-label={`颜色：${WORKFLOW_NODE_COLOR_LABELS[color]}`} title={WORKFLOW_NODE_COLOR_LABELS[color]} disabled={readOnly} onClick={() => onUpdateNode(node.id, { color })} />)}</div></div>
      <label className="sg-workflow-field"><span>执行方式</span><select className="sg-form-input" value={node.execution.mode} disabled={readOnly} onChange={(event) => { const next = event.target.value; if (isWorkflowExecutionMode(next)) updateExecution(next) }}>{WORKFLOW_EXECUTION_MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></label>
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
        <label className="sg-workflow-field"><span>系统提示词</span><textarea className="sg-form-textarea" rows={3} value={aiConfig.systemPrompt} disabled={readOnly} onChange={(event) => updateAiConfig({ systemPrompt: event.target.value })} /></label>
        <label className="sg-workflow-field"><span>Prompt 模板</span><textarea ref={promptRef} className="sg-form-textarea" rows={4} value={aiConfig.promptTemplate} disabled={readOnly} onChange={(event) => updateAiConfig({ promptTemplate: event.target.value })} /></label>
        <div className="sg-workflow-vars"><div className="sg-workflow-inspector__section-title">可用变量</div>{variableHints.length > 0 ? <div className="sg-workflow-vars__list">{variableHints.map((hint) => <button type="button" className="sg-workflow-vars__item" key={hint.token} title={`${hint.label}：${hint.token}`} disabled={readOnly} onClick={() => insertToken(hint.token)}>{hint.token}</button>)}</div> : <p className="sg-workflow-inspector__hint">还没有可引用的变量，先在「流程设置」里添加运行输入。</p>}{unknownTokens.length > 0 ? <p className="sg-workflow-inspector__notice sg-workflow-inspector__notice--muted">未识别变量：{unknownTokens.join('、')}。运行时会报“变量路径不存在”。</p> : null}</div>
        <label className="sg-workflow-field"><span>输出格式</span><select className="sg-form-input" value={aiConfig.responseFormat} disabled={readOnly} onChange={(event) => { const next = event.target.value; if (isWorkflowResponseFormat(next)) updateAiConfig({ responseFormat: next }) }}>{WORKFLOW_RESPONSE_FORMATS.map((format) => <option key={format.value} value={format.value}>{format.label}</option>)}</select></label>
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
