/**
 * 把「内容创作流水线」示例流程写入已存在的 workflow_user_state 记录。
 *
 * 用法：
 *   pnpm exec ts-node --project tsconfig.json --compiler-options '{"module":"CommonJS","moduleResolution":"node"}' scripts/workflows/seed-starter.ts [user-id]
 *
 * 不传 user-id 时处理表内所有用户；脚本幂等：已存在同名流程时只切换 activeWorkflowId，不重复追加。
 */
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import { createStarterWorkflow } from '../../src/features/studio/workflows/starter'

dotenv.config({ path: '.env.local', override: true })
dotenv.config({ override: true })

const STARTER_NAME = '内容创作流水线'
const TABLE = 'workflow_user_state'

type UnknownRecord = Record<string, unknown>

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as UnknownRecord : null
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) throw new Error('缺少 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY')

  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const args = process.argv.slice(2)
  const refresh = args.includes('--refresh')
  const userId = args.find((arg) => !arg.startsWith('--'))?.trim()
  let query = supabase.from(TABLE).select('user_id, canvas')
  if (userId) query = query.eq('user_id', userId)
  const { data, error } = await query
  if (error) throw new Error(`读取 workflow_user_state 失败：${error.message}`)
  if (!data || data.length === 0) {
    console.log('没有找到 workflow_user_state 记录；新用户访问页面时会自动获得示例流程。')
    return
  }

  for (const row of data) {
    const canvas = asRecord(row.canvas) ?? {}
    const workflows = Array.isArray(canvas.workflows) ? canvas.workflows : []
    const existingIndex = workflows.findIndex((workflow) => asRecord(workflow)?.name === STARTER_NAME)
    const existing = existingIndex >= 0 ? workflows[existingIndex] : null
    const starter = existing && !refresh ? existing : createStarterWorkflow()
    const starterId = asRecord(starter)?.id
    const nextWorkflows = existingIndex >= 0 && refresh
      ? workflows.map((workflow, index) => index === existingIndex ? starter : workflow)
      : existing
        ? workflows
        : [...workflows, starter]
    const nextCanvas = {
      ...canvas,
      version: 1,
      activeWorkflowId: typeof starterId === 'string' ? starterId : null,
      workflows: nextWorkflows,
    }
    const { error: saveError } = await supabase.from(TABLE).upsert(
      { user_id: row.user_id, canvas: nextCanvas, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
    if (saveError) throw new Error(`写入用户 ${row.user_id} 失败：${saveError.message}`)
    console.log(`${existing ? (refresh ? '已刷新' : '已切换到') : '已追加'}示例流程：${row.user_id}（共 ${nextCanvas.workflows.length} 条流程）`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
