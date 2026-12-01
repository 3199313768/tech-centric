import { SpiritLoadingIndicator } from '@/shared/ui/spirit/feedback/SpiritLoadingIndicator'
import { SpiritPageSkeleton } from '@/shared/ui/spirit/feedback/SpiritPageSkeleton'
import {
  ArchivePageSkeleton,
  HerbPageSkeleton,
  HomePageSkeleton,
  KnowledgePageSkeleton,
  ResourcesPageSkeleton,
  WorkshopPageSkeleton,
  type SitePageSkeletonVariant,
} from '@/shared/ui/spirit/feedback/skeletons'

interface SitePageFallbackProps {
  label?: string
  variant?: SitePageSkeletonVariant
}

function renderPageSkeleton(variant: SitePageSkeletonVariant) {
  switch (variant) {
    case 'home':
      return <HomePageSkeleton />
    case 'resources':
      return <ResourcesPageSkeleton />
    case 'archive':
      return <ArchivePageSkeleton />
    case 'workshop':
      return <WorkshopPageSkeleton />
    case 'herb':
      return <HerbPageSkeleton />
    case 'knowledge':
      return <KnowledgePageSkeleton />
    default:
      return <SpiritPageSkeleton />
  }
}

export function SitePageFallback({ label = '页面', variant = 'default' }: SitePageFallbackProps) {
  return (
    <div className="sg-page sg-page-skeleton" aria-busy="true">
      {renderPageSkeleton(variant)}
      <SpiritLoadingIndicator label={`${label}加载中…`} />
    </div>
  )
}
