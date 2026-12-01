'use client'

import { useState } from 'react'
import {
  MAX_WORKFLOW_IMPORT_BYTES,
  findWorkflowImportConflicts,
  mergeWorkflowImport,
  parseWorkflowImport,
  serializeWorkflow,
  serializeWorkflowCollection,
} from '@/features/studio/workflows/transfer'
import type { WorkflowCanvasMetadata, WorkflowDocument } from '@/features/studio/workflows/types'
import type { WorkflowImportConflict, WorkflowImportEntry, WorkflowImportMode } from '@/features/studio/workflows/transfer'

interface WorkflowTransferOptions {
  readOnly: boolean
  getMetadata: () => WorkflowCanvasMetadata
  getActiveWorkflow: () => WorkflowDocument | null
  applyMetadata: (metadata: WorkflowCanvasMetadata) => void
  onImported: () => void
  setNotice: (message: string | null) => void
}

/** 等待用户选择「新建副本 / 覆盖」的导入批次。 */
export interface PendingWorkflowImport {
  entries: WorkflowImportEntry[]
  conflicts: WorkflowImportConflict[]
  fileName: string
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

/** 流程导入/导出：文件读取、大小限制、冲突判断和 ID 重排都在这里，Workbench 只负责调度。 */
export function useWorkflowTransfer({ readOnly, getMetadata, getActiveWorkflow, applyMetadata, onImported, setNotice }: WorkflowTransferOptions) {
  const [pendingImport, setPendingImport] = useState<PendingWorkflowImport | null>(null)

  const handleExportWorkflow = () => {
    const workflow = getActiveWorkflow()
    if (!workflow) return
    const safeName = workflow.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'workflow'
    downloadJson(serializeWorkflow(workflow), `${safeName}.json`)
    setNotice(`已导出「${workflow.name}」（含导出时间元信息），可再次导入。`)
  }

  const handleExportAllWorkflows = () => {
    const { workflows } = getMetadata()
    if (workflows.length === 0) return
    downloadJson(serializeWorkflowCollection(workflows, getActiveWorkflow()?.id ?? null), `workflows-${new Date().toISOString().slice(0, 10)}.json`)
    setNotice(`已导出全部 ${workflows.length} 条流程。`)
  }

  const applyImport = (entries: WorkflowImportEntry[], mode: WorkflowImportMode) => {
    const result = mergeWorkflowImport(getMetadata(), entries, mode)
    applyMetadata(result.metadata)
    onImported()
    if (result.overwritten > 0) {
      setNotice(`已导入 ${result.imported} 条流程，覆盖 ${result.overwritten} 条现有流程${result.renamed > 0 ? `，${result.renamed} 条因重名另存为副本` : ''}。`)
      return
    }
    if (result.renamed > 0) {
      setNotice(`已导入 ${result.imported} 条流程；${result.renamed} 条重名流程已另存为副本，原流程保留。`)
      return
    }
    setNotice(`已导入 ${result.imported} 条流程，原流程保留。`)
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
    const conflicts = findWorkflowImportConflicts(result.entries, getMetadata().workflows)
    if (conflicts.length > 0) {
      // 冲突不直接落库：先让用户明确选择保留原流程还是覆盖。
      setPendingImport({ entries: result.entries, conflicts, fileName: file.name })
      setNotice(`检测到 ${conflicts.length} 条流程与现有流程冲突，请选择导入方式。`)
      return
    }
    applyImport(result.entries, 'copy')
  }

  const resolveImportConflict = (mode: WorkflowImportMode) => {
    const pending = pendingImport
    if (!pending) return
    setPendingImport(null)
    applyImport(pending.entries, mode)
  }

  const cancelImportConflict = () => {
    setPendingImport(null)
    setNotice('已取消导入，原流程未改动。')
  }

  return {
    handleExportWorkflow,
    handleExportAllWorkflows,
    handleImportWorkflow,
    pendingImport,
    resolveImportConflict,
    cancelImportConflict,
  }
}
