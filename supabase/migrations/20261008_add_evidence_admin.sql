-- ============================================================
-- 2026-10-08 成果审核 admin 功能
-- 加 profiles.is_admin 标记 + is_admin() 助手；evidence 开放 admin 读/改；
-- 顺带让 admin 能查看全部 profiles / appeals（补 RLS，让 Admin 页真正可用）。
-- 幂等，可重复运行。
-- ============================================================

-- 1) profiles 加 is_admin 标记
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

-- 2) is_admin() 助手（SECURITY DEFINER 读当前用户自己的 is_admin，
--    绕过 profiles RLS，避免在 profiles 策略里自引用导致递归）
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT is_admin FROM profiles WHERE user_id = auth.uid()), false);
$$;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated, anon;

-- 3) evidence：admin 可查看全部 + 更新状态（通过/不通过）
DROP POLICY IF EXISTS "evidence_select_own_or_public" ON evidence;
CREATE POLICY "evidence_select_own_or_public" ON evidence FOR SELECT
  USING (user_id = auth.uid() OR status = 'approved' OR is_admin());

DROP POLICY IF EXISTS "evidence_update_admin" ON evidence;
CREATE POLICY "evidence_update_admin" ON evidence FOR UPDATE
  USING (is_admin());

-- 4) profiles：admin 可查看全部（新增 permissive 策略，与原策略 OR）
DROP POLICY IF EXISTS "admins_select_all_profiles" ON profiles;
CREATE POLICY "admins_select_all_profiles" ON profiles FOR SELECT
  USING (is_admin());

-- 5) appeals：admin 可查看全部
DROP POLICY IF EXISTS "appeals_select_admin" ON appeals;
CREATE POLICY "appeals_select_admin" ON appeals FOR SELECT
  USING (is_admin());
