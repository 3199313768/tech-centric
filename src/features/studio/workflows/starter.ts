import type {
  WorkflowDocument,
  WorkflowEdge,
  WorkflowNode,
  WorkflowPort,
} from './types'

const STARTER_NAME = '内容创作流水线'
const STARTER_DESCRIPTION = '从主题到成稿：AI 拆解主题 → 人工判断方向 → AI 改写或直接确认 → 结束。'

/**
 * 生成流程 ID。示例流程自带的节点 ID 固定，便于测试与阅读；
 * 只有流程 ID 需要全局唯一，避免同一画布里出现两个同名流程。
 */
function createFlowId(): string {
  const uuid = globalThis.crypto?.randomUUID?.()
  return uuid ? `flow-${uuid}` : `flow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const startPort: WorkflowPort = { id: 'out', name: '开始', dataType: 'json' }
const inputPort: WorkflowPort = { id: 'in', name: '输入', dataType: 'json' }
const nextPort: WorkflowPort = { id: 'out', name: '下一步', dataType: 'json' }

/**
 * 构建一条可以直接运行的完整流程。
 *
 * 设计约束：
 * 1. 入口只有一个开始节点，出口只有一个结束节点，所有分支最终收口；
 * 2. AI 节点使用服务端 DeepSeek 配置，Prompt 里引用的变量都在运行输入或上游输出中；
 * 3. AI 节点保留 error 端口，失败时既可以重试，也可以走错误兜底分支；
 * 4. 判断节点由人工选择，确保“完整流程”会真实暂停并等待人操作，而不是自动跑完。
 *
 * @param options.id 指定流程 ID；服务端默认流程使用固定 ID，保证未保存时执行接口也能找到同一份流程。
 */
export function createStarterWorkflow(options: { id?: string; name?: string } = {}): WorkflowDocument {
  const name = options.name ?? STARTER_NAME
  const inputs: WorkflowPort[] = [
    {
      id: 'topic',
      name: '主题',
      dataType: 'text',
      required: true,
      description: '这次想写什么？例如：如何给团队建立代码评审习惯。',
    },
    {
      id: 'tone',
      name: '语气',
      dataType: 'text',
      description: '可选。例如：克制、口语、带一点幽默。留空则使用清晰的技术写作语气。',
    },
  ]

  const start: WorkflowNode = {
    id: 'starter-start',
    kind: 'control',
    subtype: 'start',
    position: { x: 250, y: 10 },
    title: '开始',
    description: '读取本次运行输入的主题与语气，进入 AI 拆解。',
    color: 'slate',
    config: {},
    inputs: [],
    outputs: [startPort],
    execution: { mode: 'manual' },
  }

  const analysis: WorkflowNode = {
    id: 'starter-analysis',
    kind: 'ai',
    subtype: 'analysis',
    position: { x: 250, y: 170 },
    title: 'AI 拆解主题',
    description: '提炼核心观点、可选角度和建议结构，作为下一步判断的依据。',
    color: 'blue',
    config: {
      ai: {
        provider: 'deepseek',
        systemPrompt: '你是一位资深内容策略师。输出要克制、具体，避免空话和套话。',
        promptTemplate: [
          '主题：{{inputs.topic}}',
          '目标语气：{{inputs.tone}}',
          '',
          '请用不超过 220 字回答：',
          '1. 一句话核心观点',
          '2. 三个可选写作角度',
          '3. 建议的文章结构（开头 / 主体 / 结尾）',
        ].join('\n'),
        temperature: 0.4,
        responseFormat: 'text',
        outputVariable: 'analysis',
        maxRetries: 2,
        timeoutMs: 30_000,
      },
    },
    inputs: [inputPort],
    outputs: [
      { id: 'out', name: '成功', dataType: 'json' },
      { id: 'error', name: '错误', dataType: 'json' },
    ],
    execution: { mode: 'configured', provider: 'ai' },
  }

  const decision: WorkflowNode = {
    id: 'starter-decision',
    kind: 'control',
    subtype: 'decision',
    position: { x: 250, y: 340 },
    title: '方向是否满意？',
    description: '看完 AI 拆解后选择：满意就直接人工确认发布，不满意就让 AI 按分析结果改写。',
    color: 'slate',
    config: { outputVariable: 'direction' },
    inputs: [inputPort],
    outputs: [
      { id: 'yes', name: '满意', dataType: 'boolean' },
      { id: 'no', name: '需改写', dataType: 'boolean' },
    ],
    execution: { mode: 'manual' },
  }

  const approval: WorkflowNode = {
    id: 'starter-approval',
    kind: 'human',
    subtype: 'approval',
    position: { x: 60, y: 510 },
    title: '人工确认发布',
    description: '确认方向和内容都可以发布，流程在这里收口。',
    color: 'gold',
    config: { outputVariable: 'approval' },
    inputs: [inputPort],
    outputs: [nextPort],
    execution: { mode: 'manual' },
  }

  const rewrite: WorkflowNode = {
    id: 'starter-rewrite',
    kind: 'ai',
    subtype: 'generate',
    position: { x: 440, y: 510 },
    title: 'AI 改写初稿',
    description: '结合主题、语气和 AI 分析，生成一段可以直接发布的短文案。',
    color: 'green',
    config: {
      ai: {
        provider: 'deepseek',
        systemPrompt: '你是一位中文技术作者，写作克制、具体、有信息密度。',
        promptTemplate: [
          '请为下面的主题写一段 180 字以内的发布文案。',
          '主题：{{inputs.topic}}',
          '语气：{{inputs.tone}}',
          '',
          '可以参考以下分析：',
          '{{variables.analysis}}',
        ].join('\n'),
        temperature: 0.7,
        responseFormat: 'text',
        outputVariable: 'draft',
        maxRetries: 2,
        timeoutMs: 30_000,
      },
    },
    inputs: [inputPort],
    outputs: [
      { id: 'out', name: '成功', dataType: 'json' },
      { id: 'error', name: '错误', dataType: 'json' },
    ],
    execution: { mode: 'configured', provider: 'ai' },
  }

  const end: WorkflowNode = {
    id: 'starter-end',
    kind: 'control',
    subtype: 'end',
    position: { x: 250, y: 680 },
    title: '结束',
    description: '流程收口：产出已确认，可以复制发布。',
    color: 'slate',
    config: {},
    inputs: [inputPort],
    outputs: [],
    execution: { mode: 'manual' },
  }

  const edges: WorkflowEdge[] = [
    { id: 'starter-edge-start-analysis', source: { nodeId: start.id, portId: 'out' }, target: { nodeId: analysis.id, portId: 'in' } },
    {
      id: 'starter-edge-analysis-decision',
      source: { nodeId: analysis.id, portId: 'out' },
      target: { nodeId: decision.id, portId: 'in' },
      condition: { label: '分析完成' },
    },
    {
      id: 'starter-edge-decision-yes',
      source: { nodeId: decision.id, portId: 'yes' },
      target: { nodeId: approval.id, portId: 'in' },
      condition: { label: '满意' },
    },
    {
      id: 'starter-edge-decision-no',
      source: { nodeId: decision.id, portId: 'no' },
      target: { nodeId: rewrite.id, portId: 'in' },
      condition: { label: '需改写' },
    },
    {
      id: 'starter-edge-approval-end',
      source: { nodeId: approval.id, portId: 'out' },
      target: { nodeId: end.id, portId: 'in' },
      condition: { label: '确认发布' },
    },
    {
      id: 'starter-edge-rewrite-end',
      source: { nodeId: rewrite.id, portId: 'out' },
      target: { nodeId: end.id, portId: 'in' },
      condition: { label: '改写完成' },
    },
  ]

  return {
    version: 1,
    id: options.id ?? createFlowId(),
    name,
    description: STARTER_DESCRIPTION,
    inputs,
    variables: [],
    nodes: [start, analysis, decision, approval, rewrite, end],
    edges,
    settings: { entryNodeId: start.id, errorPolicy: 'stop' },
    viewport: { x: 12, y: 12, zoom: 0.75 },
    updatedAt: new Date().toISOString(),
  }
}
