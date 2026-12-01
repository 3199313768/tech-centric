'use client'

import { useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { WORKFLOW_NODE_HEIGHT as NODE_HEIGHT, WORKFLOW_NODE_WIDTH as NODE_WIDTH } from '@/features/studio/workflows/geometry'
import type { WorkflowDocument } from '@/features/studio/workflows/types'

const MAP_WIDTH = 168
const MAP_HEIGHT = 112
const MAP_PADDING = 8

interface WorkflowMinimapProps {
  workflow: WorkflowDocument
  canvasWidth: number
  canvasHeight: number
  onPan: (worldX: number, worldY: number) => void
}

/** 画布缩略图：显示节点分布和当前视口，点击/拖动可直接跳转。 */
export function WorkflowMinimap({ workflow, canvasWidth, canvasHeight, onPan }: WorkflowMinimapProps) {
  const draggingRef = useRef(false)
  if (workflow.nodes.length === 0) return null

  const minX = Math.min(...workflow.nodes.map((node) => node.position.x)) - 40
  const minY = Math.min(...workflow.nodes.map((node) => node.position.y)) - 40
  const maxX = Math.max(...workflow.nodes.map((node) => node.position.x + NODE_WIDTH)) + 40
  const maxY = Math.max(...workflow.nodes.map((node) => node.position.y + NODE_HEIGHT)) + 40
  const worldWidth = Math.max(1, maxX - minX)
  const worldHeight = Math.max(1, maxY - minY)
  const scale = Math.max(0.001, Math.min((MAP_WIDTH - MAP_PADDING * 2) / worldWidth, (MAP_HEIGHT - MAP_PADDING * 2) / worldHeight))
  const offsetX = (MAP_WIDTH - worldWidth * scale) / 2
  const offsetY = (MAP_HEIGHT - worldHeight * scale) / 2
  const toMapX = (worldX: number) => offsetX + (worldX - minX) * scale
  const toMapY = (worldY: number) => offsetY + (worldY - minY) * scale

  const zoom = workflow.viewport.zoom
  const visibleWorld = {
    x: -workflow.viewport.x / zoom,
    y: -workflow.viewport.y / zoom,
    width: canvasWidth / zoom,
    height: canvasHeight / zoom,
  }
  const visibleRect = {
    x: toMapX(Math.max(visibleWorld.x, minX)),
    y: toMapY(Math.max(visibleWorld.y, minY)),
    width: Math.max(2, Math.min(visibleWorld.width, worldWidth) * scale),
    height: Math.max(2, Math.min(visibleWorld.height, worldHeight) * scale),
  }

  const panTo = (clientX: number, clientY: number, element: SVGSVGElement) => {
    const rect = element.getBoundingClientRect()
    const mapX = ((clientX - rect.left) / rect.width) * MAP_WIDTH
    const mapY = ((clientY - rect.top) / rect.height) * MAP_HEIGHT
    const worldX = minX + (mapX - offsetX) / scale
    const worldY = minY + (mapY - offsetY) / scale
    onPan(worldX, worldY)
  }

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    event.preventDefault()
    draggingRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    panTo(event.clientX, event.clientY, event.currentTarget)
  }
  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return
    panTo(event.clientX, event.clientY, event.currentTarget)
  }
  const stopDragging = () => { draggingRef.current = false }

  /**
   * 缩略图原本只有指针拖拽，键盘用户无法操作，却又对屏幕阅读器 aria-hidden。
   * 这里补方向键平移：以当前视口中心为基准，按世界坐标移动。
   */
  const handleKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    const step = 120
    const delta = event.key === 'ArrowLeft' ? { x: -step, y: 0 }
      : event.key === 'ArrowRight' ? { x: step, y: 0 }
        : event.key === 'ArrowUp' ? { x: 0, y: -step }
          : event.key === 'ArrowDown' ? { x: 0, y: step }
            : null
    if (!delta) return
    event.preventDefault()
    onPan(visibleWorld.x + visibleWorld.width / 2 + delta.x, visibleWorld.y + visibleWorld.height / 2 + delta.y)
  }

  return (
    <div className="sg-workflow-minimap">
      <svg
        width={MAP_WIDTH}
        height={MAP_HEIGHT}
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="group"
        tabIndex={0}
        aria-label="流程缩略图：拖动定位，或使用方向键平移画布"
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      >
        <rect className="sg-workflow-minimap__backdrop" x={0} y={0} width={MAP_WIDTH} height={MAP_HEIGHT} rx={8} />
        {workflow.nodes.map((node) => (
          <rect
            key={node.id}
            className={`sg-workflow-minimap__node sg-workflow-minimap__node--${node.color}`}
            x={toMapX(node.position.x)}
            y={toMapY(node.position.y)}
            width={Math.max(3, NODE_WIDTH * scale)}
            height={Math.max(2, NODE_HEIGHT * scale)}
            rx={2}
          />
        ))}
        {canvasWidth > 0 && canvasHeight > 0 ? <rect className="sg-workflow-minimap__viewport" x={visibleRect.x} y={visibleRect.y} width={visibleRect.width} height={visibleRect.height} rx={2} /> : null}
      </svg>
    </div>
  )
}
