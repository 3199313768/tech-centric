'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleCheck, CircleX, Play, RotateCcw, Trash2 } from 'lucide-react'
import { parseInputValue } from '@/features/studio/workflows/input'
import type { WorkflowRunBlocker } from '@/features/studio/workflows/runReadiness'
import { getRunProgress } from '@/features/studio/workflows/runtime'
import type { WorkflowAsyncStatus } from '@/features/studio/workflows/runtime'
import type { WorkflowDocument, WorkflowPort, WorkflowRun, WorkflowValue, WorkflowValueMap } from '@/features/studio/workflows/types'

interface WorkflowPlayerProps {
  workflow: WorkflowDocument
  run: WorkflowRun | null
  runs: WorkflowRun[]
  recoverableRuns: WorkflowRun[]
  onSelectRun: (runId: string) => void
  onDeleteRun: (runId: string) => void
  onStart: (inputs: WorkflowValueMap) => void
  onResolve: (response: WorkflowValue) => void
  onResume: (runId: string) => void
  onCancel: () => void
  onRetrySave: () => void
  saveError: Error | null
  executionStatus: WorkflowAsyncStatus | null
  canFollowErrorBranch: boolean
  canRetryCurrentNode: boolean
  onRetryCurrentNode: () => void
  onFollowErrorBranch: () => void
  startBlockReason: string | null
  startBlockers: WorkflowRunBlocker[]
  onFixBlocker: (blocker: WorkflowRunBlocker) => void
  onStartBlocked: () => void
}

const RUN_STATUS_LABELS: Record<WorkflowRun['status'], string> = {
  running: '运行中',
  waiting: '等待人工',
  completed: '已完成',
  failed: '运行失败',
  cancelled: '已取消',
}

const HISTORY_STATUS_LABELS: Record<WorkflowRun['history'][number]['status'], string> = {
  completed: '完成',
  waiting: '等待',
  failed: '失败',
}

const BLOCKER_ACTION_LABELS: Record<WorkflowRunBlocker['action'], string> = {
  'add-start': '添加开始节点',
  'open-settings': '设置入口',
  'open-health': '查看检查项',
  'select-node': '定位节点',
}

function formatValue(value: unknown): string {
  if (value === undefined) return '—'
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function formatDuration(ms?: number): string {
  if (ms === undefined) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

export function WorkflowPlayer({ workflow, run, runs, recoverableRuns, onSelectRun, onDeleteRun, onStart, onResolve, onResume, onCancel, onRetrySave, saveError, executionStatus, canFollowErrorBranch, canRetryCurrentNode, onRetryCurrentNode, onFollowErrorBranch, startBlockReason, startBlockers, onFixBlocker, onStartBlocked }: WorkflowPlayerProps) {
  const [inputValue, setInputValue] = useState('')
  const [inputValues, setInputValues] = useState<Record<string, string>>({})
  const [inputError, setInputError] = useState<string | null>(null)
  const [prereqPulse, setPrereqPulse] = useState(false)
  const pulseTimerRef = useRef<number | null>(null)
  const progress = useMemo(() => run ? getRunProgress(run, workflow) : null, [run, workflow])
  const waiting = run?.waiting ?? null
  const isActive = run?.status === 'running' || run?.status === 'waiting'
  const isBusy = executionStatus !== null

  useEffect(() => () => {
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current)
  }, [])

  const pulsePrerequisite = () => {
    setPrereqPulse(true)
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current)
    pulseTimerRef.current = window.setTimeout(() => setPrereqPulse(false), 900)
  }

  const submitInput = () => {
    if (inputValue.trim()) onResolve(inputValue.trim())
  }

  /** 表单里没填过时，回退到上一次运行输入，避免“开始新运行”被必填校验卡住。 */
  const valueFor = (port: WorkflowPort): string => {
    if (Object.prototype.hasOwnProperty.call(inputValues, port.id)) return inputValues[port.id]
    const runValue = run?.inputs[port.id]
    if (runValue === undefined || runValue === null) return ''
    return typeof runValue === 'string' ? runValue : JSON.stringify(runValue)
  }

  /** 收集运行输入；校验失败时停留在表单并说明原因。 */
  const startRun = () => {
    // 前置条件不满足时先给出明确反馈，而不是悄悄禁用按钮或直接开始。
    if (startBlockers.length > 0) {
      pulsePrerequisite()
      onStartBlocked()
      return
    }
    const values: WorkflowValueMap = {}
    for (const port of workflow.inputs) {
      const parsed = parseInputValue(port, valueFor(port))
      if (!parsed.ok) {
        setInputError(parsed.error)
        return
      }
      values[port.id] = parsed.value
    }
    setInputError(null)
    onStart(values)
  }

  const renderInputs = () => workflow.inputs.length > 0 ? (
    <div className="sg-workflow-player__inputs" aria-label="流程运行输入">
      <span className="sg-workflow-eyebrow">流程输入</span>
      {workflow.inputs.map((port) => (
        <label className="sg-workflow-player__field" key={port.id}>
          <span>{port.name}{port.required ? ' · 必填' : ' · 可选'}</span>
          {port.dataType === 'boolean' ? (
            <select className="sg-form-input" aria-label={`流程输入：${port.name}`} value={valueFor(port) || 'true'} onChange={(event) => setInputValues((current) => ({ ...current, [port.id]: event.target.value }))} disabled={isBusy}>
              <option value="true">是</option>
              <option value="false">否</option>
            </select>
          ) : (
            <input
              className="sg-form-input"
              aria-label={`流程输入：${port.name}`}
              value={valueFor(port)}
              onChange={(event) => setInputValues((current) => ({ ...current, [port.id]: event.target.value }))}
              disabled={isBusy}
            />
          )}
          {port.description ? <small>{port.description}</small> : null}
        </label>
      ))}
    </div>
  ) : null

  return (
    <section className="sg-workflow-player" aria-label="流程播放器" aria-busy={isBusy}>
      <div className="sg-workflow-player__header">
        <div>
          <span className="sg-workflow-eyebrow">运行面板</span>
          <h2>{workflow.name}</h2>
        </div>
        {progress ? <span className="sg-workflow-player__progress" role="status">已完成 {progress.completed} / {progress.total}</span> : null}
      </div>

      {inputError ? <p className="sg-workflow-player__error" role="alert">{inputError}</p> : null}
      {startBlockReason ? (
        <div id="workflow-run-prereq" className={`sg-workflow-player__prereq${prereqPulse ? ' sg-workflow-player__prereq--pulse' : ''}`} role="alert">
          <div className="sg-workflow-player__prereq-head"><strong>运行前置检查</strong><span>{startBlockReason}</span></div>
          {startBlockers.length > 0 ? (
            <ul className="sg-workflow-player__prereq-list">
              {startBlockers.map((blocker, index) => (
                <li className="sg-workflow-player__prereq-item" key={`${blocker.code}-${blocker.nodeId ?? index}`}>
                  <span>{blocker.message}</span>
                  <button type="button" className="sg-workflow-player__prereq-action" onClick={() => onFixBlocker(blocker)}>{BLOCKER_ACTION_LABELS[blocker.action]}</button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {runs.length > 0 ? (
        <details className="sg-workflow-player__history">
          <summary>运行记录（{runs.length}）</summary>
          <div className="sg-workflow-player__history-list">
            {runs.map((item) => (
              <div className={`sg-workflow-player__history-item${run?.id === item.id ? ' sg-workflow-player__history-item--active' : ''}`} key={item.id}>
                <button type="button" className="sg-workflow-player__history-select" onClick={() => onSelectRun(item.id)} aria-current={run?.id === item.id ? 'true' : undefined}>
                  <span className={`sg-workflow-player__status sg-workflow-player__status--${item.status}`}>{RUN_STATUS_LABELS[item.status]}</span>
                  <span>{new Date(item.updatedAt).toLocaleString()}</span>
                </button>
                {item.status === 'running' || item.status === 'waiting' ? null : <button type="button" className="sg-icon-btn sg-icon-btn--small" aria-label="删除运行记录" title="删除运行记录" onClick={() => onDeleteRun(item.id)}><Trash2 aria-hidden size={13} /></button>}
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {!run ? (
        <div className="sg-workflow-player__empty">
          <p>从流程入口开始一次新的运行，遇到人工节点时会暂停等待。</p>
          {renderInputs()}
          <button type="button" className="sg-btn sg-btn--primary sg-workflow-player__start" onClick={startRun} disabled={isBusy} aria-describedby={startBlockReason ? 'workflow-run-prereq' : undefined}><Play aria-hidden size={15} />开始运行</button>
          {recoverableRuns.length > 0 ? <div className="sg-workflow-player__recoveries"><strong>可恢复运行</strong>{recoverableRuns.map((item) => <button type="button" className="sg-btn sg-btn--ghost" key={item.id} onClick={() => onResume(item.id)}>恢复运行 · {new Date(item.updatedAt).toLocaleString()}</button>)}</div> : null}
        </div>
      ) : (
        <div className="sg-workflow-player__body">
          <div className="sg-workflow-player__state"><span className={`sg-workflow-player__status sg-workflow-player__status--${executionStatus ?? run.status}`}>{executionStatus === 'retrying' ? 'AI 重试中' : executionStatus === 'executing' ? 'AI 执行中' : run.status === 'waiting' ? '等待人工操作' : run.status === 'running' ? '运行中' : run.status === 'completed' ? '已完成' : run.status === 'cancelled' ? '已取消' : '运行失败'}</span><span>{progress?.currentTitle ?? '流程结束'}</span></div>
          {workflow.inputs.length > 0 ? <dl className="sg-workflow-player__run-inputs">{workflow.inputs.map((port) => <div key={port.id}><dt>{port.name}</dt><dd>{formatValue(run.inputs[port.id])}</dd></div>)}</dl> : null}
          {run.history.length > 0 ? (
            <details className="sg-workflow-player__run-details">
              <summary>执行明细（{run.history.length} 步）</summary>
              <ol className="sg-workflow-player__run-detail-list">
                {run.history.map((item, index) => (
                  <li key={`${item.nodeId}-${item.at}-${index}`} className={`sg-workflow-player__run-detail sg-workflow-player__run-detail--${item.status}`}>
                    <div className="sg-workflow-player__run-detail-head">
                      <span className="sg-workflow-player__run-detail-status">{HISTORY_STATUS_LABELS[item.status]}</span>
                      <strong>{workflow.nodes.find((node) => node.id === item.nodeId)?.title ?? item.nodeId}</strong>
                      <time dateTime={item.at}>{new Date(item.at).toLocaleTimeString()}</time>
                    </div>
                    <div className="sg-workflow-player__run-detail-meta"><span>耗时 {formatDuration(item.durationMs)}</span>{item.usage ? <span>输入 {item.usage.inputChars} 字 · 输出 {item.usage.outputChars} 字</span> : null}</div>
                    {item.error ? <p className="sg-workflow-player__run-detail-error" role="alert">{item.error}</p> : null}
                    {item.output ? <pre className="sg-workflow-player__run-detail-output">{formatValue(item.output)}</pre> : null}
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
          {run.status === 'waiting' && waiting ? <div className="sg-workflow-player__waiting">
            <h3>{waiting.prompt}</h3>
            {waiting.kind === 'input' ? <div className="sg-workflow-player__input-row"><input className="sg-form-input" value={inputValue} onChange={(event) => setInputValue(event.target.value)} aria-label="人工输入" disabled={isBusy} /><button type="button" className="sg-btn sg-btn--primary" onClick={submitInput} disabled={isBusy || !inputValue.trim()}>提交输入</button></div> : null}
            {waiting.kind === 'confirm' ? <div className="sg-workflow-player__actions"><button type="button" className="sg-btn sg-btn--primary" onClick={() => onResolve(true)} disabled={isBusy}><CircleCheck aria-hidden size={15} />确认继续</button><button type="button" className="sg-btn sg-btn--ghost" onClick={onCancel} disabled={isBusy}><CircleX aria-hidden size={15} />取消运行</button></div> : null}
            {waiting.kind === 'select' ? <div className="sg-workflow-player__options">{(waiting.options ?? [{ value: 'yes', label: '是' }, { value: 'no', label: '否' }]).map((option) => <button type="button" className="sg-btn sg-btn--ghost" key={option.value} onClick={() => onResolve(option.value)} disabled={isBusy}>{option.label}</button>)}</div> : null}
          </div> : null}
          {run.status === 'running' && !isBusy ? <button type="button" className="sg-btn sg-btn--primary" onClick={() => onResume(run.id)}><Play aria-hidden size={15} />继续运行</button> : null}
          {run.status === 'failed' && canRetryCurrentNode && !isBusy ? <button type="button" className="sg-btn sg-btn--primary" onClick={onRetryCurrentNode}><RotateCcw aria-hidden size={15} />重试当前节点</button> : null}
          {run.status === 'failed' && canFollowErrorBranch && !isBusy ? <button type="button" className="sg-btn sg-btn--ghost" onClick={onFollowErrorBranch}>走错误分支</button> : null}
          {run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled' ? renderInputs() : null}
          {run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled' ? <button type="button" className="sg-btn sg-btn--ghost" onClick={startRun} disabled={isBusy} aria-describedby={startBlockReason ? 'workflow-run-prereq' : undefined}><RotateCcw aria-hidden size={15} />开始新运行</button> : null}
          {isActive ? <button type="button" className="sg-btn sg-btn--ghost" onClick={onCancel}>取消运行</button> : null}
          {run.error ? <p className="sg-workflow-player__error" role="alert">{run.error}</p> : null}
        </div>
      )}

      {saveError ? <div className="sg-workflow-player__error" role="alert">运行状态保存失败：{saveError.message}<button type="button" className="sg-btn sg-btn--ghost" onClick={onRetrySave}>重试保存</button></div> : null}
    </section>
  )
}
