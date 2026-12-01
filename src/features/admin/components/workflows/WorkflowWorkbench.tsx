'use client'

import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Button } from '@oxygen-design/ui'
import { addEdge, addNode, createBlankWorkflow, duplicateWorkflow, removeEdge, removeNodes, updateEdgeLabel, updateNode } from '@/features/studio/workflows/graph'
import { createTemplateWorkflow } from '@/features/studio/workflows/library'
import { removeWorkflowRun, saveWorkflowRuns } from '@/features/studio/workflows/runs'
import { executeWorkflowNode } from '@/features/studio/workflows/client/execution'
import { advanceWorkflowAsync, cancelWorkflow, failWorkflowRun, followWorkflowError, resolveWaiting, retryWorkflowNode, startWorkflow, type WorkflowAsyncStatus } from '@/features/studio/workflows/runtime'
import { getWorkflowRunReadiness, type WorkflowRunBlocker } from '@/features/studio/workflows/runReadiness'
import type { WorkflowCanvasMetadata, WorkflowDocument, WorkflowNode, WorkflowNodeKind, WorkflowRun, WorkflowRunMetadata, WorkflowValue, WorkflowValueMap } from '@/features/studio/workflows/types'
import { validateWorkflow, type WorkflowIssue } from '@/features/studio/workflows/validation'
import { WorkflowCommandPalette, type WorkflowCommand } from './WorkflowCommandPalette'
import { WorkflowDeleteDialog } from './WorkflowDeleteDialog'
import { WorkflowGenerateDialog } from './WorkflowGenerateDialog'
import { WorkflowImportDialog } from './WorkflowImportDialog'
import { WorkflowInspector, type WorkflowMetaPatch } from './WorkflowInspector'
import { WorkflowCanvas } from './WorkflowCanvas'
import { WorkflowMobileTabs } from './WorkflowMobileTabs'
import { WorkflowPlayer } from './WorkflowPlayer'
import { WorkflowSidebar, type WorkflowRailTab } from './WorkflowSidebar'
import { WorkflowTopbar } from './WorkflowTopbar'
import type { WorkflowSettingsFocusRequest } from './WorkflowSettingsInspector'
import { useWorkflowHistory } from './useWorkflowHistory'
import { useWorkflowPersistence } from './useWorkflowPersistence'
import { useWorkflowShortcuts, type WorkbenchMode } from './useWorkflowShortcuts'
import { useWorkflowTransfer } from './useWorkflowTransfer'
import { buildWorkflowCommands } from './workflowCommands'

type WorkbenchAction =
  | { type: 'set-active'; workflowId: string }
  | { type: 'replace'; metadata: WorkflowCanvasMetadata }
  | { type: 'add'; workflow: WorkflowDocument }
  | { type: 'remove'; workflowId: string }

function reducer(state: WorkflowCanvasMetadata, action: WorkbenchAction): WorkflowCanvasMetadata {
  if (action.type === 'set-active') return { ...state, activeWorkflowId: action.workflowId }
  if (action.type === 'replace') return action.metadata
  if (action.type === 'add') return { ...state, activeWorkflowId: action.workflow.id, workflows: [...state.workflows, action.workflow] }
  const workflows = state.workflows.filter((workflow) => workflow.id !== action.workflowId)
  const nextWorkflows = workflows.length > 0 ? workflows : [createBlankWorkflow()]
  const activeWorkflowId = state.activeWorkflowId === action.workflowId ? nextWorkflows[0].id : state.activeWorkflowId
  return { ...state, activeWorkflowId, workflows: nextWorkflows }
}

interface WorkflowWorkbenchProps {
  initialMetadata: WorkflowCanvasMetadata
  initialRuns: WorkflowRunMetadata
  userId: string
}

export function WorkflowWorkbench({ initialMetadata, initialRuns, userId }: WorkflowWorkbenchProps) {
  const [metadata, dispatch] = useReducer(reducer, initialMetadata)
  const metadataRef = useRef(initialMetadata)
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
  const [executionStatus, setExecutionStatus] = useState<WorkflowAsyncStatus | null>(null)
  const [settingsFocusRequest, setSettingsFocusRequest] = useState<WorkflowSettingsFocusRequest | null>(null)

  // 通知是瞬时的，保存态是持续的；两者分开，避免“已保存”被导入提示长期覆盖。
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 8000)
    return () => window.clearTimeout(timeout)
  }, [notice])
  const executionControllerRef = useRef<AbortController | null>(null)
  const executionKeyRef = useRef<string | null>(null)
  /** 当前执行中的流程 ID；删除流程时据此判断是否需要中止请求。 */
  const executionWorkflowIdRef = useRef<string | null>(null)
  const { saveState, runSaveState, saveCoordinator, runSaveCoordinator } = useWorkflowPersistence(userId)
  useEffect(() => () => {
    executionControllerRef.current?.abort()
    executionKeyRef.current = null
    executionWorkflowIdRef.current = null
  }, [])
  const activeWorkflow = useMemo(() => metadata.workflows.find((workflow) => workflow.id === metadata.activeWorkflowId) ?? metadata.workflows[0], [metadata])
  // 选区只维护一个数组，Inspector 的主节点从数组末尾派生，避免两份选中态不同步。
  const selectedNodeId = selectedNodeIds[selectedNodeIds.length - 1] ?? null
  const selectedNode = activeWorkflow?.nodes.find((node) => node.id === selectedNodeId) ?? null
  const selectedEdge = activeWorkflow?.edges.find((edge) => edge.id === selectedEdgeId) ?? null
  // 平移/缩放只会换 workflow 对象，nodes/edges/inputs/variables/settings 引用不变；
  // 用这些字段当依赖，避免每次 pointermove 都跑一遍全图校验。
  // eslint-disable-next-line react-hooks/exhaustive-deps -- validateWorkflow 不读 name/description/viewport
  const issues = useMemo(() => activeWorkflow ? validateWorkflow(activeWorkflow) : [], [activeWorkflow?.nodes, activeWorkflow?.edges, activeWorkflow?.inputs, activeWorkflow?.variables, activeWorkflow?.settings])
  const errorIssues = useMemo(() => issues.filter((issue) => issue.severity === 'error'), [issues])
  const isEmptyDraft = !activeWorkflow || activeWorkflow.nodes.length === 0
  // 运行前置条件只回答“点击运行会不会立刻失败”，并附带可操作的修复动作。
  const runReadiness = useMemo(() => activeWorkflow ? getWorkflowRunReadiness(activeWorkflow, issues) : null, [activeWorkflow, issues])
  const runBlockers = runReadiness?.blockers ?? []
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
      executionWorkflowIdRef.current = null
      setExecutionStatus(null)
    }
    setMode(nextMode)
  }

  /** 撤销/重做恢复快照时统一走这里：状态、ref、保存、选中态只在一处更新。 */
  const restoreHistoryMetadata = (nextMetadata: WorkflowCanvasMetadata, message: string) => {
    metadataRef.current = nextMetadata
    dispatch({ type: 'replace', metadata: nextMetadata })
    saveCoordinator.schedule(nextMetadata)
    setSelectedEdgeId(null)
    setNotice(message)
  }
  const { canUndo, canRedo, record: recordHistory, undo, redo } = useWorkflowHistory({
    getCurrent: () => metadataRef.current,
    onRestore: restoreHistoryMetadata,
  })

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

  const updateActiveWorkflow = (workflow: WorkflowDocument) => applyMetadata({ ...metadataRef.current, workflows: metadataRef.current.workflows.map((item) => item.id === workflow.id ? workflow : item) })
  const createWorkflow = () => {
    if (readOnly) return
    const workflow = createBlankWorkflow(`我的流程 ${metadataRef.current.workflows.length + 1}`)
    applyAction({ type: 'add', workflow }, '已创建空白流程并放入「开始」节点；选择任意节点会自动接在开始后面。')
    clearSelection()
    // 直接切到节点面板，减少“空白画布 → 找到节点入口”的一次跳转。
    setRailTab('nodes')
    setMobileView('rail')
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

  const {
    handleExportWorkflow,
    handleExportAllWorkflows,
    handleImportWorkflow,
    pendingImport,
    resolveImportConflict,
    cancelImportConflict,
  } = useWorkflowTransfer({
    readOnly,
    getMetadata: () => metadataRef.current,
    getActiveWorkflow: () => activeWorkflow ?? null,
    applyMetadata,
    onImported: () => {
      setSelectedNodeIds([])
      setSelectedEdgeId(null)
      setSelectedRunId(null)
    },
    setNotice,
  })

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
    executionWorkflowIdRef.current = workflow.id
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
      executionWorkflowIdRef.current = null
      persistRun(nextRun)
    }).catch(() => {
      if (executionKeyRef.current !== executionKey) return
      setExecutionStatus(null)
      executionControllerRef.current = null
      executionWorkflowIdRef.current = null
      // 执行器抛错时同步落库 failed，避免刷新后留下“运行中”的僵尸记录。
      persistRun(failWorkflowRun(run, 'AI 执行失败，请稍后重试。'))
      setNotice('AI 执行失败，请稍后重试。')
    })
  }

  const announceRunBlocked = (blockers: WorkflowRunBlocker[]) => {
    const first = blockers[0]
    if (!first) return
    setNotice(`暂时无法运行：${first.message}${blockers.length > 1 ? `（共 ${blockers.length} 项待处理）` : ''}`)
  }

  const handleStartRun = (inputs: WorkflowValueMap) => {
    if (!activeWorkflow) return
    if (runBlockers.length > 0) {
      announceRunBlocked(runBlockers)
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
    persistRun(run)
    // 只有 running 能继续推进；waiting 需要用户先 resolve，持久化后交由播放器展示。
    if (run.status === 'running') executeRun(run, activeWorkflow)
  }

  const handleCancelRun = () => {
    executionControllerRef.current?.abort()
    executionControllerRef.current = null
    executionKeyRef.current = null
    executionWorkflowIdRef.current = null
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

  /**
   * 真正的节点落图逻辑，不检查 readOnly。
   * 供普通编辑与「运行前置检查 → 添加开始节点」共用；后者会先切回编辑模式。
   */
  const appendNode = (kind: WorkflowNodeKind, subtype: string, title: string) => {
    if (!activeWorkflow) return
    const lastNode = activeWorkflow.nodes[activeWorkflow.nodes.length - 1]
    const position = lastNode
      ? { x: lastNode.position.x, y: lastNode.position.y + 170 }
      : { x: 240, y: 60 }
    let next = addNode(activeWorkflow, { kind, subtype, title, position })
    const added = next.nodes[next.nodes.length - 1]
    const startNode = activeWorkflow.nodes.find((node) => node.kind === 'control' && node.subtype === 'start')
    // 新建空白流程只剩一个开始节点时，把第一个新节点自动接上去，省掉一次手动拖线。
    const shouldAutoConnect = startNode
      && (kind !== 'control' || subtype !== 'start')
      && activeWorkflow.nodes.length === 1
      && activeWorkflow.edges.length === 0
      && activeWorkflow.settings.entryNodeId === startNode.id
      && added.inputs.length > 0
      && startNode.outputs.length > 0
    if (shouldAutoConnect) {
      next = addEdge(next, { nodeId: startNode.id, portId: startNode.outputs[0].id }, { nodeId: added.id, portId: added.inputs[0].id })
    }
    updateActiveWorkflow(next)
    setSelectedEdgeId(null)
    setSelectedNodeIds([added.id])
    setMobileView('canvas')
  }

  const handleAddNode = (kind: WorkflowNodeKind, subtype: string, title: string) => {
    if (readOnly) return
    appendNode(kind, subtype, title)
  }

  const handleRename = (workflowId: string, name: string) => {
    if (readOnly) return
    const workflow = metadataRef.current.workflows.find((item) => item.id === workflowId)
    // 名称没变就不写状态，避免一次失焦也产生保存/撤销记录。
    if (workflow && workflow.name !== name) updateActiveWorkflow({ ...workflow, name, updatedAt: new Date().toISOString() })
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
    // 删除正在执行的流程前先中止请求，并把它名下的 running/waiting 运行记录落成已取消，
    // 避免删除后继续消耗 AI 额度或留下孤立运行。
    if (executionWorkflowIdRef.current === workflowId) {
      executionControllerRef.current?.abort()
      executionControllerRef.current = null
      executionKeyRef.current = null
      executionWorkflowIdRef.current = null
      setExecutionStatus(null)
    }
    const runsToCancel = runMetadataRef.current.runs.filter((run) => run.workflowId === workflowId && (run.status === 'running' || run.status === 'waiting'))
    if (runsToCancel.length > 0) {
      let nextRuns = runMetadataRef.current
      for (const run of runsToCancel) nextRuns = saveWorkflowRuns(nextRuns, cancelWorkflow(run))
      applyRunMetadata(nextRuns)
    }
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

  /** 打开右侧属性面板；窄屏时直接切到属性视图，保证定位结果可见。 */
  const revealInspector = () => {
    setInspectorOpen(true)
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1100px)').matches) {
      setMobileView('inspector')
    }
  }

  const clearSelection = () => {
    setSelectedNodeIds([])
    setSelectedEdgeId(null)
  }

  const focusEntrySetting = () => {
    clearSelection()
    revealInspector()
    setSettingsFocusRequest({ target: 'entry', nonce: Date.now() })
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
      revealInspector()
      return
    }
    if (issue.edgeId) {
      handleSelectEdge(issue.edgeId)
      revealInspector()
      return
    }
    if (issue.code === 'missing-entry') {
      focusEntrySetting()
      setNotice('请在「流程设置」中选择入口节点。')
      return
    }
    revealInspector()
    setNotice(issue.message)
  }

  /** 点击顶栏「运行」时先说明缺什么，再切到运行面板展示完整的前置检查。 */
  const handleChangeMode = (nextMode: WorkbenchMode) => {
    if (nextMode === 'run' && runBlockers.length > 0) {
      setNotice(`运行前还需处理 ${runBlockers.length} 项：${runBlockers[0].message}`)
    }
    changeMode(nextMode)
  }

  /** 运行前置检查里的「去处理」：先回到编辑模式，再定位到对应节点或设置项。 */
  const handleFixRunBlocker = (blocker: WorkflowRunBlocker) => {
    if (mode === 'run' && executionStatus) {
      setNotice('运行进行中，结束后再处理前置条件。')
      return
    }
    if (blocker.action === 'add-start') {
      if (mode !== 'edit') changeMode('edit')
      appendNode('control', 'start', '开始')
      setNotice('已添加「开始」节点，并设为流程入口。')
      return
    }
    if (blocker.action === 'open-settings') {
      if (mode !== 'edit') changeMode('edit')
      focusEntrySetting()
      setNotice('请在「流程设置」中选择入口节点。')
      return
    }
    if (blocker.action === 'select-node' && blocker.nodeId) {
      if (mode !== 'edit') changeMode('edit')
      setSelectedEdgeId(null)
      setSelectedNodeIds([blocker.nodeId])
      revealInspector()
      return
    }
    if (mode !== 'edit') changeMode('edit')
    revealInspector()
    setNotice(blocker.message)
  }

  const togglePalette = () => setPaletteOpen((open) => !open)

  const toggleInspector = () => {
    const next = !inspectorOpen
    setInspectorOpen(next)
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1100px)').matches) {
      setMobileView(next ? 'inspector' : 'canvas')
    }
  }

  const handleFitView = () => {
    if (!activeWorkflow) return
    updateActiveWorkflow({ ...activeWorkflow, viewport: { x: 20, y: 20, zoom: 0.75 } })
  }

  const paletteCommands = useMemo(() => buildWorkflowCommands({ readOnly, inspectorOpen }), [inspectorOpen, readOnly])

  const runPaletteCommand = (command: WorkflowCommand) => {
    const { data } = command
    if (data.kind === 'node') {
      handleAddNode(data.nodeKind, data.subtype, data.title)
      return
    }
    if (data.kind === 'template') {
      createFromTemplate(data.templateId)
      return
    }
    if (data.kind === 'mode') {
      changeMode(data.mode)
      return
    }
    switch (data.action) {
      case 'new-flow': createWorkflow(); return
      case 'generate': setGenerateOpen(true); return
      case 'fit': handleFitView(); return
      case 'toggle-inspector': toggleInspector(); return
      case 'export-current': handleExportWorkflow(); return
      case 'export-all': handleExportAllWorkflows(); return
      case 'undo': undo(); return
      case 'redo': redo(); return
    }
  }

  useWorkflowShortcuts({
    modalOpen: paletteOpen || generateOpen || pendingDeleteWorkflow !== null || pendingImport !== null,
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

  const startBlockReason = runBlockers.length > 0 ? `还差 ${runBlockers.length} 项前置条件，处理后即可开始。` : null
  const saveLabel = saveState.error ? '保存失败，重试' : saveState.pending ? '保存中' : '已保存'

  return (
    <div className="sg-workflow-page" data-workflow-user={userId}>
      <WorkflowTopbar
        name={activeWorkflow?.name ?? '未命名流程'}
        saveLabel={saveLabel}
        saveError={saveState.error}
        notice={notice}
        issueCount={issues.length}
        errorCount={errorIssues.length}
        draft={isEmptyDraft}
        mode={mode}
        inspectorOpen={inspectorOpen}
        onRetrySave={() => saveCoordinator.retry()}
        onChangeMode={handleChangeMode}
        onOpenHealth={revealInspector}
        onTogglePalette={togglePalette}
        onToggleInspector={toggleInspector}
      />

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
              <strong>空白草稿</strong>
              <span>先添加一个「开始」节点，或载入示例流程 / 让 AI 生成一条完整流程。</span>
              <div className="sg-workflow-empty-canvas__actions">
                <Button type="button" onClick={() => appendNode('control', 'start', '开始')} disabled={readOnly}>添加「开始」节点</Button>
                <Button type="button" variant="secondary" onClick={() => createFromTemplate('content')} disabled={readOnly}>载入示例流程</Button>
                <Button type="button" variant="secondary" onClick={() => setGenerateOpen(true)} disabled={readOnly}>AI 生成</Button>
              </div>
              {readOnly ? <span className="sg-workflow-empty-canvas__hint">切换到「编辑」后可以继续编排或生成流程。</span> : null}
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
                startBlockReason={startBlockReason}
                startBlockers={runBlockers}
                onFixBlocker={handleFixRunBlocker}
                onStartBlocked={() => announceRunBlocked(runBlockers)}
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
              focusRequest={settingsFocusRequest}
              onUpdateNode={handleUpdateNode}
              onUpdateWorkflow={handleUpdateWorkflowMeta}
              onUpdateEdge={handleUpdateEdge}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              issues={issues}
              onSelectIssue={handleSelectIssue}
              onAddStartNode={() => { if (!readOnly) appendNode('control', 'start', '开始') }}
              onLoadExample={() => createFromTemplate('content')}
              onOpenGenerate={() => setGenerateOpen(true)}
            />
          ) : null}
        </div>
      </div>

      <WorkflowMobileTabs
        mobileView={mobileView}
        railTab={railTab}
        onSelect={(view) => {
          if (view === 'canvas') setMobileView('canvas')
          else if (view === 'inspector') { setInspectorOpen(true); setMobileView('inspector') }
          else { setRailTab(view); setMobileView('rail') }
        }}
      />

      <WorkflowCommandPalette open={paletteOpen} commands={paletteCommands} onClose={() => setPaletteOpen(false)} onRun={runPaletteCommand} />
      <WorkflowGenerateDialog open={generateOpen} onClose={() => setGenerateOpen(false)} onGenerated={handleGeneratedWorkflow} />
      <WorkflowImportDialog pending={pendingImport} onCancel={cancelImportConflict} onResolve={resolveImportConflict} />

      <WorkflowDeleteDialog
        workflow={pendingDeleteWorkflow}
        onCancel={() => setPendingDeleteWorkflow(null)}
        onConfirm={() => {
          if (pendingDeleteWorkflow) handleDelete(pendingDeleteWorkflow.id)
          setPendingDeleteWorkflow(null)
        }}
      />
    </div>
  )
}
