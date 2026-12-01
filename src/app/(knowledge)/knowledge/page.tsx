import { Suspense } from 'react'
import { ForbiddenPanel } from '@/features/auth/components/ForbiddenPanel'
import { SearchBar } from '@/features/content/components/knowledge/browse/SearchBar'
import { getSessionProfile } from '@/features/auth/getSessionProfile'
import { SITE_ROLE } from '@/features/auth/roles'
import { RecordList } from '@/features/content/components/knowledge/browse/RecordList'
import { MobileFab } from '@/features/content/components/knowledge/capture/MobileFab'
import { TagFilterBar } from '@/features/content/components/knowledge/browse/TagFilterBar'
import { SpiritSubpageHero } from '@/shared/ui/spirit/shell/SpiritSubpageHero'
import { SitePageFallback } from '@/shared/ui/spirit/feedback/SitePageFallback'
import { fetchKnowledgePageData } from '@/features/content/knowledge/queries'
import { parseKnowledgeSearchParams } from '@/features/content/knowledge/types'

export const metadata = {
  title: 'Knowledge Base',
  description: 'Personal fragmented knowledge and snippets',
}

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

async function KnowledgePageContent({ searchParams }: PageProps) {
  const profile = await getSessionProfile()
  if (!profile || profile.role !== SITE_ROLE.super_admin) {
    return <ForbiddenPanel />
  }

  const resolvedParams = await searchParams
  const { query, tagsFilter, typeFilter } = parseKnowledgeSearchParams(resolvedParams)
  const { records, uniqueTags, hasMore, recordsError } = await fetchKnowledgePageData(profile.user.id, {
    query,
    tagsFilter,
    typeFilter,
  })

  return (
    <div className="spirit-garden-content sg-subpage sg-subpage--archive">
      <SpiritSubpageHero
        theme="archive"
        eyebrow="SpiritGarden Archive"
        title="碎片知识库"
        lead={
          <>
            按 <kbd className="sg-kb-kbd">Cmd</kbd> + <kbd className="sg-kb-kbd">K</kbd>{' '}
            随时快速归档；支持笔记、代码、图片与附件。
          </>
        }
        stats={[
          { label: '当前记录', value: records.length },
          { label: '标签数', value: uniqueTags.length },
        ]}
      />

      <div className="sg-toolbar-row sg-kb-toolbar">
        <SearchBar initialQuery={query} initialTags={tagsFilter} initialType={typeFilter} />
      </div>

      {uniqueTags.length > 0 ? (
        <div className="sg-kb-tag-mobile-only">
          <h3 className="sg-kb-sidebar-title">常用标签</h3>
          <TagFilterBar
            tags={uniqueTags}
            activeTags={tagsFilter}
            query={query}
            typeFilter={typeFilter}
            variant="mobile"
          />
        </div>
      ) : null}

      <div className="sg-kb-layout">
        <main className="sg-kb-main">
          {recordsError ? (
            <div className="sg-kb-error">
              加载记录失败：{recordsError.message}
            </div>
          ) : (
            <RecordList
              initialRecords={records}
              initialHasMore={hasMore}
              initialQuery={query}
              initialTags={tagsFilter}
              initialType={typeFilter}
            />
          )}
        </main>

        <aside className="sg-kb-sidebar">
          <div className="sg-kb-sidebar-sticky">
            <h3 className="sg-kb-sidebar-title">常用标签</h3>
            <TagFilterBar
              tags={uniqueTags}
              activeTags={tagsFilter}
              query={query}
              typeFilter={typeFilter}
              variant="sidebar"
            />
          </div>
        </aside>
      </div>

      <MobileFab />
    </div>
  )
}

export default function KnowledgePage(props: PageProps) {
  return (
    <Suspense fallback={<SitePageFallback label="知识库" variant="knowledge" />}>
      <KnowledgePageContent {...props} />
    </Suspense>
  )
}
