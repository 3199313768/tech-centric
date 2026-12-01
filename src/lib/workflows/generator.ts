import { validateWorkflow } from './validation'
import type {
  WorkflowDocument,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeColor,
  WorkflowPort,
  WorkflowPortDataType,
} from './types'

export const WORKFLOW_GENERATION_SYSTEM_PROMPT = `你是 Tech-Centric 的流程设计器。根据用户一句话，设计一个从开始到结束、可执行的业务流程。
只输出 JSON 对象，不要 Markdown、解释或代码块。

结构：
{
  "name": "流程名称",
  "description": "一句话说明",
  "inputs": [{"id": "topic", "name": "主题", "type": "text", "required": true, "description": "..."}],
  "steps": [
    {"type": "ai", "title": "AI 步骤", "description": "...", "systemPrompt": "...", "promptTemplate": "主题：{{inputs.topic}}", "outputVariable": "analysis"},
    {"type": "human", "subtype": "approval | input | select", "title": "人工确认", "description": "...", "outputVariable": "approval", "options": ["选项 A", "选项 B"]},
    {"type": "decision", "title": "是否通过", "description": "...", "yesLabel": "通过", "noLabel": "打回", "yes": [], "no": []}
  ]
}

硬性规则：
- 1-6 个顶层步骤；最多一个 decision，且必须是最后一个顶层步骤；yes/no 各最多 2 个 ai/human 步骤，分支内不能再有 decision。
- inputs 最多 4 个；id 和 outputVariable 只能由字母、数字、下划线、连字符组成，且以字母或下划线开头。
- AI 步骤必须提供 promptTemplate；只能引用 inputs.<id> 或之前步骤的 variables.<outputVariable>，不要引用未声明的变量。
- 需要人拍板/补充信息时用 human 或 decision；select 必须提供 2-6 个 options；不要写自动判断条件。
- 流程必须有明确的收口；不要生成 API、数据库、循环节点。
- 所有文案用中文，简洁、可执行；promptTemplate 不超过 600 字。

示例（仅示意结构）：
{"name":"内容创作","description":"从主题到成稿","inputs":[{"id":"topic","name":"主题","type":"text","required":true}],"steps":[{"type":"ai","title":"AI 拆解主题","description":"提炼观点和结构","systemPrompt":"你是内容策略师。","promptTemplate":"主题：{{inputs.topic}}","outputVariable":"analysis"},{"type":"decision","title":"方向是否满意","description":"满意就确认，不满意就改写。","yesLabel":"满意","noLabel":"改写","yes":[{"type":"human","subtype":"approval","title":"确认发布","description":"确认内容可以发布。"}],"no":[{"type":"ai","title":"AI 改写","description":"按分析写一版文案。","systemPrompt":"你是中文作者。","promptTemplate":"参考分析：{{variables.analysis}}","outputVariable":"draft"}]}]}`
const SAFE_ID = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/
const DATA_TYPES: WorkflowPortDataType[] = ['text', 'number', 'boolean', 'json']
const MAX_INPUTS = 4
const MAX_STEPS = 6
const MAX_BRANCH_STEPS = 2

type UnknownRecord = Record<string, unknown>

export type GeneratedAiStep = {
  type: 'ai'
  title: string
  description: string
  systemPrompt: string
  promptTemplate: string
  outputVariable?: string
}

export type GeneratedHumanStep = {
  type: 'human'
  subtype: 'approval' | 'input' | 'select'
  title: string
  description: string
  outputVariable?: string
  options?: string[]
}

export type GeneratedStep = GeneratedAiStep | GeneratedHumanStep

export type GeneratedDecision = {
  type: 'decision'
  title: string
  description: string
  yesLabel: string
  noLabel: string
  yes: GeneratedStep[]
  no: GeneratedStep[]
}

export type WorkflowGenerationSpec = {
  name: string
  description: string
  inputs: WorkflowPort[]
  steps: Array<GeneratedStep | GeneratedDecision>
}

export type WorkflowGenerationParseResult = { ok: true; spec: WorkflowGenerationSpec } | { ok: false; error: string }
export type WorkflowGenerationBuildResult = { ok: true; workflow: WorkflowDocument } | { ok: false; error: string }

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as UnknownRecord : null
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function normalizeInput(value: unknown, index: number): WorkflowPort | null {
  const record = asRecord(value)
  if (!record) return null
  const id = text(record.id, 64)
  if (!SAFE_ID.test(id)) return null
  return {
    id,
    name: text(record.name, 40) || `输入 ${index + 1}`,
    dataType: DATA_TYPES.includes(record.type as WorkflowPortDataType) ? record.type as WorkflowPortDataType : 'text',
    ...(record.required === true ? { required: true } : {}),
    ...(text(record.description, 200) ? { description: text(record.description, 200) } : {}),
  }
}

function normalizeAiStep(value: UnknownRecord): GeneratedAiStep | string {
  const promptTemplate = text(value.promptTemplate, 4_000)
  if (!promptTemplate) return 'AI 步骤缺少 promptTemplate。'
  return {
    type: 'ai',
    title: text(value.title, 60) || 'AI 处理',
    description: text(value.description, 300),
    systemPrompt: text(value.systemPrompt, 2_000) || '你是流程助手，输出简洁、可执行的结果。',
    promptTemplate,
    ...(text(value.outputVariable, 64) ? { outputVariable: text(value.outputVariable, 64) } : {}),
  }
}

function normalizeHumanStep(value: UnknownRecord): GeneratedHumanStep {
  const requestedSubtype = value.subtype === 'input' || value.subtype === 'select' ? value.subtype : 'approval'
  const options = Array.isArray(value.options)
    ? value.options.map((option) => text(option, 30)).filter(Boolean).slice(0, 6)
    : []
  const subtype = requestedSubtype === 'select' && options.length === 0 ? 'approval' : requestedSubtype
  return {
    type: 'human',
    subtype,
    title: text(value.title, 60) || (subtype === 'input' ? '人工输入' : subtype === 'select' ? '人工选择' : '人工确认'),
    description: text(value.description, 300),
    ...(text(value.outputVariable, 64) ? { outputVariable: text(value.outputVariable, 64) } : {}),
    ...(subtype === 'select' && options.length > 0 ? { options } : {}),
  }
}

function normalizeBranch(value: unknown): GeneratedStep[] | string {
  if (!Array.isArray(value)) return []
  if (value.length > MAX_BRANCH_STEPS) return `分支最多 ${MAX_BRANCH_STEPS} 步。`
  const steps: GeneratedStep[] = []
  for (const raw of value) {
    const record = asRecord(raw)
    if (!record) return '分支步骤格式无效。'
    if (record.type === 'decision') return '分支内不能再放判断节点。'
    if (record.type === 'ai') {
      const step = normalizeAiStep(record)
      if (typeof step === 'string') return step
      steps.push(step)
      continue
    }
    if (record.type === 'human') {
      steps.push(normalizeHumanStep(record))
      continue
    }
    return '分支步骤类型只支持 ai / human。'
  }
  return steps
}

function normalizeDecision(value: UnknownRecord): GeneratedDecision | string {
  const yes = normalizeBranch(value.yes)
  if (typeof yes === 'string') return yes
  const no = normalizeBranch(value.no)
  if (typeof no === 'string') return no
  if (yes.length + no.length === 0) return '判断节点至少需要一个分支步骤。'
  return {
    type: 'decision',
    title: text(value.title, 60) || '需要人工判断',
    description: text(value.description, 300) || '请选择下一条分支。',
    yesLabel: text(value.yesLabel, 20) || '通过',
    noLabel: text(value.noLabel, 20) || '不通过',
    yes,
    no,
  }
}

/** 解析 AI 返回的流程规格；只接受受控结构，避免把任意图结构塞进画布。 */
export function parseWorkflowGenerationSpec(raw: string): WorkflowGenerationParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
  } catch {
    return { ok: false, error: 'AI 返回的内容不是有效 JSON。' }
  }
  const record = asRecord(parsed)
  if (!record) return { ok: false, error: 'AI 返回的流程不是对象。' }
  const specRecord = asRecord(record.workflow) ?? record

  const name = text(specRecord.name, 80)
  if (!name) return { ok: false, error: '流程缺少名称。' }
  const description = text(specRecord.description, 400)

  const rawInputs = Array.isArray(specRecord.inputs) ? specRecord.inputs : []
  if (rawInputs.length > MAX_INPUTS) return { ok: false, error: `运行输入最多 ${MAX_INPUTS} 个。` }
  const inputs: WorkflowPort[] = []
  const inputIds = new Set<string>()
  for (const [index, raw] of rawInputs.entries()) {
    const input = normalizeInput(raw, index)
    if (!input) return { ok: false, error: '输入字段格式无效，id 必须是字母/下划线开头的安全标识。' }
    if (inputIds.has(input.id)) return { ok: false, error: `输入 id 重复：${input.id}` }
    inputIds.add(input.id)
    inputs.push(input)
  }

  const rawSteps = Array.isArray(specRecord.steps) ? specRecord.steps : []
  if (rawSteps.length === 0) return { ok: false, error: '流程至少需要一个步骤。' }
  if (rawSteps.length > MAX_STEPS) return { ok: false, error: `流程步骤最多 ${MAX_STEPS} 个。` }

  const steps: WorkflowGenerationSpec['steps'] = []
  let decisionSeen = false
  for (const [index, raw] of rawSteps.entries()) {
    const step = asRecord(raw)
    if (!step) return { ok: false, error: '步骤格式无效。' }
    if (step.type === 'decision') {
      if (decisionSeen) return { ok: false, error: '只允许一个判断节点。' }
      if (index !== rawSteps.length - 1) return { ok: false, error: '判断节点必须是最后一步，后续步骤请放进 yes/no 分支。' }
      const decision = normalizeDecision(step)
      if (typeof decision === 'string') return { ok: false, error: decision }
      steps.push(decision)
      decisionSeen = true
      continue
    }
    if (decisionSeen) return { ok: false, error: '判断节点之后不能再有顶层步骤。' }
    if (step.type === 'ai') {
      const ai = normalizeAiStep(step)
      if (typeof ai === 'string') return { ok: false, error: ai }
      steps.push(ai)
      continue
    }
    if (step.type === 'human') {
      steps.push(normalizeHumanStep(step))
      continue
    }
    return { ok: false, error: '步骤类型只支持 ai / human / decision。' }
  }

  return { ok: true, spec: { name, description, inputs, steps } }
}

const COLORS: Record<string, WorkflowNodeColor> = {
  ai: 'blue',
  human: 'gold',
  decision: 'slate',
}

function makeNode(id: string, kind: WorkflowNode['kind'], subtype: string, title: string, description: string, color: WorkflowNodeColor, x: number, y: number, config: WorkflowNode['config'], outputs: WorkflowPort[]): WorkflowNode {
  return {
    id,
    kind,
    subtype,
    position: { x, y },
    title: title.slice(0, 60),
    description: description.slice(0, 300),
    color,
    config,
    inputs: kind === 'control' && subtype === 'start' ? [] : [{ id: 'in', name: '输入', dataType: 'json' }],
    outputs,
    execution: kind === 'ai' ? { mode: 'configured', provider: 'ai' } : { mode: 'manual' },
  }
}

function makeEdge(id: string, sourceNodeId: string, sourcePortId: string, targetNodeId: string, targetPortId: string, label?: string): WorkflowEdge {
  return {
    id,
    source: { nodeId: sourceNodeId, portId: sourcePortId },
    target: { nodeId: targetNodeId, portId: targetPortId },
    ...(label ? { condition: { label } } : {}),
  }
}

/** 把受控规格展开成一条完整、可运行的 WorkflowDocument。 */
export function buildWorkflowFromSpec(spec: WorkflowGenerationSpec): WorkflowGenerationBuildResult {
  const nodes: WorkflowNode[] = []
  const edges: WorkflowEdge[] = []
  let sequence = 0
  const nodeId = () => `gen-${++sequence}`
  const usedVariables = new Set<string>()
  const assignVariable = (wanted: string | undefined, fallback: string): string => {
    const base = wanted && SAFE_ID.test(wanted) ? wanted : fallback
    let candidate = base
    let index = 2
    while (usedVariables.has(candidate)) {
      candidate = `${base}_${index}`
      index += 1
    }
    usedVariables.add(candidate)
    return candidate
  }

  const startId = nodeId()
  const start = makeNode(startId, 'control', 'start', '开始', '收集运行输入，进入生成流程。', 'slate', 250, 10, {}, [{ id: 'out', name: '开始', dataType: 'json' }])
  nodes.push(start)

  const topSteps = spec.steps.filter((step): step is GeneratedStep => step.type !== 'decision')
  const decision = spec.steps.find((step): step is GeneratedDecision => step.type === 'decision') ?? null

  let y = 170
  let previousId = startId
  let previousPort = 'out'
  for (const step of topSteps) {
    const id = nodeId()
    if (step.type === 'ai') {
      const outputVariable = assignVariable(step.outputVariable, `ai_${nodes.length}`)
      const node = makeNode(id, 'ai', 'generate', step.title, step.description, 'blue', 250, y, {
        ai: {
          provider: 'deepseek',
          systemPrompt: step.systemPrompt,
          promptTemplate: step.promptTemplate,
          temperature: 0.4,
          responseFormat: 'text',
          outputVariable,
          maxRetries: 2,
          timeoutMs: 30_000,
        },
      }, [{ id: 'out', name: '成功', dataType: 'json' }, { id: 'error', name: '错误', dataType: 'json' }])
      nodes.push(node)
      edges.push(makeEdge(`edge-${edges.length + 1}`, previousId, previousPort, id, 'in'))
    } else {
      const outputVariable = assignVariable(step.outputVariable, `human_${nodes.length}`)
      const node = makeNode(id, 'human', step.subtype, step.title, step.description, COLORS.human, 250, y, { outputVariable, ...(step.options?.length ? { options: step.options.join('\n') } : {}) }, [{ id: 'out', name: '下一步', dataType: 'json' }])
      nodes.push(node)
      edges.push(makeEdge(`edge-${edges.length + 1}`, previousId, previousPort, id, 'in'))
    }
    previousId = id
    previousPort = 'out'
    y += 160
  }

  let endY = y
  if (decision) {
    const decisionId = nodeId()
    const decisionVariable = assignVariable(undefined, 'decision')
    nodes.push(makeNode(decisionId, 'control', 'decision', decision.title, decision.description, 'slate', 250, y, { outputVariable: decisionVariable }, [
      { id: 'yes', name: decision.yesLabel, dataType: 'boolean' },
      { id: 'no', name: decision.noLabel, dataType: 'boolean' },
    ]))
    edges.push(makeEdge(`edge-${edges.length + 1}`, previousId, previousPort, decisionId, 'in'))
    const branchStartY = y + 160
    const branchLengths = [decision.yes.length, decision.no.length]
    const maxBranch = Math.max(...branchLengths, 0)
    endY = branchStartY + maxBranch * 150 + 20

    const renderBranch = (prefix: 'yes' | 'no', steps: GeneratedStep[], x: number) => {
      let lastId = decisionId
      let lastPort: string = prefix
      for (const [index, step] of steps.entries()) {
        const id = nodeId()
        const stepY = branchStartY + index * 150
        if (step.type === 'ai') {
          const outputVariable = assignVariable(step.outputVariable, `ai_${nodes.length}`)
          nodes.push(makeNode(id, 'ai', 'generate', step.title, step.description, 'blue', x, stepY, {
            ai: {
              provider: 'deepseek',
              systemPrompt: step.systemPrompt,
              promptTemplate: step.promptTemplate,
              temperature: 0.4,
              responseFormat: 'text',
              outputVariable,
              maxRetries: 2,
              timeoutMs: 30_000,
            },
          }, [{ id: 'out', name: '成功', dataType: 'json' }, { id: 'error', name: '错误', dataType: 'json' }]))
        } else {
          const outputVariable = assignVariable(step.outputVariable, `human_${nodes.length}`)
          nodes.push(makeNode(id, 'human', step.subtype, step.title, step.description, COLORS.human, x, stepY, { outputVariable, ...(step.options?.length ? { options: step.options.join('\n') } : {}) }, [{ id: 'out', name: '下一步', dataType: 'json' }]))
        }
        edges.push(makeEdge(`edge-${edges.length + 1}`, lastId, lastPort, id, 'in', index === 0 ? (prefix === 'yes' ? decision.yesLabel : decision.noLabel) : undefined))
        lastId = id
        lastPort = 'out'
      }
      return { id: lastId, port: lastPort }
    }

    const yesTail = renderBranch('yes', decision.yes, 20)
    const noTail = renderBranch('no', decision.no, 470)
    const endId = nodeId()
    nodes.push(makeNode(endId, 'control', 'end', '结束', '流程收口，产出可以复制。', 'slate', 250, endY, {}, []))
    edges.push(makeEdge(`edge-${edges.length + 1}`, yesTail.id, yesTail.port, endId, 'in', decision.yes.length > 0 ? '完成' : undefined))
    edges.push(makeEdge(`edge-${edges.length + 1}`, noTail.id, noTail.port, endId, 'in', decision.no.length > 0 ? '完成' : undefined))
  } else {
    const endId = nodeId()
    nodes.push(makeNode(endId, 'control', 'end', '结束', '流程收口，产出可以复制。', 'slate', 250, endY, {}, []))
    edges.push(makeEdge(`edge-${edges.length + 1}`, previousId, previousPort, endId, 'in'))
  }

  const workflow: WorkflowDocument = {
    version: 1,
    id: `flow-generated-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: spec.name,
    description: spec.description,
    inputs: spec.inputs,
    variables: [],
    nodes,
    edges,
    settings: { entryNodeId: startId, errorPolicy: 'stop' },
    viewport: { x: 12, y: 12, zoom: 0.7 },
    updatedAt: new Date().toISOString(),
  }

  const errors = validateWorkflow(workflow).filter((issue) => issue.severity === 'error')
  if (errors.length > 0) return { ok: false, error: errors[0].message }
  return { ok: true, workflow }
}
