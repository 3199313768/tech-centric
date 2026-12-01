'use client'

import dynamic from 'next/dynamic'

const SpiritCursorTrail = dynamic(
  () => import('@/features/portfolio/components/shell/SpiritCursorTrail').then((module) => ({ default: module.SpiritCursorTrail })),
  { ssr: false },
)
const SpiritCursor = dynamic(
  () => import('@/features/portfolio/components/shell/SpiritCursor').then((module) => ({ default: module.SpiritCursor })),
  { ssr: false },
)

export function SpiritCursorLayer() {
  return (
    <>
      <SpiritCursorTrail />
      <SpiritCursor />
    </>
  )
}
