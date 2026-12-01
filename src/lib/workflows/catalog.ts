import type { WorkflowNodeKind } from './types'

export type WorkflowCatalogItem = {
  label: string
  kind: WorkflowNodeKind
  subtype: string
  unavailable?: boolean
  keywords?: string
}

export const WORKFLOW_NODE_GROUPS: Array<{ label: string; items: WorkflowCatalogItem[] }> = [
  {
    label: '思维',
    items: [
      { label: '问题', kind: 'thinking', subtype: 'question', keywords: 'question 提问' },
      { label: '分析', kind: 'thinking', subtype: 'analysis', keywords: 'analysis 拆解' },
      { label: '结论', kind: 'thinking', subtype: 'conclusion', keywords: 'conclusion 总结' },
    ],
  },
  {
    label: '人工',
    items: [
      { label: '人工确认', kind: 'human', subtype: 'approval', keywords: 'approval 审批 confirm' },
      { label: '人工输入', kind: 'human', subtype: 'input', keywords: 'input 填写' },
      { label: '人工选择', kind: 'human', subtype: 'select', keywords: 'select 选项' },
    ],
  },
  {
    label: 'AI',
    items: [
      { label: 'AI 分析', kind: 'ai', subtype: 'analysis', keywords: 'ai analysis 分析' },
      { label: 'AI 生成', kind: 'ai', subtype: 'generate', keywords: 'ai generate 生成 写作' },
    ],
  },
  {
    label: '系统',
    items: [
      { label: 'API 调用', kind: 'system', subtype: 'http', keywords: 'http api 请求', unavailable: true },
      { label: '数据', kind: 'system', subtype: 'data', keywords: 'database data 数据库', unavailable: true },
    ],
  },
  {
    label: '控制',
    items: [
      { label: '开始', kind: 'control', subtype: 'start', keywords: 'start 入口' },
      { label: '判断', kind: 'control', subtype: 'decision', keywords: 'decision 分支 条件' },
      { label: '循环', kind: 'control', subtype: 'loop', keywords: 'loop 重复', unavailable: true },
      { label: '结束', kind: 'control', subtype: 'end', keywords: 'end 出口 完成' },
    ],
  },
]

export function availableWorkflowNodes(): WorkflowCatalogItem[] {
  return WORKFLOW_NODE_GROUPS.flatMap((group) => group.items).filter((item) => !item.unavailable)
}
