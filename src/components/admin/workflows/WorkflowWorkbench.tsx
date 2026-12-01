'use client'

import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from '@oxygen-design/ui'
import { Command, Eye, PanelRight, Pencil, Play } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { addNode, duplicateWorkflow, removeEdge, removeNodes, updateEdgeLabel, updateNode } from '@/lib/workflows/graph'
import { createEmptyWorkflow } from '@/lib/workflows/normalize'
import { availableWorkflowNodes } from '@/lib/workflows/catalog'
import { createTemplateWorkflow, WORKFLOW_TEMPLATES } from '@/lib/workflows/library'
import { MAX_WORKFLOW_IMPORT_BYTES, parseWorkflowImport, serializeWorkflow, serializeWorkflowCollection } from '@/lib/workflows/transfer'
import { createWorkflowSaveCoordinator, type WorkflowSaveState } from '@/lib/workflows/persistence'
import { createWorkflowRunSaveCoordinator, type WorkflowRunSaveState } from '@/lib/workflows/runPersistence'
import { removeWorkflowRun, saveWorkflowRuns } from '@/lib/workflows/runs'
import { saveWorkflowCanvas, saveWorkflowRuns as persistWorkflowRuns } from '@/lib/workflows/stateStore'
import { executeWorkflowNode } from '@/lib/workflows/client/execution'
import { advanceWorkflowAsync, cancelWorkflow, followWorkflowError, resolveWaiting, retryWorkflowNode, startWorkflow, type WorkflowAsyncStatus } from '@/lib/workflows/runtime'
import type { WorkflowCanvasMetadata, WorkflowDocument, WorkflowNode, WorkflowNodeKind, WorkflowRun, WorkflowRunMetadata, WorkflowValue, WorkflowValueMap } from '@/lib/workflows/types'
import { validateWorkflow, type WorkflowIssue } from '@/lib/workflows/validation'
import { WorkflowCommandPalette, type WorkflowCommand } from './WorkflowCommandPalette'
import { WorkflowGenerateDialog } from './WorkflowGenerateDialog'
import { WorkflowInspector, type WorkflowMetaPatch } from './WorkflowInspector'
import { WorkflowCanvas } from './WorkflowCanvas'
import { WorkflowPlayer } from './WorkflowPlayer'
import { WorkflowSidebar, type WorkflowRailTab } from './WorkflowSidebar'

type WorkbenchMode = 'edit' | 'preview' | 'run'
type WorkbenchAction =
  | { type: 'set-active'; workflowId: string }
  | { type: 'replace'; metadata: WorkflowCanvasMetadata }
  | { type: 'upsert'; workflow: WorkflowDocument }
  | { type: 'add'; workflow: WorkflowDocument }
  | { type: 'remove'; workflowId: string }

function reducer(state: WorkflowCanvasMetadata, action: WorkbenchAction): WorkflowCanvasMetadata {
  if (action.type === 'set-active') return { ...state, activeWorkflowId: action.workflowId }
  if (action.type === 'replace') return action.metadata
  if (action.type === 'upsert') return { ...state, workflows: state.workflows.map((workflow) => workflow.id === action.workflow.id ? action.workflow : workflow) }
  if (action.type === 'add') return { ...state, activeWorkflowId: action.workflow.id, workflows: [...state.workflows, action.workflow] }
  const workflows = state.workflows.filter((workflow) => workflow.id !== action.workflowId)
  const nextWorkflows = workflows.length > 0 ? workflows : [createEmptyWorkflow()]
  const activeWorkflowId = state.activeWorkflowId === action.workflowId ? nextWorkflows[0].id : state.activeWorkflowId
  return { ...state, activeWorkflowId, workflows: nextWorkflows }
}

type WorkflowShortcutState = {
  paletteOpen: boolean
  mode: WorkbenchMode
  selectedNodeIds: string[]
  selectedEdgeId: string | null
  onTogglePalette: () => void
  onUndo: () => void
  onRedo: () => void
  onDeleteNodes: (nodeIds: string[]) => void
  onDeleteEdge: (edgeId: string) => void
  onClearSelection: () => void
}

/** 全局快捷键：⌘K 命令面板、⌘Z 撤销、Delete 删除、Esc 取消选中。 */
function useWorkflowShortcuts(state: WorkflowShortcutState) {
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = stateRef.current
      const target = event.target
      const typing = target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        current.onTogglePalette()
        return
      }
      if (current.paletteOpen) return
      if (typing) return
      if (current.mode === 'edit' && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) current.onRedo()
        else current.onUndo()
        return
      }
      if (current.mode === 'edit' && (event.key === 'Delete' || event.key === 'Backspace')) {
        if (current.selectedEdgeId) {
          event.preventDefault()
          current.onDeleteEdge(current.selectedEdgeId)
          return
        }
        if (current.selectedNodeIds.length > 0) {
          event.preventDefault()
          current.onDeleteNodes(current.selectedNodeIds)
          return
        }
      }
      if (event.key === 'Escape') current.onClearSelection()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

interface WorkflowWorkbenchProps {
  initialMetadata: WorkflowCanvasMetadata
  initialRuns: WorkflowRunMetadata
  userId: string
}

export function WorkflowWorkbench({ initialMetadata, initialRuns, userId }: WorkflowWorkbenchProps) {
  const [metadata, dispatch] = useReducer(reducer, initialMetadata)
  const metadataRef = useRef(initialMetadata)
  const [historyInfo, setHistoryInfo] = useState({ canUndo: false, canRedo: false })
  const historyRef = useRef<{ past: WorkflowCanvasMetadata[]; future: WorkflowCanvasMetadata[] }>({ past: [], future: [] })
  const lastHistoryAtRef = useRef(0)
  const [runMetadata, setRunMetadata] = useState(initialRuns)
  const runMetadataRef = useRef(initialRuns)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [mode, setMode] = useState<WorkbenchMode>('edit')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [mobileView, setMobileView] = useState<'canvas' | 'rail' | 'inspector'>('canvas')
  const [railTab, setRailTab] = useState<WorkflowRailTab>('flows')
  const [generateOpen, setGenerateOpen] = useState(false)
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pendingDeleteWorkflow, setPendingDeleteWorkflow] = useState<WorkflowDocument | null>(null)
  const [saveState, setSaveState] = useState<WorkflowSaveState>({ pending: false, error: null })
  const [runSaveState, setRunSaveState] = useState<WorkflowRunSaveState>({ pending: false, error: null })
  const [executionStatus, setExecutionStatus] = useState<WorkflowAsyncStatus | null>(null)

  // 通知是瞬时的，保存态是持续的；两者分开，避免“已保存”被导入提示长期覆盖。
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 8000)
    return () => window.clearTimeout(timeout)
  }, [notice])
  const executionControllerRef = useRef<AbortController | null>(null)
  const executionKeyRef = useRef<string | null>(null)
  const saveCoordinator = useMemo(() => createWorkflowSaveCoordinator(async (nextMetadata) => {
    const { error } = await saveWorkflowCanvas(createClient(), userId, nextMetadata)
    return { error: error ? new Error(error) : null }
  }, 450, setSaveState), [userId])
  const runSaveCoordinator = useMemo(() => createWorkflowRunSaveCoordinator(async (nextRuns) => {
    const { error } = await persistWorkflowRuns(createClient(), userId, nextRuns)
    return { error: error ? new Error(error) : null }
  }, 450, setRunSaveState), [userId])
  useEffect(() => () => {
    saveCoordinator.dispose()
    runSaveCoordinator.dispose()
    executionControllerRef.current?.abort()
    executionKeyRef.current = null
  }, [runSaveCoordinator, saveCoordinator])
  const activeWorkflow = useMemo(() => metadata.workflows.find((workflow) => workflow.id === metadata.activeWorkflowId) ?? metadata.workflows[0], [metadata])
  // 选区只维护一个数组，Inspector 的主节点从数组末尾派生，避免两份选中态不同步。
  const selectedNodeId = selectedNodeIds[selectedNodeIds.length - 1] ?? null
  const selectedNode = activeWorkflow?.nodes.find((node) => node.id === selectedNodeId) ?? null
  const selectedEdge = activeWorkflow?.edges.find((edge) => edge.id === selectedEdgeId) ?? null
  const issues = useMemo(() => activeWorkflow ? validateWorkflow(activeWorkflow) : [], [activeWorkflow])
  const errorIssues = useMemo(() => issues.filter((issue) => issue.severity === 'error'), [issues])
  const activeRun = runMetadata.runs.find((run) => run.id === selectedRunId) ?? null
  const recoverableRuns = activeWorkflow ? runMetadata.runs.filter((run) => run.workflowId === activeWorkflow.id && (run.status === 'running' || run.status === 'waiting')) : []
  const workflowRuns = activeWorkflow ? runMetadata.runs.filter((run) => run.workflowId === activeWorkflow.id) : []
  const readOnly = mode !== 'edit'
  const changeMode = (nextMode: WorkbenchMode) => {
    if (nextMode !== 'edit') setSelectedEdgeId(null)
    if (nextMode !== 'run') {
      executionControllerRef.current?.abort()
      executionControllerRef.current = null
      executionKeyRef.current = null
      setExecutionStatus(null)
    }
    setMode(nextMode)
  }

  /** 只在可用状态变化时更新按钮状态，避免拖动时产生多余渲染。 */
  const syncHistoryInfo = (history: { past: WorkflowCanvasMetadata[]; future: WorkflowCanvasMetadata[] }) => {
    const next = { canUndo: history.past.length > 0, canRedo: history.future.length > 0 }
    setHistoryInfo((current) => current.canUndo === next.canUndo && current.canRedo === next.canRedo ? current : next)
  }

  /** 记录撤销快照；600ms 内的连续变更（拖动、连续输入）合并为一步。 */
  const recordHistory = (snapshot: WorkflowCanvasMetadata) => {
    const now = Date.now()
    const history = historyRef.current
    history.future = []
    if (now - lastHistoryAtRef.current > 600 || history.past.length === 0) {
      history.past.push(snapshot)
      if (history.past.length > 50) history.past.shift()
    }
    lastHistoryAtRef.current = now
    syncHistoryInfo(history)
  }

  const applyMetadata = (nextMetadata: WorkflowCanvasMetadata, options: { record?: boolean } = {}) => {
    if (options.record !== false) recordHistory(metadataRef.current)
    metadataRef.current = nextMetadata
    dispatch({ type: 'replace', metadata: nextMetadata })
    saveCoordinator.schedule(nextMetadata)
  }

  const applyAction = (action: WorkbenchAction, nextNotice: string | null = null) => {
    // 切换当前流程不进入撤销栈；其他增删改都可以撤销。
    applyMetadata(reducer(metadataRef.current, action), { record: action.type !== 'set-active' })
    setNotice(nextNotice)
  }

  const undo = () => {
    const history = historyRef.current
    const previous = history.past.pop()
    if (!previous) return
    history.future.push(metadataRef.current)
    lastHistoryAtRef.current = 0
    metadataRef.current = previous
    dispatch({ type: 'replace', metadata: previous })
    saveCoordinator.schedule(previous)
    setSelectedEdgeId(null)
    syncHistoryInfo(history)
    setNotice('已撤销上一步。')
  }

  const redo = () => {
    const history = historyRef.current
    const next = history.future.pop()
    if (!next) return
    history.past.push(metadataRef.current)
    lastHistoryAtRef.current = 0
    metadataRef.current = next
    dispatch({ type: 'replace', metadata: next })
    saveCoordinator.schedule(next)
    setSelectedEdgeId(null)
    syncHistoryInfo(history)
    setNotice('已重做。')
  }

  const { canUndo, canRedo } = historyInfo

  const updateActiveWorkflow = (workflow: WorkflowDocument) => applyMetadata({ ...metadataRef.current, workflows: metadataRef.current.workflows.map((item) => item.id === workflow.id ? workflow : item) })
  const createWorkflow = () => {
    if (readOnly) return
    applyAction({ type: 'add', workflow: createEmptyWorkflow(`我的流程 ${metadataRef.current.workflows.length + 1}`) })
    clearSelection()
    setMobileView('canvas')
  }
  const createFromTemplate = (templateId: string) => {
    if (readOnly) return
    const workflow = createTemplateWorkflow(templateId)
    if (!workflow) {
      setNotice('模板不存在，可能已被移除。')
      return
    }
    applyAction({ type: 'add', workflow }, `已载入模板「${workflow.name}」，可直接切到「运行」。`)
    clearSelection()
    setMobileView('canvas')
  }

  const downloadJson = (text: string, filename: string) => {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const handleExportWorkflow = () => {
    if (!activeWorkflow) return
    const safeName = activeWorkflow.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'workflow'
    downloadJson(serializeWorkflow(activeWorkflow), `${safeName}.json`)
    setNotice(`已导出「${activeWorkflow.name}」，可再次导入。`)
  }

  const handleExportAllWorkflows = () => {
    const workflows = metadataRef.current.workflows
    if (workflows.length === 0) return
    downloadJson(serializeWorkflowCollection(workflows, activeWorkflow?.id ?? null), `workflows-${new Date().toISOString().slice(0, 10)}.json`)
    setNotice(`已导出全部 ${workflows.length} 条流程。`)
  }

  const handleImportWorkflow = async (file: File) => {
    if (readOnly) return
    if (file.size > MAX_WORKFLOW_IMPORT_BYTES) {
      setNotice('文件超过 512KB，无法导入。')
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      setNotice('读取文件失败，请重试。')
      return
    }
    const result = parseWorkflowImport(text)
    if (!result.ok) {
      setNotice(result.error)
      return
    }
    const imported = result.workflows
    const nextMetadata: WorkflowCanvasMetadata = {
      version: 1,
      activeWorkflowId: imported[imported.length - 1].id,
      workflows: [...metadataRef.current.workflows, ...imported],
    }
    applyMetadata(nextMetadata)
    setSelectedNodeIds([])
    setSelectedEdgeId(null)
    setSelectedRunId(null)
    setNotice(`已导入 ${imported.length} 条流程，原流程保留。`)
  }
  const updateWithNotice = (action: WorkbenchAction, nextNotice: string | null) => {
    applyAction(action, nextNotice)
  }

  const applyRunMetadata = (nextRuns: WorkflowRunMetadata, selectedRun: WorkflowRun | null = null) => {
    runMetadataRef.current = nextRuns
    setRunMetadata(nextRuns)
    if (selectedRun) setSelectedRunId(selectedRun.id)
    runSaveCoordinator.schedule(nextRuns)
  }

  const persistRun = (nextRun: WorkflowRun) => applyRunMetadata(saveWorkflowRuns(runMetadataRef.current, nextRun), nextRun)

  const executeRun = (run: WorkflowRun, workflow: WorkflowDocument) => {
    executionControllerRef.current?.abort()
    const controller = new AbortController()
    executionControllerRef.current = controller
    const executionKey = `${run.id}:${run.currentNodeId ?? 'none'}:${Date.now()}`
    executionKeyRef.current = executionKey
    setExecutionStatus('executing')
    void advanceWorkflowAsync(run, workflow, async (input) => {
      const result = await executeWorkflowNode(input, controller.signal)
      return result.ok
        ? { ok: true, output: result.output, variables: result.variables, ...(result.usage ? { usage: result.usage } : {}) }
        : { ok: false, error: result.error, retryable: result.retryable }
    }, { onStatus: (status) => { if (executionKeyRef.current === executionKey) setExecutionStatus(status) }, signal: controller.signal }).then((nextRun) => {
      if (executionKeyRef.current !== executionKey) return
      setExecutionStatus(null)
      executionControllerRef.current = null
      persistRun(nextRun)
    }).catch(() => {
      if (executionKeyRef.current !== executionKey) return
      setExecutionStatus(null)
      executionControllerRef.current = null
      setNotice('AI 执行失败，请稍后重试。')
    })
  }

  const handleStartRun = (inputs: WorkflowValueMap) => {
    if (!activeWorkflow) return
    if (errorIssues.length > 0) {
      setNotice(errorIssues[0].message)
      return
    }
    const started = startWorkflow(activeWorkflow, inputs)
    persistRun(started)
    if (started.status === 'running') executeRun(started, activeWorkflow)
  }

  const handleResolveRun = (response: WorkflowValue) => {
    if (!activeWorkflow || !activeRun) return
    const resolved = resolveWaiting(activeRun, response, activeWorkflow)
    persistRun(resolved)
    if (resolved.status === 'running') executeRun(resolved, activeWorkflow)
  }

  const handleResumeRun = (runId: string) => {
    if (!activeWorkflow) return
    const run = runMetadataRef.current.runs.find((item) => item.id === runId)
    if (!run || run.workflowId !== activeWorkflow.id) return
    if (run.status !== 'running') {
      persistRun(run)
      return
    }
    persistRun(run)
    executeRun(run, activeWorkflow)
  }

  const handleCancelRun = () => {
    executionControllerRef.current?.abort()
    executionControllerRef.current = null
    executionKeyRef.current = null
    setExecutionStatus(null)
    if (activeRun) persistRun(cancelWorkflow(activeRun))
  }

  const handleRetryCurrentNode = () => {
    if (!activeWorkflow || !activeRun) return
    const retried = retryWorkflowNode(activeRun)
    if (retried === activeRun) return
    persistRun(retried)
    executeRun(retried, activeWorkflow)
  }

  const handleFollowErrorBranch = () => {
    if (!activeWorkflow || !activeRun) return
    const branched = followWorkflowError(activeRun, activeWorkflow)
    if (branched === activeRun) {
      setNotice('当前节点没有配置错误分支。')
      return
    }
    persistRun(branched)
    executeRun(branched, activeWorkflow)
  }

  const handleAddNode = (kind: WorkflowNodeKind, subtype: string, title: string) => {
    if (readOnly || !activeWorkflow) return
    const next = addNode(activeWorkflow, { kind, subtype, title, position: { x: 80 + activeWorkflow.nodes.length * 28, y: 100 + activeWorkflow.nodes.length * 22 } })
    updateActiveWorkflow(next)
    setSelectedEdgeId(null)
    setSelectedNodeIds([next.nodes[next.nodes.length - 1].id])
    setMobileView('canvas')
  }

  const handleRename = (workflowId: string, name: string) => {
    if (readOnly) return
    const workflow = metadataRef.current.workflows.find((item) => item.id === workflowId)
    if (workflow) updateActiveWorkflow({ ...workflow, name, updatedAt: new Date().toISOString() })
  }

  const handleDuplicate = (workflowId: string) => {
    if (readOnly) return
    const workflow = metadataRef.current.workflows.find((item) => item.id === workflowId)
    if (!workflow) return
    updateWithNotice({ type: 'add', workflow: duplicateWorkflow(workflow) }, '已复制流程，可继续编辑。')
    setSelectedNodeIds([])
    setSelectedEdgeId(null)
  }

  const handleDelete = (workflowId: string) => {
    if (readOnly) return
    const isLast = metadataRef.current.workflows.length <= 1
    updateWithNotice({ type: 'remove', workflowId }, isLast ? '已删除最后一个流程，已新建空白流程。' : '已删除流程，可用「撤销」恢复。')
    setSelectedNodeIds([])
    setSelectedEdgeId(null)
    setSelectedRunId(null)
  }

  const handleUpdateNode = (nodeId: string, patch: Partial<Pick<WorkflowNode, 'title' | 'description' | 'color' | 'execution' | 'config'>>) => {
    if (readOnly || !activeWorkflow) return
    updateActiveWorkflow(updateNode(activeWorkflow, nodeId, patch))
  }

  const handleUpdateNodeTitle = (nodeId: string, title: string) => handleUpdateNode(nodeId, { title })

  const handleDeleteNodes = (nodeIds: string[]) => {
    if (readOnly || !activeWorkflow || nodeIds.length === 0) return
    updateActiveWorkflow(removeNodes(activeWorkflow, nodeIds))
    setSelectedNodeIds([])
    setSelectedEdgeId(null)
    setNotice(nodeIds.length > 1 ? `已删除 ${nodeIds.length} 个节点，可用「撤销」恢复。` : '已删除节点，可用「撤销」恢复。')
  }

  const handleDeleteNode = (nodeId: string) => handleDeleteNodes([nodeId])

  const handleSelectEdge = (edgeId: string | null) => {
    setSelectedEdgeId(edgeId)
    if (edgeId) {
      setSelectedNodeIds([])
    }
  }

  const handleDeleteEdge = (edgeId: string) => {
    if (readOnly || !activeWorkflow) return
    updateActiveWorkflow(removeEdge(activeWorkflow, edgeId))
    setSelectedEdgeId(null)
    setNotice('已删除连线，可用「撤销」恢复。')
  }

  const handleUpdateEdge = (edgeId: string, label: string) => {
    if (readOnly || !activeWorkflow) return
    updateActiveWorkflow(updateEdgeLabel(activeWorkflow, edgeId, label))
  }

  const handleUpdateWorkflowMeta = (patch: WorkflowMetaPatch) => {
    if (readOnly || !activeWorkflow) return
    updateActiveWorkflow({ ...activeWorkflow, ...patch, updatedAt: new Date().toISOString() })
  }

  const handleDeleteRun = (runId: string) => {
    const run = runMetadataRef.current.runs.find((item) => item.id === runId)
    if (!run) return
    if (run.status === 'running' || run.status === 'waiting') {
      setNotice('运行中的记录不能删除，请先取消运行。')
      return
    }
    applyRunMetadata(removeWorkflowRun(runMetadataRef.current, runId))
    if (selectedRunId === runId) setSelectedRunId(null)
    setNotice('已删除运行记录。')
  }

  const handleSelectIssue = (issue: WorkflowIssue) => {
    if (mode === 'run' && executionStatus) {
      setNotice('运行进行中，结束后再定位问题。')
      return
    }
    if (mode !== 'edit') changeMode('edit')
    if (issue.nodeId) {
      setSelectedEdgeId(null)
      setSelectedNodeIds([issue.nodeId])
      return
    }
    if (issue.edgeId) {
      handleSelectEdge(issue.edgeId)
      return
    }
    setNotice(issue.message)
  }

  const clearSelection = () => {
    setSelectedNodeIds([])
    setSelectedEdgeId(null)
  }

  const togglePalette = () => setPaletteOpen((open) => !open)

  const toggleInspector = () => {
    const next = !inspectorOpen
    setInspectorOpen(next)
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1100px)').matches) {
      setMobileView(next ? 'inspector' : 'canvas')
    }
  }

  /* eslint-disable react-hooks/refs -- 这些回调只在用户执行命令时触发，不会在渲染期读取 ref */
  const paletteCommands: WorkflowCommand[] = []
  if (!readOnly) {
    for (const item of availableWorkflowNodes()) {
      paletteCommands.push({
        id: `node:${item.kind}:${item.subtype}`,
        label: `添加「${item.label}」`,
        group: '添加节点',
        keywords: `${item.kind} ${item.subtype} ${item.keywords ?? ''}`,
        run: () => handleAddNode(item.kind, item.subtype, item.label),
      })
    }
    for (const template of WORKFLOW_TEMPLATES) {
      paletteCommands.push({
        id: `template:${template.id}`,
        label: `载入模板「${template.name}」`,
        group: '模板',
        hint: template.category,
        keywords: template.description,
        run: () => createFromTemplate(template.id),
      })
    }
    paletteCommands.push(
      { id: 'flow:new', label: '新建空白流程', group: '流程', hint: '空白', run: createWorkflow },
      { id: 'ai:generate', label: '用 AI 生成流程', group: 'AI', hint: '一句话', keywords: '生成 智能 自然语言', run: () => setGenerateOpen(true) },
    )
  }
  paletteCommands.push(
    { id: 'mode:edit', label: '切换到编辑模式', group: '视图', run: () => changeMode('edit') },
    { id: 'mode:preview', label: '切换到预览模式', group: '视图', run: () => changeMode('preview') },
    { id: 'mode:run', label: '切换到运行模式', group: '视图', run: () => changeMode('run') },
    { id: 'view:fit', label: '适配画布', group: '视图', hint: '居中', run: () => { if (activeWorkflow) updateActiveWorkflow({ ...activeWorkflow, viewport: { x: 20, y: 20, zoom: 0.75 } }) } },
    { id: 'view:inspector', label: inspectorOpen ? '收起属性面板' : '展开属性面板', group: '视图', run: toggleInspector },
    { id: 'export:current', label: '导出当前流程', group: '数据', hint: 'JSON', run: handleExportWorkflow },
    { id: 'export:all', label: '导出全部流程', group: '数据', hint: '备份', run: handleExportAllWorkflows },
  )
  if (!readOnly) {
    paletteCommands.push(
      { id: 'edit:undo', label: '撤销', group: '编辑', hint: '⌘Z', run: undo },
      { id: 'edit:redo', label: '重做', group: '编辑', hint: '⇧⌘Z', run: redo },
    )
  }
  /* eslint-enable react-hooks/refs */

  useWorkflowShortcuts({
    paletteOpen,
    mode,
    selectedNodeIds,
    selectedEdgeId,
    onTogglePalette: togglePalette,
    onUndo: undo,
    onRedo: redo,
    onDeleteNodes: handleDeleteNodes,
    onDeleteEdge: handleDeleteEdge,
    onClearSelection: clearSelection,
  })

  const handleGeneratedWorkflow = (workflow: WorkflowDocument) => {
    if (readOnly) {
      setNotice('请先切到编辑模式，再生成流程。')
      return
    }
    const blocking = validateWorkflow(workflow).filter((issue) => issue.severity === 'error')
    if (blocking.length > 0) {
      setNotice(`AI 生成的流程未通过检查：${blocking[0].message}`)
      return
    }
    applyAction({ type: 'add', workflow }, `AI 已生成「${workflow.name}」，可直接编辑或运行。`)
    clearSelection()
    setSelectedRunId(null)
    setRailTab('flows')
    setMobileView('canvas')
    changeMode('edit')
  }

  const runReason = mode === 'run' && errorIssues.length > 0 ? errorIssues[0].message : null
  const saveLabel = saveState.error ? '保存失败，重试' : saveState.pending ? '保存中' : '已保存'

  return (
    <div className="sg-workflow-page" data-workflow-user={userId}>
      <header className="sg-workflow-topbar">
        <div className="sg-workflow-topbar__identity">
          <span className="sg-workflow-eyebrow">流程工作台</span>
          <div className="sg-workflow-topbar__title-row">
            <h1>{activeWorkflow?.name ?? '未命名流程'}</h1>
            <div className="sg-workflow-statusbar">
              {saveState.error ? (
                <button type="button" className="sg-workflow-status sg-workflow-status--error" role="status" onClick={() => saveCoordinator.retry()}>{saveLabel}</button>
              ) : (
                <span className="sg-workflow-status" role="status" title={saveLabel}>{saveLabel}</span>
              )}
              {notice ? <span className="sg-workflow-notice" aria-live="polite" title={notice}>{notice}</span> : null}
            </div>
          </div>
        </div>
        <div className="sg-workflow-topbar__actions">
          {issues.length > 0 ? (
            <button
              type="button"
              className={`sg-workflow-health-pill${errorIssues.length > 0 ? ' sg-workflow-health-pill--error' : ''}`}
              onClick={() => { setInspectorOpen(true); setMobileView('inspector') }}
              title="查看流程检查"
            >
              {errorIssues.length} 错误 · {issues.length - errorIssues.length} 提醒
            </button>
          ) : <span className="sg-workflow-health-pill sg-workflow-health-pill--ok">检查通过</span>}
          <div className="sg-workflow-mode-switch" role="group" aria-label="工作模式">
            <button type="button" aria-pressed={mode === 'edit'} onClick={() => changeMode('edit')}><Pencil aria-hidden size={14} />编辑</button>
            <button type="button" aria-pressed={mode === 'preview'} onClick={() => changeMode('preview')}><Eye aria-hidden size={14} />预览</button>
          </div>
          <button type="button" className="sg-workflow-run-cta" aria-pressed={mode === 'run'} onClick={() => changeMode('run')}><Play aria-hidden size={14} />运行</button>
          <button type="button" className="sg-workflow-topbar__icon" aria-label="打开命令面板" title="命令面板（⌘K）" onClick={togglePalette}><Command aria-hidden size={15} /><span>⌘K</span></button>
          <button type="button" className="sg-workflow-topbar__icon" aria-label={inspectorOpen ? '收起属性面板' : '展开属性面板'} aria-expanded={inspectorOpen} title={inspectorOpen ? '收起属性面板' : '展开属性面板'} onClick={toggleInspector}><PanelRight aria-hidden size={16} /></button>
        </div>
      </header>

      <div className={`sg-workflow-workspace${inspectorOpen ? '' : ' sg-workflow-workspace--inspector-closed'}`} data-mobile-view={mobileView}>
        {mobileView !== 'canvas' ? <button type="button" className="sg-workflow-mobile-scrim" aria-label="关闭面板" onClick={() => setMobileView('canvas')} /> : null}
        <WorkflowSidebar
          workflows={metadata.workflows}
          activeWorkflowId={activeWorkflow?.id ?? null}
          readOnly={readOnly}
          tab={railTab}
          onTabChange={setRailTab}
          onSelectWorkflow={(workflowId) => { applyAction({ type: 'set-active', workflowId }); clearSelection(); setSelectedRunId(null); setMobileView('canvas') }}
          onCreateWorkflow={createWorkflow}
          onCreateTemplate={createFromTemplate}
          onImportWorkflow={(file) => { void handleImportWorkflow(file) }}
          onExportWorkflow={handleExportWorkflow}
          onExportAllWorkflows={handleExportAllWorkflows}
          onRenameWorkflow={handleRename}
          onDuplicateWorkflow={handleDuplicate}
          onDeleteWorkflow={(workflowId) => {
            if (readOnly) return
            const target = metadataRef.current.workflows.find((workflow) => workflow.id === workflowId)
            if (target) setPendingDeleteWorkflow(target)
          }}
          onAddNode={handleAddNode}
          onOpenPalette={togglePalette}
          onOpenGenerate={() => setGenerateOpen(true)}
        />

        <main className={`sg-workflow-stage${mode === 'run' ? ' sg-workflow-stage--running' : ''}`} aria-label="流程画布">
          {activeWorkflow?.nodes.length ? (
            <WorkflowCanvas
              workflow={activeWorkflow}
              selectedNodeIds={selectedNodeIds}
              selectedEdgeId={selectedEdgeId}
              mode={mode}
              canUndo={canUndo}
              canRedo={canRedo}
              onSelectNode={(nodeId, additive) => {
                setSelectedEdgeId(null)
                setSelectedNodeIds((current) => additive ? (current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId]) : [nodeId])
              }}
              onClearSelection={clearSelection}
              onSelectEdge={handleSelectEdge}
              onDeleteEdge={handleDeleteEdge}
              onUpdateWorkflow={updateActiveWorkflow}
              onUpdateNodeTitle={handleUpdateNodeTitle}
              onRunBlock={setNotice}
              onUndo={undo}
              onRedo={redo}
              onOpenPalette={togglePalette}
            />
          ) : (
            <div className="sg-workflow-empty-canvas">
              <strong>从一个想法开始</strong>
              <span>从侧栏选择节点，或载入一条完整示例流程。</span>
              <div className="sg-workflow-empty-canvas__actions">
                <Button type="button" onClick={createWorkflow} disabled={readOnly}>新建空白流程</Button>
                <Button type="button" variant="secondary" onClick={() => createFromTemplate('content')} disabled={readOnly}>载入示例流程</Button>
                <Button type="button" variant="secondary" onClick={() => setGenerateOpen(true)} disabled={readOnly}>AI 生成</Button>
              </div>
              {readOnly ? <span className="sg-workflow-empty-canvas__hint">切换到「编辑」后可以新建或生成流程。</span> : null}
            </div>
          )}

          {mode === 'run' && activeWorkflow ? (
            <div className="sg-workflow-run-drawer" aria-label="运行面板">
              <WorkflowPlayer
                key={`${activeWorkflow.id}:${activeRun?.id ?? 'new'}:${activeRun?.waiting?.nodeId ?? ''}`}
                workflow={activeWorkflow}
                run={activeRun}
                runs={workflowRuns}
                recoverableRuns={recoverableRuns}
                onSelectRun={setSelectedRunId}
                onDeleteRun={handleDeleteRun}
                onStart={handleStartRun}
                onResolve={handleResolveRun}
                onResume={handleResumeRun}
                onCancel={handleCancelRun}
                onRetrySave={() => runSaveCoordinator.retry()}
                saveError={runSaveState.error}
                executionStatus={executionStatus}
                canRetryCurrentNode={Boolean(activeRun?.currentNodeId && activeWorkflow.nodes.some((node) => node.id === activeRun.currentNodeId && node.kind === 'ai' && node.execution.mode === 'configured' && node.execution.provider === 'ai'))}
                canFollowErrorBranch={Boolean(activeRun?.currentNodeId && activeWorkflow.edges.some((edge) => edge.source.nodeId === activeRun.currentNodeId && edge.source.portId === 'error'))}
                onRetryCurrentNode={handleRetryCurrentNode}
                onFollowErrorBranch={handleFollowErrorBranch}
                startBlockReason={runReason}
              />
            </div>
          ) : null}
        </main>

        <div className={`sg-workflow-inspector-shell${inspectorOpen ? '' : ' sg-workflow-inspector-shell--closed'}`}>
          {inspectorOpen ? (
            <WorkflowInspector
              node={selectedNode}
              edge={selectedEdge}
              workflow={activeWorkflow ?? null}
              readOnly={readOnly}
              onUpdateNode={handleUpdateNode}
              onUpdateWorkflow={handleUpdateWorkflowMeta}
              onUpdateEdge={handleUpdateEdge}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              issues={issues}
              onSelectIssue={handleSelectIssue}
            />
          ) : null}
        </div>
      </div>

      <nav className="sg-workflow-mobile-tabs" aria-label="移动端视图">
        {([
          ['canvas', '画布'],
          ['flows', '流程'],
          ['nodes', '节点'],
          ['templates', '模板'],
          ['inspector', '属性'],
        ] as const).map(([view, label]) => {
          const active = view === 'canvas' || view === 'inspector'
            ? mobileView === view
            : mobileView === 'rail' && railTab === view
          return (
            <button
              key={view}
              type="button"
              aria-pressed={active}
              className={active ? 'is-active' : undefined}
              onClick={() => {
                if (view === 'canvas') setMobileView('canvas')
                else if (view === 'inspector') { setInspectorOpen(true); setMobileView('inspector') }
                else { setRailTab(view); setMobileView('rail') }
              }}
            >{label}</button>
          )
        })}
      </nav>

      <WorkflowCommandPalette open={paletteOpen} commands={paletteCommands} onClose={() => setPaletteOpen(false)} />
      <WorkflowGenerateDialog open={generateOpen} onClose={() => setGenerateOpen(false)} onGenerated={handleGeneratedWorkflow} />

      <AlertDialog open={pendingDeleteWorkflow !== null} onOpenChange={(open) => { if (!open) setPendingDeleteWorkflow(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除流程？</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDeleteWorkflow
                ? `「${pendingDeleteWorkflow.name}」包含 ${pendingDeleteWorkflow.nodes.length} 个节点，删除后可用工具栏「撤销」恢复。`
                : '删除后可用工具栏「撤销」恢复。'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(event) => {
                event.preventDefault()
                if (pendingDeleteWorkflow) handleDelete(pendingDeleteWorkflow.id)
                setPendingDeleteWorkflow(null)
              }}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
