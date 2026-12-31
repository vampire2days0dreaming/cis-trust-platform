-- ============================================================
-- 2026-10-11 制度信任：项目协议签署（预先立约）
-- 三类强制协议（保密/原创/协作）在发起或加入项目时签署，记录签名。
-- 幂等，可重复运行。
-- ============================================================

CREATE TABLE IF NOT EXISTS project_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agreement_version TEXT NOT NULL DEFAULT 'v1',
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_project_agreements_project ON project_agreements(project_id);
CREATE INDEX IF NOT EXISTS idx_project_agreements_user ON project_agreements(user_id);

ALTER TABLE project_agreements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agreements_select_members" ON project_agreements;
CREATE POLICY "agreements_select_members" ON project_agreements FOR SELECT
  USING (is_project_member(project_id));

DROP POLICY IF EXISTS "agreements_insert_own" ON project_agreements;
CREATE POLICY "agreements_insert_own" ON project_agreements FOR INSERT
  WITH CHECK (user_id = auth.uid() AND is_project_member(project_id));
