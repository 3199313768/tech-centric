-- 流程画布和运行记录放在本表。
-- auth user_metadata 会进入 session JWT，再被 @supabase/ssr 切进 Cookie；体积超过 Node 16KB 请求头上限时，整站返回 431。

CREATE TABLE IF NOT EXISTS public.workflow_user_state (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  canvas JSONB NOT NULL DEFAULT '{"version":1,"activeWorkflowId":null,"workflows":[]}'::jsonb,
  runs JSONB NOT NULL DEFAULT '{"version":1,"activeRunId":null,"runs":[]}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.workflow_user_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own workflow state" ON public.workflow_user_state;
CREATE POLICY "Users manage own workflow state"
  ON public.workflow_user_state
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

INSERT INTO public.workflow_user_state (user_id, canvas, runs)
SELECT
  id,
  CASE
    WHEN jsonb_typeof(raw_user_meta_data -> 'workflow_canvas') = 'object'
      THEN raw_user_meta_data -> 'workflow_canvas'
    ELSE '{"version":1,"activeWorkflowId":null,"workflows":[]}'::jsonb
  END,
  CASE
    WHEN jsonb_typeof(raw_user_meta_data -> 'workflow_runs') = 'object'
      THEN raw_user_meta_data -> 'workflow_runs'
    ELSE '{"version":1,"activeRunId":null,"runs":[]}'::jsonb
  END
FROM auth.users
WHERE raw_user_meta_data ? 'workflow_canvas'
   OR raw_user_meta_data ? 'workflow_runs'
ON CONFLICT (user_id) DO UPDATE
SET
  canvas = EXCLUDED.canvas,
  runs = EXCLUDED.runs,
  updated_at = NOW();

DELETE FROM auth.sessions
WHERE user_id IN (
  SELECT id
  FROM auth.users
  WHERE raw_user_meta_data ? 'workflow_canvas'
     OR raw_user_meta_data ? 'workflow_runs'
);

UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data - 'workflow_canvas' - 'workflow_runs'
WHERE raw_user_meta_data ? 'workflow_canvas'
   OR raw_user_meta_data ? 'workflow_runs';
