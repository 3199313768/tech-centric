import { duplicateWorkflow } from './graph'
import { normalizeWorkflowCanvas } from './normalize'
import type { WorkflowCanvasMetadata, WorkflowDocument } from './types'

export const MAX_WORKFLOW_IMPORT_BYTES = 512 * 1024
export const MAX_WORKFLOW_IMPORT_COUNT = 20
/** 导出文件里标记来源，方便外部工具识别；导入时会被正常忽略。 */
export const WORKFLOW_EXPORT_SOURCE = 'tech-centric-workflow'

export type WorkflowExportOptions = {
  /** 测试或脚本可注入固定时间；默认使用当前时间。 */
  exportedAt?: string
}

export type WorkflowImportEntry = {
  /** 重新生成 ID 后、准备写入画布的流程。 */
  workflow: WorkflowDocument
  /** 文件里的原始流程 ID，用于判断 ID 冲突（导入后 ID 会重排）。 */
  sourceId: string
  /** 文件里的流程名称，用于判断重名冲突。 */
  sourceName: string
}

export type WorkflowImportResult =
  | { ok: true; workflows: WorkflowDocument[]; entries: WorkflowImportEntry[] }
  | { ok: false; error: string }

export type WorkflowImportMode = 'copy' | 'overwrite'
export type WorkflowImportConflictReason = 'id' | 'name'
export type WorkflowImportConflict = {
  entry: WorkflowImportEntry
  existing: WorkflowDocument
  reasons: WorkflowImportConflictReason[]
}

export type WorkflowImportMergeResult = {
  metadata: WorkflowCanvasMetadata
  /** 本次处理的流程条数（包含覆盖与新增）。 */
  imported: number
  overwritten: number
  renamed: number
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function resolveExportedAt(options?: WorkflowExportOptions): string {
  return options?.exportedAt ?? new Date().toISOString()
}

/** 导出为可读 JSON；下载内容就是一条可再次导入的流程，并带上导出时间等元信息。 */
export function serializeWorkflow(workflow: WorkflowDocument, options?: WorkflowExportOptions): string {
  return `${JSON.stringify({
    ...workflow,
    exportedAt: resolveExportedAt(options),
    exportedFrom: WORKFLOW_EXPORT_SOURCE,
  }, null, 2)}\n`
}

/** 导出画布里的全部流程，作为备份或迁移文件。 */
export function serializeWorkflowCollection(
  workflows: WorkflowDocument[],
  activeWorkflowId: string | null = workflows[0]?.id ?? null,
  options?: WorkflowExportOptions,
): string {
  return `${JSON.stringify({
    version: 1,
    exportedAt: resolveExportedAt(options),
    exportedFrom: WORKFLOW_EXPORT_SOURCE,
    activeWorkflowId,
    workflows,
  }, null, 2)}\n`
}

/**
 * 解析导入文件，只接受「单条流程」或「{ workflows: [...] }」两种结构。
 * 导入时重新生成流程、节点和连线 ID，避免和现有画布冲突。
 * 同时保留文件里的原始 ID / 名称，供上层判断冲突并让用户选择覆盖还是新建副本。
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
  const entries: WorkflowImportEntry[] = []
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
    const workflow = { ...imported, name: normalized.name, description: normalized.description }
    workflows.push(workflow)
    entries.push({
      workflow,
      sourceId: typeof item.id === 'string' ? item.id.trim() : '',
      sourceName: normalized.name,
    })
  }
  return { ok: true, workflows, entries }
}

function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase()
}

function findExistingMatch(entry: WorkflowImportEntry, workflows: WorkflowDocument[]): WorkflowDocument | undefined {
  if (entry.sourceId) {
    const byId = workflows.find((workflow) => workflow.id === entry.sourceId)
    if (byId) return byId
  }
  return workflows.find((workflow) => normalizeName(workflow.name) === normalizeName(entry.sourceName))
}

/**
 * 找出导入文件与当前画布的重名 / ID 冲突。
 * 导入后的流程 ID 已经重排，所以这里比较的是文件里的原始 ID。
 */
export function findWorkflowImportConflicts(
  entries: WorkflowImportEntry[],
  workflows: WorkflowDocument[],
): WorkflowImportConflict[] {
  const conflicts: WorkflowImportConflict[] = []
  for (const entry of entries) {
    const byId = entry.sourceId
      ? workflows.find((workflow) => workflow.id === entry.sourceId) ?? null
      : null
    const byName = workflows.find((workflow) => normalizeName(workflow.name) === normalizeName(entry.sourceName)) ?? null
    const existing = byId ?? byName
    if (!existing) continue
    const reasons: WorkflowImportConflictReason[] = []
    if (byId) reasons.push('id')
    if (byName) reasons.push('name')
    conflicts.push({ entry, existing, reasons })
  }
  return conflicts
}

function isNameTaken(workflows: WorkflowDocument[], name: string, excludeId?: string): boolean {
  const target = normalizeName(name)
  return workflows.some((workflow) => workflow.id !== excludeId && normalizeName(workflow.name) === target)
}

/** 重名时生成「原名 副本」「原名 副本 2」……确保列表里能区分。 */
function uniqueWorkflowName(base: string, workflows: WorkflowDocument[], excludeId?: string): string {
  if (!isNameTaken(workflows, base, excludeId)) return base
  const root = `${base} 副本`
  if (!isNameTaken(workflows, root, excludeId)) return root
  let index = 2
  while (isNameTaken(workflows, `${root} ${index}`, excludeId)) index += 1
  return `${root} ${index}`
}

/**
 * 把导入条目合并进现有画布。
 *
 * - copy：全部作为新流程追加；重名时自动改名为「副本」，绝不覆盖。
 * - overwrite：优先按原始 ID、其次按名称匹配现有流程；替换内容时保留现有
 *   流程 ID，确保已有运行记录仍然指向同一条流程。未匹配的条目正常新增。
 */
export function mergeWorkflowImport(
  metadata: WorkflowCanvasMetadata,
  entries: WorkflowImportEntry[],
  mode: WorkflowImportMode,
): WorkflowImportMergeResult {
  let workflows = [...metadata.workflows]
  let activeWorkflowId = metadata.activeWorkflowId
  let overwritten = 0
  let renamed = 0

  for (const entry of entries) {
    const matched = mode === 'overwrite' ? findExistingMatch(entry, workflows) : undefined
    if (matched) {
      const name = isNameTaken(workflows, entry.workflow.name, matched.id)
        ? uniqueWorkflowName(entry.workflow.name, workflows, matched.id)
        : entry.workflow.name
      const replacement: WorkflowDocument = { ...entry.workflow, id: matched.id, name }
      workflows = workflows.map((workflow) => workflow.id === matched.id ? replacement : workflow)
      activeWorkflowId = matched.id
      overwritten += 1
      if (name !== entry.workflow.name) renamed += 1
      continue
    }

    const name = uniqueWorkflowName(entry.workflow.name, workflows)
    const added: WorkflowDocument = { ...entry.workflow, name }
    workflows = [...workflows, added]
    activeWorkflowId = added.id
    if (name !== entry.workflow.name) renamed += 1
  }

  return {
    metadata: { version: 1, activeWorkflowId, workflows },
    imported: entries.length,
    overwritten,
    renamed,
  }
}
