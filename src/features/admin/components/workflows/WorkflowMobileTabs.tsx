'use client'

import type { WorkflowRailTab } from './WorkflowSidebar'

type MobileView = 'canvas' | 'rail' | 'inspector'
type MobileTab = 'canvas' | WorkflowRailTab | 'inspector'

const MOBILE_TABS: ReadonlyArray<{ view: MobileTab; label: string }> = [
  { view: 'canvas', label: '画布' },
  { view: 'flows', label: '流程' },
  { view: 'nodes', label: '节点' },
  { view: 'templates', label: '模板' },
  { view: 'inspector', label: '属性' },
]

interface WorkflowMobileTabsProps {
  mobileView: MobileView
  railTab: WorkflowRailTab
  onSelect: (view: MobileTab) => void
}

/** 窄屏底部导航：画布 / 流程 / 节点 / 模板 / 属性。 */
export function WorkflowMobileTabs({ mobileView, railTab, onSelect }: WorkflowMobileTabsProps) {
  return (
    <nav className="sg-workflow-mobile-tabs" aria-label="移动端视图">
      {MOBILE_TABS.map(({ view, label }) => {
        const active = view === 'canvas' || view === 'inspector'
          ? mobileView === view
          : mobileView === 'rail' && railTab === view
        return (
          <button
            key={view}
            type="button"
            aria-pressed={active}
            className={active ? 'is-active' : undefined}
            onClick={() => onSelect(view)}
          >{label}</button>
        )
      })}
    </nav>
  )
}
