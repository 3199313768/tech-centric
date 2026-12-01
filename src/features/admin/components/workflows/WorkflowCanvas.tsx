'use client'

import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Maximize, Minus, Plus, Redo2, Trash2, Undo2 } from 'lucide-react'
import { edgeGeometry, portPoint } from '@/features/studio/workflows/canvasGeometry'
import { addEdge, addNode, moveNodes } from '@/features/studio/workflows/graph'
import {
  WORKFLOW_CANVAS_HEIGHT as CANVAS_HEIGHT,
  WORKFLOW_CANVAS_WIDTH as CANVAS_WIDTH,
  WORKFLOW_NODE_HEIGHT as NODE_HEIGHT,
  WORKFLOW_NODE_WIDTH as NODE_WIDTH,
} from '@/features/studio/workflows/geometry'
import type { WorkflowDocument, WorkflowNodeKind } from '@/features/studio/workflows/types'
import { WorkflowMinimap } from './WorkflowMinimap'
import { WorkflowNode as WorkflowNodeCard } from './WorkflowNode'

interface WorkflowCanvasProps {
  workflow: WorkflowDocument
  selectedNodeIds: string[]
  selectedEdgeId: string | null
  mode: 'edit' | 'preview' | 'run'
  canUndo: boolean
  canRedo: boolean
  onSelectNode: (nodeId: string, additive: boolean) => void
  onClearSelection: () => void
  onSelectEdge: (edgeId: string | null) => void
  onDeleteEdge: (edgeId: string) => void
  onUpdateWorkflow: (workflow: WorkflowDocument) => void
  onUpdateNodeTitle: (nodeId: string, title: string) => void
  onRunBlock: (message: string | null) => void
  onUndo: () => void
  onRedo: () => void
  onOpenPalette: () => void
}

interface PanState {
  pointerId: number
  x: number
  y: number
  originX: number
  originY: number
}

interface PinchState {
  startDistance: number
  startZoom: number
  worldX: number
  worldY: number
}

const MIN_ZOOM = 0.35
const MAX_ZOOM = 2

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

export function WorkflowCanvas({
  workflow,
  selectedNodeIds,
  selectedEdgeId,
  mode,
  canUndo,
  canRedo,
  onSelectNode,
  onClearSelection,
  onSelectEdge,
  onDeleteEdge,
  onUpdateWorkflow,
  onUpdateNodeTitle,
  onRunBlock,
  onUndo,
  onRedo,
  onOpenPalette,
}: WorkflowCanvasProps) {
  const [connectionStart, setConnectionStart] = useState<{ nodeId: string; portId: string } | null>(null)
  const [connectionPoint, setConnectionPoint] = useState<{ x: number; y: number } | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const canvasRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<PanState | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchRef = useRef<PinchState | null>(null)
  /** wheel 监听只挂一次；通过 ref 读取最新 workflow，避免每次平移/缩放都重挂监听。 */
  const wheelStateRef = useRef({ workflow, onUpdateWorkflow })
  const readOnly = mode !== 'edit'

  useEffect(() => {
    wheelStateRef.current = { workflow, onUpdateWorkflow }
  })

  useEffect(() => {
    const element = canvasRef.current
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) setSize({ width: rect.width, height: rect.height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = canvasRef.current
    if (!element) return
    const handleWheel = (event: WheelEvent) => {
      const { workflow: currentWorkflow, onUpdateWorkflow: updateWorkflow } = wheelStateRef.current
      if (!event.ctrlKey && !event.metaKey) {
        event.preventDefault()
        updateWorkflow({ ...currentWorkflow, viewport: { ...currentWorkflow.viewport, x: currentWorkflow.viewport.x - event.deltaX, y: currentWorkflow.viewport.y - event.deltaY } })
        return
      }
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const pointerX = event.clientX - rect.left
      const pointerY = event.clientY - rect.top
      const nextZoom = clampZoom(currentWorkflow.viewport.zoom * Math.exp(-event.deltaY * 0.0015))
      const worldX = (pointerX - currentWorkflow.viewport.x) / currentWorkflow.viewport.zoom
      const worldY = (pointerY - currentWorkflow.viewport.y) / currentWorkflow.viewport.zoom
      updateWorkflow({ ...currentWorkflow, viewport: { x: pointerX - worldX * nextZoom, y: pointerY - worldY * nextZoom, zoom: nextZoom } })
    }
    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [])

  useEffect(() => {
    if (!connectionStart) return
    const finishConnection = () => {
      setConnectionStart(null)
      setConnectionPoint(null)
    }
    window.addEventListener('pointerup', finishConnection)
    return () => window.removeEventListener('pointerup', finishConnection)
  }, [connectionStart])

  const handlePanStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    // 画布内容被 .sg-workflow-canvas__surface 铺满，pointerdown 的 target 通常不是外层容器。
    // 只排除节点、连线、工具栏和小地图等交互件，其余空白区域都应能拖拽平移。
    const target = event.target
    if (target instanceof Element && target.closest('.sg-workflow-node, .sg-workflow-edge, .sg-workflow-canvas__toolbar, .sg-workflow-edge-popover, .sg-workflow-minimap, button, a, input, textarea, select')) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    event.currentTarget.setPointerCapture(event.pointerId)
    if (pointersRef.current.size >= 2) {
      const [first, second] = [...pointersRef.current.values()]
      const rect = event.currentTarget.getBoundingClientRect()
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      if (distance > 0) {
        const midX = (first.x + second.x) / 2 - rect.left
        const midY = (first.y + second.y) / 2 - rect.top
        pinchRef.current = {
          startDistance: distance,
          startZoom: workflow.viewport.zoom,
          worldX: (midX - workflow.viewport.x) / workflow.viewport.zoom,
          worldY: (midY - workflow.viewport.y) / workflow.viewport.zoom,
        }
        panRef.current = null
      }
      return
    }
    if (!readOnly) {
      onSelectEdge(null)
      onClearSelection()
    }
    panRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, originX: workflow.viewport.x, originY: workflow.viewport.y }
  }

  const handlePanMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (connectionStart && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect()
      setConnectionPoint({
        x: (event.clientX - rect.left - workflow.viewport.x) / workflow.viewport.zoom,
        y: (event.clientY - rect.top - workflow.viewport.y) / workflow.viewport.zoom,
      })
    }
    if (!pointersRef.current.has(event.pointerId)) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const [first, second] = [...pointersRef.current.values()]
      const rect = event.currentTarget.getBoundingClientRect()
      const distance = Math.hypot(first.x - second.x, first.y - second.y)
      const midX = (first.x + second.x) / 2 - rect.left
      const midY = (first.y + second.y) / 2 - rect.top
      const nextZoom = clampZoom(pinchRef.current.startZoom * (distance / pinchRef.current.startDistance))
      onUpdateWorkflow({ ...workflow, viewport: { x: midX - pinchRef.current.worldX * nextZoom, y: midY - pinchRef.current.worldY * nextZoom, zoom: nextZoom } })
      return
    }
    if (!panRef.current || panRef.current.pointerId !== event.pointerId) return
    onUpdateWorkflow({ ...workflow, viewport: { ...workflow.viewport, x: panRef.current.originX + event.clientX - panRef.current.x, y: panRef.current.originY + event.clientY - panRef.current.y } })
  }

  const handlePanEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    setConnectionStart(null)
    setConnectionPoint(null)
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
    if (panRef.current?.pointerId === event.pointerId) panRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const handleMove = (nodeId: string, delta: { x: number; y: number }) => {
    if (readOnly) return
    const nodeIds = selectedNodeIds.includes(nodeId) ? selectedNodeIds : [nodeId]
    onUpdateWorkflow(moveNodes(workflow, nodeIds, { x: delta.x / workflow.viewport.zoom, y: delta.y / workflow.viewport.zoom }))
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (readOnly || !canvasRef.current) return
    const payload = event.dataTransfer.getData('application/x-workflow-node')
    if (!payload) return
    try {
      const item = JSON.parse(payload) as { kind: WorkflowNodeKind; subtype: string; label: string }
      const rect = canvasRef.current.getBoundingClientRect()
      const position = { x: (event.clientX - rect.left - workflow.viewport.x) / workflow.viewport.zoom, y: (event.clientY - rect.top - workflow.viewport.y) / workflow.viewport.zoom }
      onUpdateWorkflow(addNode(workflow, { kind: item.kind, subtype: item.subtype, title: item.label, position }))
    } catch {
      onRunBlock('节点数据格式无法识别。')
    }
  }

  const changeZoom = (delta: number) => onUpdateWorkflow({ ...workflow, viewport: { ...workflow.viewport, zoom: clampZoom(workflow.viewport.zoom + delta) } })
  const fitCanvas = () => {
    if (workflow.nodes.length === 0) return
    const minX = Math.min(...workflow.nodes.map((node) => node.position.x)) - 80
    const minY = Math.min(...workflow.nodes.map((node) => node.position.y)) - 80
    const maxX = Math.max(...workflow.nodes.map((node) => node.position.x + NODE_WIDTH)) + 80
    const maxY = Math.max(...workflow.nodes.map((node) => node.position.y + NODE_HEIGHT)) + 80
    const width = Math.max(320, size.width || 800)
    const height = Math.max(240, size.height || 600)
    const zoom = clampZoom(Math.min((width - 24) / Math.max(1, maxX - minX), (height - 24) / Math.max(1, maxY - minY)))
    onUpdateWorkflow({
      ...workflow,
      viewport: {
        x: (width - (maxX - minX) * zoom) / 2 - minX * zoom,
        y: (height - (maxY - minY) * zoom) / 2 - minY * zoom,
        zoom,
      },
    })
  }

  // 节点 Map 只在 nodes 数组变化时重建，平移/缩放不会触发。
  const nodesById = useMemo(() => new Map(workflow.nodes.map((node) => [node.id, node])), [workflow.nodes])
  const getNode = (nodeId: string) => nodesById.get(nodeId)

  // 记录已连线的端口；未连线端口在节点上弱化显示，避免成对的小圆点像异常图标。
  const connectedPortKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const edge of workflow.edges) {
      keys.add(`${edge.source.nodeId}:${edge.source.portId}`)
      keys.add(`${edge.target.nodeId}:${edge.target.portId}`)
    }
    return keys
  }, [workflow.edges])

  const selectedEdge = selectedEdgeId ? workflow.edges.find((edge) => edge.id === selectedEdgeId) ?? null : null
  const edgeSource = selectedEdge ? getNode(selectedEdge.source.nodeId) ?? null : null
  const edgeTarget = selectedEdge ? getNode(selectedEdge.target.nodeId) ?? null : null
  const edgePopoverPosition = (() => {
    if (!selectedEdge || !edgeSource || !edgeTarget || readOnly) return null
    const geometry = edgeGeometry(selectedEdge, nodesById)
    if (!geometry) return null
    const left = workflow.viewport.x + geometry.labelX * workflow.viewport.zoom
    const top = workflow.viewport.y + geometry.labelY * workflow.viewport.zoom
    return {
      left: Math.min(Math.max(left, 128), Math.max(128, size.width - 128)),
      top: Math.min(Math.max(top, 104), Math.max(104, size.height - 16)),
    }
  })()

  const handleMinimapPan = (worldX: number, worldY: number) => {
    if (size.width === 0 || size.height === 0) return
    onUpdateWorkflow({ ...workflow, viewport: { x: size.width / 2 - worldX * workflow.viewport.zoom, y: size.height / 2 - worldY * workflow.viewport.zoom, zoom: workflow.viewport.zoom } })
  }

  return (
    <div className={`sg-workflow-canvas${readOnly ? ' sg-workflow-canvas--readonly' : ''}`} ref={canvasRef} aria-label="画布" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} onPointerDown={handlePanStart} onPointerMove={handlePanMove} onPointerUp={handlePanEnd} onPointerCancel={handlePanEnd}>
      <div className="sg-workflow-canvas__toolbar">
        <button type="button" className="sg-workflow-canvas__add" aria-label="添加节点" title="添加节点（⌘K）" disabled={readOnly} onClick={onOpenPalette}><Plus aria-hidden size={14} /><span>添加</span></button>
        <span className="sg-workflow-canvas__separator" aria-hidden />
        <button type="button" className="sg-icon-btn" aria-label="撤销" title="撤销（⌘Z）" onClick={onUndo} disabled={readOnly || !canUndo}><Undo2 aria-hidden size={15} /></button>
        <button type="button" className="sg-icon-btn" aria-label="重做" title="重做（⇧⌘Z）" onClick={onRedo} disabled={readOnly || !canRedo}><Redo2 aria-hidden size={15} /></button>
        <span className="sg-workflow-canvas__separator" aria-hidden />
        <button type="button" className="sg-icon-btn" aria-label="缩小" title="缩小" onClick={() => changeZoom(-0.1)}><Minus aria-hidden size={15} /></button>
        <span className="sg-workflow-canvas__zoom">{Math.round(workflow.viewport.zoom * 100)}%</span>
        <button type="button" className="sg-icon-btn" aria-label="放大" title="放大" onClick={() => changeZoom(0.1)}><Plus aria-hidden size={15} /></button>
        <button type="button" className="sg-icon-btn" aria-label="适配画布" title="适配画布" onClick={fitCanvas}><Maximize aria-hidden size={15} /></button>
      </div>

      <div className="sg-workflow-canvas__surface" style={{ transform: `translate(${workflow.viewport.x}px, ${workflow.viewport.y}px) scale(${workflow.viewport.zoom})`, width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}>
        <svg className={`sg-workflow-edges${readOnly ? ' sg-workflow-edges--readonly' : ''}`} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} aria-label="流程连线" role="group">
          {workflow.edges.map((edge) => {
            const geometry = edgeGeometry(edge, nodesById)
            if (!geometry) return null
            const selected = edge.id === selectedEdgeId
            const sourceTitle = getNode(edge.source.nodeId)?.title ?? '节点'
            const targetTitle = getNode(edge.target.nodeId)?.title ?? '节点'
            return (
              <g
                key={edge.id}
                className={`sg-workflow-edge${selected ? ' sg-workflow-edge--selected' : ''}${edge.source.portId === 'error' ? ' sg-workflow-edge--error' : ''}`}
                role={readOnly ? undefined : 'button'}
                tabIndex={readOnly ? -1 : 0}
                aria-label={readOnly ? undefined : `连线：${sourceTitle} → ${targetTitle}${edge.condition?.label ? `（${edge.condition.label}）` : ''}`}
                onKeyDown={(event) => {
                  if (readOnly) return
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectEdge(edge.id)
                  }
                }}
              >
                <path className="sg-workflow-edge__hit" d={geometry.path} onClick={() => { if (!readOnly) onSelectEdge(edge.id) }} />
                <path className="sg-workflow-edge__line" d={geometry.path} aria-hidden />
              </g>
            )
          })}
          {connectionStart && connectionPoint ? (() => {
            const source = getNode(connectionStart.nodeId)
            if (!source) return null
            const from = portPoint(source, 'output', connectionStart.portId)
            return <path className="sg-workflow-edge__preview" d={`M ${from.x} ${from.y} L ${connectionPoint.x} ${connectionPoint.y}`} aria-hidden />
          })() : null}
        </svg>
        {workflow.nodes.map((node) => <WorkflowNodeCard key={node.id} node={node} selected={selectedNodeIds.includes(node.id)} readOnly={readOnly} connectedPortKeys={connectedPortKeys} onSelect={onSelectNode} onMove={handleMove} onUpdateTitle={onUpdateNodeTitle} onStartConnection={(nodeId, portId) => { setConnectionStart({ nodeId, portId }); setConnectionPoint(null) }} onCompleteConnection={(nodeId, portId) => { if (connectionStart && connectionStart.nodeId !== nodeId) onUpdateWorkflow(addEdge(workflow, connectionStart, { nodeId, portId })); setConnectionStart(null) }} />)}

        {/* 标签独立于连线 SVG 渲染，避免被节点卡片裁切或压在卡片下面。 */}
        <svg className="sg-workflow-edge-label-layer" width={CANVAS_WIDTH} height={CANVAS_HEIGHT} aria-hidden>
          {workflow.edges.map((edge) => {
            const geometry = edgeGeometry(edge, nodesById)
            if (!geometry || !edge.condition?.label) return null
            const selected = edge.id === selectedEdgeId
            return (
              <g key={edge.id} className={`sg-workflow-edge${selected ? ' sg-workflow-edge--selected' : ''}${edge.source.portId === 'error' ? ' sg-workflow-edge--error' : ''}`}>
                <foreignObject
                  className="sg-workflow-edge__label-wrap"
                  x={geometry.labelX - 75}
                  y={geometry.labelY - 10}
                  width={150}
                  height={20}
                >
                  <div className="sg-workflow-edge__label-pill"><span>{edge.condition.label}</span></div>
                </foreignObject>
              </g>
            )
          })}
        </svg>
      </div>

      {selectedEdge && edgePopoverPosition && !readOnly ? (
        <div className="sg-workflow-edge-popover" style={{ left: edgePopoverPosition.left, top: edgePopoverPosition.top }} onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" className="sg-icon-btn sg-workflow-edge-popover__delete" aria-label="删除连线" title="删除连线" onClick={() => onDeleteEdge(selectedEdge.id)}><Trash2 aria-hidden size={13} /><span>删除</span></button>
        </div>
      ) : null}

      <WorkflowMinimap workflow={workflow} canvasWidth={size.width} canvasHeight={size.height} onPan={handleMinimapPan} />
    </div>
  )
}
