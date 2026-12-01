import { createStarterWorkflow } from './starter'
import type {
  WorkflowDocument,
  WorkflowEdge,
  WorkflowJsonObject,
  WorkflowNode,
  WorkflowNodeColor,
  WorkflowNodeKind,
  WorkflowPort,
} from './types'

export type WorkflowTemplate = {
  id: string
  name: string
  description: string
  category: string
  create: () => WorkflowDocument
}

type AiSpec = {
  systemPrompt: string
  promptTemplate: string
  outputVariable: string
  temperature?: number
}

type NodeSpec = {
  id: string
  kind: WorkflowNodeKind
  subtype: string
  title: string
  description: string
  color: WorkflowNodeColor
  position: { x: number; y: number }
  ai?: AiSpec
  config?: WorkflowJsonObject
}

const PORT_IN: WorkflowPort = { id: 'in', name: '输入', dataType: 'json' }
const PORT_OUT: WorkflowPort = { id: 'out', name: '下一步', dataType: 'json' }

function createId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  return uuid ? `${prefix}-${uuid}` : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function aiConfig(spec: AiSpec): WorkflowJsonObject {
  return {
    ai: {
      provider: 'deepseek',
      systemPrompt: spec.systemPrompt,
      promptTemplate: spec.promptTemplate,
      temperature: spec.temperature ?? 0.3,
      responseFormat: 'text',
      outputVariable: spec.outputVariable,
      maxRetries: 2,
      timeoutMs: 30_000,
    },
  }
}

function outputsFor(kind: WorkflowNodeKind, subtype: string): WorkflowPort[] {
  if (kind === 'control' && subtype === 'end') return []
  if (kind === 'control' && subtype === 'decision') {
    return [{ id: 'yes', name: '是', dataType: 'boolean' }, { id: 'no', name: '否', dataType: 'boolean' }]
  }
  if (kind === 'ai') return [{ id: 'out', name: '成功', dataType: 'json' }, { id: 'error', name: '错误', dataType: 'json' }]
  return [PORT_OUT]
}

function makeNode(spec: NodeSpec): WorkflowNode {
  return {
    id: spec.id,
    kind: spec.kind,
    subtype: spec.subtype,
    position: spec.position,
    title: spec.title,
    description: spec.description,
    color: spec.color,
    config: spec.ai ? aiConfig(spec.ai) : spec.config ?? {},
    inputs: spec.kind === 'control' && spec.subtype === 'start' ? [] : [PORT_IN],
    outputs: outputsFor(spec.kind, spec.subtype),
    execution: spec.ai ? { mode: 'configured', provider: 'ai' } : { mode: 'manual' },
  }
}

function makeEdge(id: string, source: [string, string], target: [string, string], label?: string): WorkflowEdge {
  return {
    id,
    source: { nodeId: source[0], portId: source[1] },
    target: { nodeId: target[0], portId: target[1] },
    ...(label ? { condition: { label } } : {}),
  }
}

function buildWorkflow(input: { name: string; description: string; inputs: WorkflowPort[]; nodes: WorkflowNode[]; edges: WorkflowEdge[] }): WorkflowDocument {
  return {
    version: 1,
    id: createId('flow'),
    name: input.name,
    description: input.description,
    inputs: input.inputs,
    variables: [],
    nodes: input.nodes,
    edges: input.edges,
    settings: { entryNodeId: input.nodes[0]?.id ?? null, errorPolicy: 'stop' },
    viewport: { x: 12, y: 12, zoom: 0.75 },
    updatedAt: new Date().toISOString(),
  }
}

function createRequirementReviewWorkflow(): WorkflowDocument {
  const nodes = [
    makeNode({ id: 'req-start', kind: 'control', subtype: 'start', title: '开始', description: '收集需求原文与背景。', color: 'slate', position: { x: 250, y: 10 } }),
    makeNode({
      id: 'req-analysis',
      kind: 'ai',
      subtype: 'analysis',
      title: 'AI 拆解需求',
      description: '提炼目标、验收标准和风险，作为评审依据。',
      color: 'blue',
      position: { x: 250, y: 170 },
      ai: {
        systemPrompt: '你是资深产品经理，输出克制、可验收，不说空话。',
        promptTemplate: '需求：{{inputs.requirement}}\n背景：{{inputs.background}}\n\n请用不超过 260 字输出：\n1. 目标与非目标\n2. 三条可验收标准\n3. 主要风险',
        outputVariable: 'requirement_analysis',
        temperature: 0.3,
      },
    }),
    makeNode({
      id: 'req-decision',
      kind: 'control',
      subtype: 'decision',
      title: '评审结论',
      description: '通过就直接确认收口；打回则让 AI 给出修改建议。',
      color: 'slate',
      position: { x: 250, y: 340 },
      config: { outputVariable: 'review_decision' },
    }),
    makeNode({
      id: 'req-approve',
      kind: 'human',
      subtype: 'approval',
      title: '确认通过',
      description: '确认需求可以进入排期。',
      color: 'gold',
      position: { x: 60, y: 510 },
      config: { outputVariable: 'review_approval' },
    }),
    makeNode({
      id: 'req-revision',
      kind: 'ai',
      subtype: 'generate',
      title: 'AI 生成修改建议',
      description: '按评审分析给出可以直接执行的修改建议。',
      color: 'green',
      position: { x: 440, y: 510 },
      ai: {
        systemPrompt: '你是一位务实的产品经理，只给可执行的修改建议。',
        promptTemplate: '评审分析：{{variables.requirement_analysis}}\n\n请输出 3 条修改建议，每条包含：改什么 → 怎么改 → 验收标准。',
        outputVariable: 'revision_plan',
        temperature: 0.4,
      },
    }),
    makeNode({ id: 'req-end', kind: 'control', subtype: 'end', title: '结束', description: '评审收口，输出结论或修改建议。', color: 'slate', position: { x: 250, y: 680 } }),
  ]
  return buildWorkflow({
    name: '需求评审',
    description: '需求原文 → AI 拆解验收标准与风险 → 人工判断通过/打回 → 结束。',
    inputs: [
      { id: 'requirement', name: '需求原文', dataType: 'text', required: true, description: '粘贴需求描述或用户故事。' },
      { id: 'background', name: '背景', dataType: 'text', description: '可选。业务背景、已有方案或约束。' },
    ],
    nodes,
    edges: [
      makeEdge('req-e1', ['req-start', 'out'], ['req-analysis', 'in']),
      makeEdge('req-e2', ['req-analysis', 'out'], ['req-decision', 'in'], '分析完成'),
      makeEdge('req-e4', ['req-decision', 'yes'], ['req-approve', 'in'], '通过'),
      makeEdge('req-e5', ['req-decision', 'no'], ['req-revision', 'in'], '打回'),
      makeEdge('req-e6', ['req-approve', 'out'], ['req-end', 'in'], '确认通过'),
      makeEdge('req-e7', ['req-revision', 'out'], ['req-end', 'in'], '建议完成'),
    ],
  })
}

function createIncidentReviewWorkflow(): WorkflowDocument {
  const nodes = [
    makeNode({ id: 'inc-start', kind: 'control', subtype: 'start', title: '开始', description: '收集故障现象和已有时间线。', color: 'slate', position: { x: 250, y: 10 } }),
    makeNode({
      id: 'inc-root',
      kind: 'ai',
      subtype: 'analysis',
      title: 'AI 梳理根因假设',
      description: '先还原事实时间线，再给出按可能性排序的根因假设。',
      color: 'blue',
      position: { x: 250, y: 170 },
      ai: {
        systemPrompt: '你是资深 SRE。先陈述事实，再给假设，不要编造时间线。',
        promptTemplate: '故障现象：{{inputs.incident}}\n时间线：{{inputs.timeline}}\n\n请输出：\n1. 客观时间线\n2. 三个可能根因（按可能性排序）\n3. 还需要哪些证据',
        outputVariable: 'root_cause',
        temperature: 0.2,
      },
    }),
    makeNode({
      id: 'inc-decision',
      kind: 'control',
      subtype: 'decision',
      title: '根因是否成立？',
      description: '成立就生成改进项；不成立则先结束，补充证据后重跑。',
      color: 'slate',
      position: { x: 250, y: 340 },
      config: { outputVariable: 'root_cause_decision' },
    }),
    makeNode({
      id: 'inc-actions',
      kind: 'ai',
      subtype: 'generate',
      title: 'AI 生成改进项',
      description: '把根因转成带负责人角色和验收标准的改进项。',
      color: 'green',
      position: { x: 60, y: 510 },
      ai: {
        systemPrompt: '你是一位务实的技术负责人，改进项必须可验收。',
        promptTemplate: '已确认的根因：{{variables.root_cause}}\n\n请输出 3 条改进项，每条包含：动作、负责人角色、验收标准。',
        outputVariable: 'action_items',
        temperature: 0.4,
      },
    }),
    makeNode({ id: 'inc-end', kind: 'control', subtype: 'end', title: '结束', description: '复盘收口，输出根因判断或改进项。', color: 'slate', position: { x: 250, y: 680 } }),
  ]
  return buildWorkflow({
    name: '故障复盘',
    description: '故障现象 → AI 梳理时间线与根因假设 → 人工判断根因 → AI 生成改进项 → 结束。',
    inputs: [
      { id: 'incident', name: '故障现象', dataType: 'text', required: true, description: '发生了什么、影响范围、发现方式。' },
      { id: 'timeline', name: '已有时间线', dataType: 'text', description: '可选。粘贴监控、告警或处理记录。' },
    ],
    nodes,
    edges: [
      makeEdge('inc-e1', ['inc-start', 'out'], ['inc-root', 'in']),
      makeEdge('inc-e2', ['inc-root', 'out'], ['inc-decision', 'in'], '假设完成'),
      makeEdge('inc-e4', ['inc-decision', 'yes'], ['inc-actions', 'in'], '根因成立'),
      makeEdge('inc-e5', ['inc-decision', 'no'], ['inc-end', 'in'], '暂不成立'),
      makeEdge('inc-e6', ['inc-actions', 'out'], ['inc-end', 'in'], '改进项完成'),
    ],
  })
}

function createWeeklyReportWorkflow(): WorkflowDocument {
  const nodes = [
    makeNode({ id: 'week-start', kind: 'control', subtype: 'start', title: '开始', description: '收集本周完成、问题和下周计划。', color: 'slate', position: { x: 250, y: 10 } }),
    makeNode({
      id: 'week-summary',
      kind: 'ai',
      subtype: 'generate',
      title: 'AI 汇总周报',
      description: '把零散记录整理成结构清晰、可直接发送的周报。',
      color: 'blue',
      position: { x: 250, y: 170 },
      ai: {
        systemPrompt: '你是一位擅长结构化表达的技术负责人。',
        promptTemplate: '本周完成：{{inputs.done}}\n下周计划：{{inputs.next}}\n遇到的问题：{{inputs.problems}}\n\n请汇总成一份周报，包含：进展、风险、下周计划，不超过 300 字。',
        outputVariable: 'weekly_report',
        temperature: 0.4,
      },
    }),
    makeNode({
      id: 'week-approval',
      kind: 'human',
      subtype: 'approval',
      title: '确认周报',
      description: '确认内容可以发送给团队。',
      color: 'gold',
      position: { x: 250, y: 340 },
      config: { outputVariable: 'weekly_approval' },
    }),
    makeNode({ id: 'week-end', kind: 'control', subtype: 'end', title: '结束', description: '周报收口，可以复制发送。', color: 'slate', position: { x: 250, y: 510 } }),
  ]
  return buildWorkflow({
    name: '周报生成',
    description: '本周完成/问题 → AI 汇总周报 → 人工确认 → 结束。',
    inputs: [
      { id: 'done', name: '本周完成', dataType: 'text', required: true, description: '列出本周做成的事，一行一条。' },
      { id: 'next', name: '下周计划', dataType: 'text', description: '可选。下周准备推进的事。' },
      { id: 'problems', name: '遇到的问题', dataType: 'text', description: '可选。需要协调或暴露的风险。' },
    ],
    nodes,
    edges: [
      makeEdge('week-e1', ['week-start', 'out'], ['week-summary', 'in']),
      makeEdge('week-e2', ['week-summary', 'out'], ['week-approval', 'in'], '汇总完成'),
      makeEdge('week-e4', ['week-approval', 'out'], ['week-end', 'in'], '确认发送'),
    ],
  })
}

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'content',
    name: '内容创作流水线',
    description: '主题 → AI 拆解 → 人工判断 → AI 改写 / 确认发布。',
    category: '内容',
    create: () => createStarterWorkflow(),
  },
  {
    id: 'requirement-review',
    name: '需求评审',
    description: '需求 → AI 拆解验收与风险 → 通过 / 打回 → 修改建议。',
    category: '产品',
    create: createRequirementReviewWorkflow,
  },
  {
    id: 'incident-review',
    name: '故障复盘',
    description: '故障现象 → 根因假设 → 人工判断 → 改进项。',
    category: '工程',
    create: createIncidentReviewWorkflow,
  },
  {
    id: 'weekly-report',
    name: '周报生成',
    description: '本周完成/问题 → AI 汇总 → 人工确认 → 发送。',
    category: '协作',
    create: createWeeklyReportWorkflow,
  },
]

export function createTemplateWorkflow(templateId: string): WorkflowDocument | null {
  const template = WORKFLOW_TEMPLATES.find((item) => item.id === templateId)
  return template ? template.create() : null
}
