import { PageHeader, StatusMessage } from '@oxygen-design/patterns'
import { WorkflowWorkbench } from '@/features/admin/components/workflows/WorkflowWorkbench'
import { requireSuperAdminPage } from '@/features/auth/requireUser'
import { createClient } from '@/shared/supabase/server'
import { normalizeWorkflowCanvas } from '@/features/studio/workflows/normalize'
import { normalizeWorkflowRuns } from '@/features/studio/workflows/runs'
import { readWorkflowState } from '@/features/studio/workflows/stateStore'
import { getAdminNavLabel } from '@/features/admin/navigation'

export default async function AdminWorkflowsPage() {
  const { user } = await requireSuperAdminPage()
  if (!user) return null

  const state = await readWorkflowState(await createClient(), user.id)
  if (state.error) {
    return (
      <div className="oxygen-admin-page">
        <PageHeader title={getAdminNavLabel('/admin/workflows')} description="把思考方式画出来，再逐步变成可执行流程。" />
        <StatusMessage title="流程加载失败" tone="error">{state.error}</StatusMessage>
      </div>
    )
  }

  const initialMetadata = normalizeWorkflowCanvas(state.canvas)
  const initialRuns = normalizeWorkflowRuns(state.runs, initialMetadata.workflows)
  return <WorkflowWorkbench initialMetadata={initialMetadata} initialRuns={initialRuns} userId={user.id} />
}
