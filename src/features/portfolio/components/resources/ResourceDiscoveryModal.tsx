'use client'

import { motion } from 'framer-motion'
import type { ResourceItem } from '@/features/content/resources/types'

interface ResourceDiscoveryModalProps {
  isOpen: boolean
  isMobile: boolean
  modalPad: string
  overlayPad: string
  discoveredItems: ResourceItem[]
  onClose: () => void
  onAddToLibrary: (item: ResourceItem) => void
  onRemoveItem: (item: ResourceItem) => void
}

export function ResourceDiscoveryModal({
  isOpen,
  isMobile,
  modalPad,
  overlayPad,
  discoveredItems,
  onClose,
  onAddToLibrary,
  onRemoveItem,
}: ResourceDiscoveryModalProps) {
  if (!isOpen) return null

  return (
    <div
      className="sg-resource-modal-shell"
      style={{ zIndex: 1500, padding: overlayPad }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="sg-resource-modal-panel"
        style={{
          maxWidth: '800px',
          maxHeight: isMobile ? '88dvh' : '80vh',
          padding: modalPad,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sg-resource-discovery-head"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: isMobile ? '20px' : '32px',
            gap: '12px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.8rem', color: 'var(--sg-accent-strong)', margin: '0 0 8px' }}>
              ✨ AI 发现灵感
            </h2>
            <p style={{ color: 'var(--sg-text-secondary)', margin: 0 }}>
              基于高级前端趋势为您探测到的新物种
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭发现弹窗"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--sg-text-muted)',
              fontSize: '24px',
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {discoveredItems.map((item) => (
            <div
              key={item.id}
              className="sg-resource-discovery-item"
              style={{
                padding: isMobile ? '16px' : '24px',
                borderRadius: '12px',
                border: '1px solid var(--sg-border-subtle)',
                background: 'rgba(255,255,255,0.03)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: isMobile ? 'stretch' : 'center',
                gap: isMobile ? '12px' : '20px',
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span
                    style={{
                      fontSize: '10px',
                      padding: '2px 6px',
                      background: 'rgba(180, 58, 36, 0.1)',
                      color: 'var(--sg-accent-strong)',
                      borderRadius: '4px',
                      border: '1px solid color-mix(in srgb, var(--sg-accent) 30%, transparent)',
                      fontWeight: 600,
                    }}
                  >
                    {(item as ResourceItem & { source?: string }).source || 'AI 发现'}
                  </span>
                  <h4 style={{ margin: 0, fontSize: '1.1rem' }}>{item.name}</h4>
                </div>
                <p style={{ fontSize: '0.9rem', color: 'var(--sg-text-muted)', margin: '0 0 12px', lineHeight: 1.5 }}>
                  {item.description}
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {item.tags?.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: '11px',
                        padding: '2px 6px',
                        background: 'color-mix(in srgb, var(--sg-accent-soft) 35%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--sg-accent) 18%, transparent)',
                        borderRadius: '4px',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div
                className="sg-resource-discovery-actions"
                style={{ display: 'flex', gap: '8px', flexDirection: isMobile ? 'row' : 'column' }}
              >
                <button
                  type="button"
                  onClick={() => onAddToLibrary(item)}
                  style={{
                    padding: isMobile ? '10px 14px' : '8px 16px',
                    minHeight: 'var(--sg-touch-min)',
                    borderRadius: '6px',
                    background: 'color-mix(in srgb, var(--sg-accent) 10%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--sg-accent) 50%, transparent)',
                    color: 'var(--sg-accent-strong)',
                    fontSize: '13px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  加入库
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item)}
                  style={{
                    padding: isMobile ? '10px 14px' : '8px 16px',
                    minHeight: 'var(--sg-touch-min)',
                    borderRadius: '6px',
                    background: 'color-mix(in srgb, var(--sg-error) 10%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--sg-error) 30%, transparent)',
                    color: 'var(--sg-error)',
                    fontSize: '13px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  移除
                </button>
              </div>
            </div>
          ))}
        </div>

        {discoveredItems.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'var(--sg-text-muted)', padding: '40px' }}>
            正在为您连接趋势引擎...
          </p>
        ) : null}
      </motion.div>
    </div>
  )
}
