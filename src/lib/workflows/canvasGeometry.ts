import { WORKFLOW_NODE_HEIGHT, WORKFLOW_NODE_WIDTH } from './geometry'
import type { WorkflowEdge, WorkflowNode } from './types'

export type CanvasPoint = { x: number; y: number }

export type EdgeGeometry = {
  path: string
  labelX: number
  labelY: number
  from: CanvasPoint
  to: CanvasPoint
}

/** 计算端口在画布坐标系中的锚点；输入在节点顶部，输出在底部。 */
export function portPoint(node: WorkflowNode, side: 'input' | 'output', portId: string): CanvasPoint {
  const ports = side === 'input' ? node.inputs : node.outputs
  const index = Math.max(0, ports.findIndex((port) => port.id === portId))
  const count = Math.max(1, ports.length)
  const spacing = side === 'output' ? 34 : 28
  return {
    x: node.position.x + WORKFLOW_NODE_WIDTH / 2 + (index - (count - 1) / 2) * spacing,
    y: node.position.y + (side === 'input' ? 0 : WORKFLOW_NODE_HEIGHT),
  }
}

/** 计算连线路径与标签位置；error 端口向右绕行，避免穿过中间的节点。 */
export function edgeGeometry(
  edge: WorkflowEdge,
  nodesById: ReadonlyMap<string, WorkflowNode>,
): EdgeGeometry | null {
  const source = nodesById.get(edge.source.nodeId)
  const target = nodesById.get(edge.target.nodeId)
  if (!source || !target) return null
  const from = portPoint(source, 'output', edge.source.portId)
  const to = portPoint(target, 'input', edge.target.portId)
  const isError = edge.source.portId === 'error'
  const bend = Math.max(24, Math.min(90, Math.abs(to.y - from.y) / 2))
  const controlX = isError ? Math.max(from.x, to.x) + 400 : 0
  const c1 = isError ? { x: controlX, y: from.y } : { x: from.x, y: from.y + bend }
  const c2 = isError ? { x: controlX, y: to.y } : { x: to.x, y: to.y - bend }
  return {
    path: `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`,
    labelX: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8,
    labelY: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8,
    from,
    to,
  }
}
