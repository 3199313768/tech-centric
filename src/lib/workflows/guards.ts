import type { WorkflowAiConfig, WorkflowExecutionMode, WorkflowNodeColor, WorkflowNodeKind, WorkflowPortDataType } from './types'

const NODE_KINDS: readonly WorkflowNodeKind[] = ['thinking', 'human', 'ai', 'system', 'control']
const NODE_COLORS: readonly WorkflowNodeColor[] = ['green', 'gold', 'rose', 'blue', 'slate']
const PORT_DATA_TYPES: readonly WorkflowPortDataType[] = ['text', 'number', 'boolean', 'json']
const EXECUTION_MODES: readonly WorkflowExecutionMode[] = ['manual', 'configured', 'disabled']
const RESPONSE_FORMATS: readonly WorkflowAiConfig['responseFormat'][] = ['text', 'json']

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return (allowed as readonly string[]).includes(value)
}

export function isWorkflowNodeKind(value: string): value is WorkflowNodeKind {
  return isOneOf(value, NODE_KINDS)
}

export function isWorkflowNodeColor(value: string): value is WorkflowNodeColor {
  return isOneOf(value, NODE_COLORS)
}

export function isWorkflowPortDataType(value: string): value is WorkflowPortDataType {
  return isOneOf(value, PORT_DATA_TYPES)
}

export function isWorkflowExecutionMode(value: string): value is WorkflowExecutionMode {
  return isOneOf(value, EXECUTION_MODES)
}

export function isWorkflowResponseFormat(value: string): value is WorkflowAiConfig['responseFormat'] {
  return isOneOf(value, RESPONSE_FORMATS)
}
