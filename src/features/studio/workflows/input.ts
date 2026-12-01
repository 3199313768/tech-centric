import type { WorkflowPort, WorkflowValue } from './types'

/** 校验 JSON 输入解析结果，避免把任意对象直接塞进流程变量。 */
export function isWorkflowValue(value: unknown, depth = 0): value is WorkflowValue {
  if (depth > 4) return false
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every((item) => isWorkflowValue(item, depth + 1))
  if (typeof value !== 'object') return false
  return Object.values(value).every((item) => isWorkflowValue(item, depth + 1))
}

export type ParseInputResult =
  | { ok: true; value: WorkflowValue }
  | { ok: false; error: string }

/** 把字符串表单值按端口类型转换成流程输入；空的可选值返回 null。 */
export function parseInputValue(port: WorkflowPort, raw: string): ParseInputResult {
  const text = raw.trim()
  if (!text) {
    if (port.required) return { ok: false, error: `请填写「${port.name}」。` }
    return { ok: true, value: port.dataType === 'text' ? '' : null }
  }
  if (port.dataType === 'number') {
    const number = Number(text)
    return Number.isFinite(number) ? { ok: true, value: number } : { ok: false, error: `「${port.name}」需要数字。` }
  }
  if (port.dataType === 'boolean') return { ok: true, value: text === 'true' }
  if (port.dataType === 'json') {
    try {
      const parsed: unknown = JSON.parse(text)
      return isWorkflowValue(parsed) ? { ok: true, value: parsed } : { ok: false, error: `「${port.name}」不是有效的 JSON。` }
    } catch {
      return { ok: false, error: `「${port.name}」不是有效的 JSON。` }
    }
  }
  return { ok: true, value: text }
}
