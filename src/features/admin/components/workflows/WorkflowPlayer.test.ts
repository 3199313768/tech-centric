import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const source = readFileSync('src/features/admin/components/workflows/WorkflowPlayer.tsx', 'utf8')

describe('workflow player contracts', () => {
  it('exposes start, resume, cancel and human waiting controls', () => {
    for (const label of ['开始运行', '继续运行', '恢复运行', '取消运行', '提交输入', '确认继续', '是', '否', '重试当前节点', '走错误分支', '执行中', '重试中']) {
      expect(source).toContain(label)
    }
    expect(source).toContain('role="alert"')
    expect(source).not.toContain('window.prompt')
    expect(source).not.toContain('alert(')
  })

  it('collects declared workflow inputs before starting a run', () => {
    for (const label of ['流程输入', '必填', '可选']) {
      expect(source).toContain(label)
    }
    expect(source).toContain('startRun')
    expect(source).toContain('onStart(values)')
  })

  it('lists run history and allows deleting finished runs', () => {
    for (const label of ['运行记录', '删除运行记录', '执行明细', '耗时', '已完成', '运行失败', '已取消']) {
      expect(source).toContain(label)
    }
    expect(source).toContain('onSelectRun')
    expect(source).toContain('onDeleteRun')
    expect(source).toContain('startBlockReason')
  })
})
