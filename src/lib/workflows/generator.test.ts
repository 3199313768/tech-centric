import { describe, expect, it } from 'vitest'
import { advanceWorkflowAsync, resolveWaiting, startWorkflow } from './runtime'
import { buildWorkflowFromSpec, parseWorkflowGenerationSpec, type WorkflowGenerationSpec } from './generator'
import { validateWorkflow } from './validation'

const spec: WorkflowGenerationSpec = {
  name: '需求评审',
  description: '需求 → AI 拆解 → 人工判断通过/打回',
  inputs: [{ id: 'requirement', name: '需求原文', dataType: 'text', required: true }],
  steps: [
    {
      type: 'ai',
      title: 'AI 拆解需求',
      description: '提炼验收标准',
      systemPrompt: '你是产品经理。',
      promptTemplate: '需求：{{inputs.requirement}}',
      outputVariable: 'analysis',
    },
    {
      type: 'decision',
      title: '是否通过',
      description: '通过就确认，打回就生成修改建议。',
      yesLabel: '通过',
      noLabel: '打回',
      yes: [{ type: 'human', subtype: 'approval', title: '确认通过', description: '确认进入排期。' }],
      no: [{ type: 'ai', title: '生成修改建议', description: '给出可执行建议。', systemPrompt: '你是产品经理。', promptTemplate: '分析：{{variables.analysis}}', outputVariable: 'revision' }],
    },
  ],
}

describe('workflow generation', () => {
  it('builds a complete, valid workflow from a spec', () => {
    const result = buildWorkflowFromSpec(spec)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.workflow.nodes).toHaveLength(6)
    expect(result.workflow.settings.entryNodeId).toBe(result.workflow.nodes[0].id)
    expect(validateWorkflow(result.workflow)).toEqual([])
    expect(result.workflow.nodes.some((node) => node.kind === 'control' && node.subtype === 'decision')).toBe(true)
  })

  it('runs from the generated start through the human branches', async () => {
    const result = buildWorkflowFromSpec(spec)
    if (!result.ok) throw new Error(result.error)
    const workflow = result.workflow
    let run = startWorkflow(workflow, { requirement: '给团队建立评审习惯' })
    run = await advanceWorkflowAsync(run, workflow, async () => ({ ok: true, output: '分析结果', variables: { analysis: '分析结果' } }))
    expect(run.status).toBe('waiting')
    expect(run.waiting?.kind).toBe('select')
    run = resolveWaiting(run, 'yes', workflow)
    run = await advanceWorkflowAsync(run, workflow, async () => ({ ok: true, output: '', variables: {} }))
    expect(run.waiting?.kind).toBe('confirm')
    run = resolveWaiting(run, true, workflow)
    run = await advanceWorkflowAsync(run, workflow, async () => ({ ok: true, output: '', variables: {} }))
    expect(run.status).toBe('completed')
  })

  it('parses fenced JSON and keeps a single decision last', () => {
    const raw = '```json\n' + JSON.stringify({ workflow: spec }) + '\n```'
    const result = parseWorkflowGenerationSpec(raw)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.spec.steps.at(-1)?.type).toBe('decision')
  })

  it('rejects unsafe or incomplete specs', () => {
    expect(parseWorkflowGenerationSpec('not json').ok).toBe(false)
    expect(parseWorkflowGenerationSpec(JSON.stringify({ ...spec, inputs: [{ id: '坏 id', name: 'X', type: 'text' }] })).ok).toBe(false)
    expect(parseWorkflowGenerationSpec(JSON.stringify({ ...spec, steps: [...spec.steps, { type: 'decision', title: '第二个', yes: [], no: [] }] })).ok).toBe(false)
    expect(parseWorkflowGenerationSpec(JSON.stringify({ ...spec, steps: [{ type: 'ai', title: '无 Prompt' }] })).ok).toBe(false)
    expect(parseWorkflowGenerationSpec(JSON.stringify({ ...spec, steps: [{ type: 'decision', title: '空分支', yes: [], no: [] }] })).ok).toBe(false)
  })

  it('keeps select options on generated human nodes', () => {
    const withSelect: WorkflowGenerationSpec = {
      ...spec,
      steps: [{ type: 'human', subtype: 'select', title: '选一个方向', description: '请选择', options: ['增长', '口碑'] }],
    }
    const result = buildWorkflowFromSpec(withSelect)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const human = result.workflow.nodes.find((node) => node.kind === 'human')
    expect(human?.config.options).toBe('增长\n口碑')
  })

  it('keeps output variables unique', () => {
    const duplicate: WorkflowGenerationSpec = {
      ...spec,
      steps: [
        { type: 'ai', title: 'A', description: '', systemPrompt: '', promptTemplate: 'A', outputVariable: 'result' },
        { type: 'ai', title: 'B', description: '', systemPrompt: '', promptTemplate: 'B', outputVariable: 'result' },
      ],
    }
    const result = buildWorkflowFromSpec(duplicate)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const ai = result.workflow.nodes.filter((node) => node.kind === 'ai')
    expect(ai.map((node) => (node.config.ai as { outputVariable: string }).outputVariable)).toEqual(['result', 'result_2'])
  })
})
