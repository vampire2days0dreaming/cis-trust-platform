-- ============================================================
-- 2026-10-12 申请加入项目流程
-- 1) project_applications 加 INSERT 策略（用户申请加入）
-- 2) accept_application / reject_application（SECURITY DEFINER，负责人通过/拒绝，
--    通过时自动写入 project_members）
-- 幂等，可重复运行。
-- ============================================================

-- 1) 用户可提交申请（不能重复：表已有 UNIQUE(project_id, user_id)）
DROP POLICY IF EXISTS "applications_insert_own" ON project_applications;
CREATE POLICY "applications_insert_own" ON project_applications FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- 2) 通过申请：负责人操作，更新状态 + 加入成员
CREATE OR REPLACE FUNCTION accept_application(_application_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_id uuid;
  v_user_id uuid;
BEGIN
  SELECT project_id, user_id INTO v_project_id, v_user_id
  FROM project_applications WHERE id = _application_id;

  IF NOT EXISTS (SELECT 1 FROM projects WHERE id = v_project_id AND owner_id = auth.uid()) THEN
    RAISE EXCEPTION '仅项目负责人可处理申请';
  END IF;

  UPDATE project_applications
  SET status = 'accepted', reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  WHERE id = _application_id;

  INSERT INTO project_members (project_id, user_id, role)
  VALUES (v_project_id, v_user_id, 'member')
  ON CONFLICT (project_id, user_id) DO NOTHING;
END;
$$;

-- 3) 拒绝申请：负责人操作，仅更新状态
CREATE OR REPLACE FUNCTION reject_application(_application_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_id uuid;
BEGIN
  SELECT project_id INTO v_project_id FROM project_applications WHERE id = _application_id;

  IF NOT EXISTS (SELECT 1 FROM projects WHERE id = v_project_id AND owner_id = auth.uid()) THEN
    RAISE EXCEPTION '仅项目负责人可处理申请';
  END IF;

  UPDATE project_applications
  SET status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  WHERE id = _application_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION accept_application(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION reject_application(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION accept_application(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION reject_application(uuid) TO authenticated;
