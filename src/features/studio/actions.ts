'use server'

import { requireSuperAdmin } from '@/features/auth/requireUser'
import { runRagReindexNow } from '@/features/ai-assistant/rag/reindexTrigger'
import type { RagIndexStats } from '@/features/ai-assistant/rag/indexer'

export async function triggerRagReindex(): Promise<{ error: string | null; stats?: RagIndexStats }> {
  const { error: authError } = await requireSuperAdmin()
  if (authError) return { error: authError }

  return runRagReindexNow()
}
