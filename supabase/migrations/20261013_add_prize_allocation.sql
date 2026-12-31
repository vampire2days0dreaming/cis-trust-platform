-- ============================================================
-- 2026-10-13 制度信任：奖金分配合同
-- 涉及奖金的项目：发起人发布时填分配方案；全体成员弹窗签署后才开始。
-- 平台不经手资金，仅保存约定记录。
-- 幂等，可重复运行。
-- ============================================================

-- 1) projects 加奖金相关字段
ALTER TABLE projects ADD COLUMN IF NOT EXISTS has_prize BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS prize_allocation TEXT;

-- 2) 奖金分配签署记录表（成员确认分配方案）
CREATE TABLE IF NOT EXISTS prize_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_prize_signatures_project ON prize_signatures(project_id);
CREATE INDEX IF NOT EXISTS idx_prize_signatures_user ON prize_signatures(user_id);

ALTER TABLE prize_signatures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "prize_signatures_select_members" ON prize_signatures;
CREATE POLICY "prize_signatures_select_members" ON prize_signatures FOR SELECT
  USING (is_project_member(project_id));

DROP POLICY IF EXISTS "prize_signatures_insert_own" ON prize_signatures;
CREATE POLICY "prize_signatures_insert_own" ON prize_signatures FOR INSERT
  WITH CHECK (user_id = auth.uid() AND is_project_member(project_id));
