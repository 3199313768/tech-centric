import type { WorkflowAiConfig, WorkflowExecutionMode, WorkflowNodeColor, WorkflowNodeKind, WorkflowPortDataType } from './types'

/**
 * 工作流枚举的唯一文案来源。
 * 所有 `Record<Union, string>` 都会在类型层面强制补全，新增节点类型/颜色时不会漏掉某个页面。
 */
export const WORKFLOW_NODE_KIND_LABELS: Record<WorkflowNodeKind, string> = {
  thinking: '思维节点',
  human: '人工节点',
  ai: 'AI 节点',
  system: '系统节点',
  control: '控制节点',
}

/** 画布节点卡片空间有限，使用短标签。 */
export const WORKFLOW_NODE_KIND_SHORT_LABELS: Record<WorkflowNodeKind, string> = {
  thinking: '思维',
  human: '人工',
  ai: 'AI',
  system: '系统',
  control: '控制',
}

export const WORKFLOW_NODE_COLORS: readonly WorkflowNodeColor[] = ['green', 'gold', 'rose', 'blue', 'slate']

export const WORKFLOW_NODE_COLOR_LABELS: Record<WorkflowNodeColor, string> = {
  green: '绿色',
  gold: '金色',
  rose: '红色',
  blue: '蓝色',
  slate: '墨色',
}

export const WORKFLOW_PORT_DATA_TYPES: ReadonlyArray<{ value: WorkflowPortDataType; label: string }> = [
  { value: 'text', label: '文本' },
  { value: 'number', label: '数字' },
  { value: 'boolean', label: '布尔' },
  { value: 'json', label: 'JSON' },
]

export const WORKFLOW_EXECUTION_MODES: ReadonlyArray<{ value: WorkflowExecutionMode; label: string }> = [
  { value: 'manual', label: '人工/仅记录' },
  { value: 'configured', label: '已配置' },
  { value: 'disabled', label: '暂不执行' },
]

export const WORKFLOW_RESPONSE_FORMATS: ReadonlyArray<{ value: WorkflowAiConfig['responseFormat']; label: string }> = [
  { value: 'text', label: '文本' },
  { value: 'json', label: 'JSON' },
]
