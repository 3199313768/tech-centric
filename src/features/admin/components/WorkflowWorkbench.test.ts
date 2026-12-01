import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const pageSource = readFileSync('src/app/admin/workflows/page.tsx', 'utf8')
const componentSource = readFileSync('src/features/admin/components/workflows/WorkflowWorkbench.tsx', 'utf8')
const sidebarSource = readFileSync('src/features/admin/components/workflows/WorkflowSidebar.tsx', 'utf8')
const persistenceSource = readFileSync('src/features/admin/components/workflows/useWorkflowPersistence.ts', 'utf8')
const historySource = readFileSync('src/features/admin/components/workflows/useWorkflowHistory.ts', 'utf8')
const inspectorSource = [
  'src/features/admin/components/workflows/WorkflowInspector.tsx',
  'src/features/admin/components/workflows/WorkflowEdgeInspector.tsx',
  'src/features/admin/components/workflows/WorkflowSettingsInspector.tsx',
  'src/features/admin/components/workflows/WorkflowNodeInspector.tsx',
].map((file) => readFileSync(file, 'utf8')).join('\n')
const canvasSource = readFileSync('src/features/admin/components/workflows/WorkflowCanvas.tsx', 'utf8')
const nodeSource = readFileSync('src/features/admin/components/workflows/WorkflowNode.tsx', 'utf8')
const healthSource = readFileSync('src/features/admin/components/workflows/WorkflowHealth.tsx', 'utf8')
const commandSource = readFileSync('src/features/admin/components/workflows/WorkflowCommandPalette.tsx', 'utf8')
const minimapSource = readFileSync('src/features/admin/components/workflows/WorkflowMinimap.tsx', 'utf8')
const generateSource = readFileSync('src/features/admin/components/workflows/WorkflowGenerateDialog.tsx', 'utf8')
const topbarSource = readFileSync('src/features/admin/components/workflows/WorkflowTopbar.tsx', 'utf8')
const mobileTabsSource = readFileSync('src/features/admin/components/workflows/WorkflowMobileTabs.tsx', 'utf8')
const deleteDialogSource = readFileSync('src/features/admin/components/workflows/WorkflowDeleteDialog.tsx', 'utf8')
const importDialogSource = readFileSync('src/features/admin/components/workflows/WorkflowImportDialog.tsx', 'utf8')
const settingsSource = readFileSync('src/features/admin/components/workflows/WorkflowSettingsInspector.tsx', 'utf8')
const transferSource = readFileSync('src/features/studio/workflows/transfer.ts', 'utf8')
const workbenchSources = `${componentSource}\n${sidebarSource}\n${inspectorSource}\n${canvasSource}\n${nodeSource}\n${healthSource}\n${commandSource}\n${minimapSource}\n${generateSource}\n${topbarSource}\n${mobileTabsSource}\n${deleteDialogSource}`

describe('admin workflow entry', () => {
  it('normalizes metadata before rendering the client workbench', () => {
    expect(pageSource).toContain('normalizeWorkflowCanvas')
    expect(pageSource).toContain('normalizeWorkflowRuns')
    expect(pageSource).toContain('WorkflowWorkbench')
    expect(pageSource).toContain('readWorkflowState')
  })

  it('keeps workflow runs in a separate metadata payload', () => {
    expect(pageSource).toContain('initialRuns')
    expect(persistenceSource).toContain('saveWorkflowCanvas')
    expect(persistenceSource).toContain('persistWorkflowRuns')
    expect(componentSource).not.toContain('updateUser')
    expect(persistenceSource).toContain('createWorkflowRunSaveCoordinator')
  })

  it('exposes the first-phase workbench controls and inspector fields', () => {
    for (const label of ['编辑', '预览', '运行', '新建空白流程', '载入示例流程', '已保存']) {
      expect(workbenchSources).toContain(label)
    }
    for (const label of ['名称', '说明', '类型', '执行方式']) {
      expect(workbenchSources).toContain(label)
    }
    for (const label of ['系统提示词', 'Prompt 模板', '输出格式', '输出变量', '温度', '最大重试', '超时']) {
      expect(workbenchSources).toContain(label)
    }
    expect(inspectorSource).not.toContain('apiKey')
  })

  it('can load the template library and transfer workflows', () => {
    expect(componentSource).toContain('createFromTemplate')
    expect(componentSource).toContain('载入示例流程')
    expect(componentSource).toContain('handleImportWorkflow')
    expect(componentSource).toContain('handleExportWorkflow')
    for (const label of ['从模板开始', '导出当前流程', '导出全部流程', '导入流程 JSON', '未接入']) {
      expect(sidebarSource).toContain(label)
    }
    expect(sidebarSource).toContain('WORKFLOW_TEMPLATES')
  })

  it('supports AI workflow generation from a sentence', () => {
    for (const label of ['用一句话生成流程', '流程描述', '生成流程', '生成中', '用 AI 生成流程']) {
      expect(workbenchSources).toContain(label)
    }
    expect(componentSource).toContain('WorkflowGenerateDialog')
    expect(componentSource).toContain('handleGeneratedWorkflow')
    expect(generateSource).toContain('role="alert"')
  })

  it('supports automatic decision branching', () => {
    for (const label of ['判断方式', '人工选择', '自动条件', '条件表达式', '未识别变量']) {
      expect(workbenchSources).toContain(label)
    }
  })

  it('surfaces validation issues before running', () => {
    for (const label of ['流程检查', '个错误', 'validateWorkflow', 'startBlockReason']) {
      expect(workbenchSources).toContain(label)
    }
  })

  it('supports deleting nodes and edges plus editing workflow settings', () => {
    for (const label of ['删除节点', '删除连线', '连线属性', '流程设置', '新增输入', '入口节点', '运行输入']) {
      expect(workbenchSources).toContain(label)
    }
    expect(componentSource).toContain('removeNodes')
    expect(componentSource).toContain('removeEdge')
    expect(componentSource).toContain('handleUpdateWorkflowMeta')
    expect(historySource).toContain('const undo =')
    expect(historySource).toContain('const redo =')
  })

  it('exposes stable canvas controls and connection anchors', () => {
    for (const label of ['画布', '放大', '缩小', '适配画布', '撤销', '重做']) {
      expect(workbenchSources).toContain(label)
    }
    expect(workbenchSources).toContain('连接${side ===')
    expect(workbenchSources).toContain('sg-workflow-canvas--readonly')
    expect(workbenchSources).toContain('validateWorkflow')
  })

  it('implements the canvas-first redesign', () => {
    for (const label of ['sg-workflow-topbar', 'sg-workflow-run-drawer', 'WorkflowCommandPalette', 'data-mobile-view', 'sg-workflow-mobile-tabs']) {
      expect(workbenchSources).toContain(label)
    }
    expect(canvasSource).toContain('WorkflowMinimap')
    expect(canvasSource).toContain('sg-workflow-edge-popover')
    expect(sidebarSource).toContain('sg-workflow-rail-tabs')
    expect(commandSource).toContain('命令面板')
    expect(minimapSource).toContain('WorkflowMinimap')
  })

  it('keeps selection, save status, deletion and run controls as single sources of truth', () => {
    expect(componentSource).toContain('selectedNodeIds[selectedNodeIds.length - 1]')
    expect(componentSource).not.toContain('setSelectedNodeId(')
    expect(topbarSource).toContain('sg-workflow-statusbar')
    expect(topbarSource).toContain('sg-workflow-notice')
    expect(componentSource).toContain('pendingDeleteWorkflow')
    expect(deleteDialogSource).toContain('<AlertDialog')
    expect(deleteDialogSource).toContain('确认删除流程')
    expect(canvasSource).toContain('target.closest')
    expect(nodeSource).not.toContain('onClick={(event) => onSelect')
    expect(componentSource).toContain('key={`${activeWorkflow.id}')

    const playerSource = readFileSync('src/features/admin/components/workflows/WorkflowPlayer.tsx', 'utf8')
    expect(playerSource).toContain('className="sg-btn sg-btn--ghost" onClick={onCancel}>取消运行')
  })

  it('keeps the canvas-first topbar on Oxygen controls', () => {
    expect(componentSource).toContain("from '@oxygen-design/ui'")
    expect(topbarSource).toContain('sg-workflow-topbar')
    expect(componentSource).not.toContain('<PageHeader')
    expect(componentSource).not.toContain('sg-admin-eyebrow')
    expect(pageSource).toContain('StatusMessage')
    expect(pageSource).not.toContain('sg-admin-state')

    for (const sourcePart of [sidebarSource, inspectorSource, canvasSource, nodeSource]) {
      expect(sourcePart).not.toContain('@oxygen-design/')
    }
  })

  it('keeps the cold-start and run-readiness affordances', () => {
    for (const label of ['空白草稿', '添加「开始」节点', '载入示例', '运行前置检查', '新建副本', '覆盖现有流程']) {
      expect(`${workbenchSources}\n${importDialogSource}`).toContain(label)
    }
    expect(componentSource).toContain('createBlankWorkflow')
    expect(componentSource).toContain('getWorkflowRunReadiness')
    expect(componentSource).toContain('settingsFocusRequest')
    expect(componentSource).toContain('WorkflowImportDialog')
    expect(healthSource).toContain('sg-workflow-health--draft')
    expect(healthSource).toContain('onAddStartNode')
  })

  it('copies input placeholders and supports keyboard-safe rename', () => {
    expect(settingsSource).toContain('writeClipboard')
    expect(settingsSource).toContain('copyToken')
    expect(settingsSource).toContain('sg-workflow-settings__copy')
    expect(settingsSource).toContain('focusRequest')
    expect(settingsSource).toContain('sg-workflow-field--focus')

    expect(sidebarSource).toContain('renameSettledRef')
    expect(sidebarSource).toContain('cancelRename')
    expect(sidebarSource).toContain("event.key === 'Enter'")
    expect(sidebarSource).toContain("event.key === 'Escape'")
    expect(sidebarSource).not.toContain('>Aa<')
  })

  it('exports metadata and resolves import conflicts explicitly', () => {
    expect(transferSource).toContain('exportedAt')
    expect(transferSource).toContain('WORKFLOW_EXPORT_SOURCE')
    expect(transferSource).toContain('findWorkflowImportConflicts')
    expect(transferSource).toContain('mergeWorkflowImport')
    expect(importDialogSource).toContain("onResolve('copy')")
    expect(importDialogSource).toContain("onResolve('overwrite')")
  })
})
