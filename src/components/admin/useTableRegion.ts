'use client'

import { useEffect, type RefObject } from 'react'

/**
 * Oxygen Table 把横向滚动放在内部 wrapper 上，组件 props 无法直接给 wrapper 加属性。
 * 这里在 table 的父节点补 `role=region` + `tabindex=0`，键盘用户才能聚焦容器、
 * 用方向键横向滚动，符合“可横向滚动表格必须是可聚焦区域”的无障碍约定。
 */
export function useTableRegion(
  tableRef: RefObject<HTMLTableElement | null>,
  label: string,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return
    const wrapper = tableRef.current?.parentElement
    if (!wrapper) return

    wrapper.classList.add('oxygen-admin-table-region')
    wrapper.setAttribute('tabindex', '0')
    wrapper.setAttribute('role', 'region')
    wrapper.setAttribute('aria-label', label)

    return () => {
      wrapper.classList.remove('oxygen-admin-table-region')
      wrapper.removeAttribute('role')
      wrapper.removeAttribute('aria-label')
      wrapper.removeAttribute('tabindex')
    }
  }, [enabled, label, tableRef])
}
