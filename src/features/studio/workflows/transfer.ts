import { duplicateWorkflow } from './graph'
import { normalizeWorkflowCanvas } from './normalize'
import type { WorkflowDocument } from './types'

export const MAX_WORKFLOW_IMPORT_BYTES = 512 * 1024
export const MAX_WORKFLOW_IMPORT_COUNT = 20

export type WorkflowImportResult = { ok: true; workflows: WorkflowDocument[] } | { ok: false; error: string }

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
}

/** 导出为可读 JSON；下载内容就是一条可再次导入的流程。 */
export function serializeWorkflow(workflow: WorkflowDocument): string {
  return `${JSON.stringify(workflow, null, 2)}\n`
}

/** 导出画布里的全部流程，作为备份或迁移文件。 */
export function serializeWorkflowCollection(workflows: WorkflowDocument[], activeWorkflowId: string | null = workflows[0]?.id ?? null): string {
  return `${JSON.stringify({ version: 1, activeWorkflowId, workflows }, null, 2)}\n`
}

/**
 * 解析导入文件，只接受「单条流程」或「{ workflows: [...] }」两种结构。
 * 导入时重新生成流程、节点和连线 ID，避免和现有画布冲突。
 */
export function parseWorkflowImport(text: string): WorkflowImportResult {
  if (text.length > MAX_WORKFLOW_IMPORT_BYTES) return { ok: false, error: '文件超过 512KB，无法导入。' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: '文件不是有效的 JSON。' }
  }
  const record = asRecord(parsed)
  if (!record) return { ok: false, error: '文件内容不是流程对象。' }

  const rawWorkflows = Array.isArray(record.workflows) ? record.workflows : [record]
  if (rawWorkflows.length === 0) return { ok: false, error: '文件里没有流程。' }
  if (rawWorkflows.length > MAX_WORKFLOW_IMPORT_COUNT) return { ok: false, error: `一次最多导入 ${MAX_WORKFLOW_IMPORT_COUNT} 条流程。` }

  const workflows: WorkflowDocument[] = []
  for (const raw of rawWorkflows) {
    const item = asRecord(raw)
    if (!item || !Array.isArray(item.nodes)) return { ok: false, error: '文件不是有效的流程：缺少 nodes 数组。' }
    const normalized = normalizeWorkflowCanvas({
      version: 1,
      activeWorkflowId: typeof item.id === 'string' ? item.id : null,
      workflows: [item],
    }).workflows[0]
    if (Array.isArray(item.nodes) && item.nodes.length > 0 && normalized.nodes.length === 0) {
      return { ok: false, error: '文件里的节点结构无效，无法导入。' }
    }
    // 复制一份并重新生成 ID；保留原名称和说明，不带“副本”后缀。
    const imported = duplicateWorkflow(normalized)
    workflows.push({ ...imported, name: normalized.name, description: normalized.description })
  }
  return { ok: true, workflows }
}
