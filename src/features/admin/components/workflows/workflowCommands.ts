import { availableWorkflowNodes } from '@/features/studio/workflows/catalog'
import { WORKFLOW_TEMPLATES } from '@/features/studio/workflows/library'
import type { WorkflowCommand } from './WorkflowCommandPalette'

/**
 * 命令面板的纯数据列表。
 *
 * 命令不再携带 `run` 闭包：执行阶段由 Workbench 根据 `data` 分发，
 * 这样列表只依赖 readOnly / 面板开合，平移缩放时不会每帧重建。
 */
export function buildWorkflowCommands(options: { readOnly: boolean; inspectorOpen: boolean }): WorkflowCommand[] {
  const commands: WorkflowCommand[] = []

  if (!options.readOnly) {
    for (const item of availableWorkflowNodes()) {
      commands.push({
        id: `node:${item.kind}:${item.subtype}`,
        label: `添加「${item.label}」`,
        group: '添加节点',
        keywords: `${item.kind} ${item.subtype} ${item.keywords ?? ''}`,
        data: { kind: 'node', nodeKind: item.kind, subtype: item.subtype, title: item.label },
      })
    }
    for (const template of WORKFLOW_TEMPLATES) {
      commands.push({
        id: `template:${template.id}`,
        label: `载入模板「${template.name}」`,
        group: '模板',
        hint: template.category,
        keywords: template.description,
        data: { kind: 'template', templateId: template.id },
      })
    }
    commands.push(
      { id: 'flow:new', label: '新建空白流程', group: '流程', hint: '空白', data: { kind: 'action', action: 'new-flow' } },
      { id: 'ai:generate', label: '用 AI 生成流程', group: 'AI', hint: '一句话', keywords: '生成 智能 自然语言', data: { kind: 'action', action: 'generate' } },
    )
  }

  commands.push(
    { id: 'mode:edit', label: '切换到编辑模式', group: '视图', data: { kind: 'mode', mode: 'edit' } },
    { id: 'mode:preview', label: '切换到预览模式', group: '视图', data: { kind: 'mode', mode: 'preview' } },
    { id: 'mode:run', label: '切换到运行模式', group: '视图', data: { kind: 'mode', mode: 'run' } },
    { id: 'view:fit', label: '适配画布', group: '视图', hint: '居中', data: { kind: 'action', action: 'fit' } },
    { id: 'view:inspector', label: options.inspectorOpen ? '收起属性面板' : '展开属性面板', group: '视图', data: { kind: 'action', action: 'toggle-inspector' } },
    { id: 'export:current', label: '导出当前流程', group: '数据', hint: 'JSON', data: { kind: 'action', action: 'export-current' } },
    { id: 'export:all', label: '导出全部流程', group: '数据', hint: '备份', data: { kind: 'action', action: 'export-all' } },
  )

  if (!options.readOnly) {
    commands.push(
      { id: 'edit:undo', label: '撤销', group: '编辑', hint: '⌘Z', data: { kind: 'action', action: 'undo' } },
      { id: 'edit:redo', label: '重做', group: '编辑', hint: '⇧⌘Z', data: { kind: 'action', action: 'redo' } },
    )
  }
  return commands
}
