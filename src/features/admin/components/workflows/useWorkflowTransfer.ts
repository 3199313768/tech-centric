'use client'

import { MAX_WORKFLOW_IMPORT_BYTES, parseWorkflowImport, serializeWorkflow, serializeWorkflowCollection } from '@/features/studio/workflows/transfer'
import type { WorkflowCanvasMetadata, WorkflowDocument } from '@/features/studio/workflows/types'

interface WorkflowTransferOptions {
  readOnly: boolean
  getMetadata: () => WorkflowCanvasMetadata
  getActiveWorkflow: () => WorkflowDocument | null
  applyMetadata: (metadata: WorkflowCanvasMetadata) => void
  onImported: () => void
  setNotice: (message: string | null) => void
}

function downloadJson(text: string, filename: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

/** 流程导入/导出：文件读取、大小限制和 ID 重排都在这里，Workbench 只负责调度。 */
export function useWorkflowTransfer({ readOnly, getMetadata, getActiveWorkflow, applyMetadata, onImported, setNotice }: WorkflowTransferOptions) {
  const handleExportWorkflow = () => {
    const workflow = getActiveWorkflow()
    if (!workflow) return
    const safeName = workflow.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'workflow'
    downloadJson(serializeWorkflow(workflow), `${safeName}.json`)
    setNotice(`已导出「${workflow.name}」，可再次导入。`)
  }

  const handleExportAllWorkflows = () => {
    const { workflows } = getMetadata()
    if (workflows.length === 0) return
    downloadJson(serializeWorkflowCollection(workflows, getActiveWorkflow()?.id ?? null), `workflows-${new Date().toISOString().slice(0, 10)}.json`)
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
    applyMetadata({
      version: 1,
      activeWorkflowId: imported[imported.length - 1].id,
      workflows: [...getMetadata().workflows, ...imported],
    })
    onImported()
    setNotice(`已导入 ${imported.length} 条流程，原流程保留。`)
  }

  return { handleExportWorkflow, handleExportAllWorkflows, handleImportWorkflow }
}
