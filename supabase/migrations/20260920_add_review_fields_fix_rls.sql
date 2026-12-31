-- ============================================================
-- 2026-09-20 待审核（学生证审核）功能修复
-- 请在 Supabase Dashboard -> SQL Editor 中整体运行本文件
-- ============================================================

-- 1) profiles 表增加「学生证审核」相关字段
--    review_status 默认 'approved'：已存在的用户视为已通过，避免全部挤进待审核队列；
--    新注册用户由前端显式写入 'pending'。
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'approved';

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS student_card_image TEXT;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS phone TEXT;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- ============================================================
-- 2) 修复 RLS 无限递归
--    原 project_members 的 SELECT 策略自引用了 project_members 自身，
--    导致查询 profiles 时触发 "infinite recursion detected in policy"。
--    改用 SECURITY DEFINER 函数判断成员关系，函数以表所有者身份执行、绕过 RLS，
--    从而打断递归。
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_project_member(_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM project_members
    WHERE project_id = _project_id AND user_id = auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_project_member(uuid) TO authenticated, anon;

DROP POLICY IF EXISTS "团队成员可以查看项目成员" ON project_members;

CREATE POLICY "团队成员可以查看项目成员"
  ON project_members FOR SELECT
  USING (
    auth.uid() IN (SELECT owner_id FROM projects WHERE id = project_members.project_id)
    OR public.is_project_member(project_members.project_id)
  );
