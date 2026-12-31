-- ============================================================
-- 2026-10-12 管理页数据统计函数
-- 仅管理员可调用；SECURITY DEFINER 绕过 RLS 拿全量计数 + 项目列表
-- （任务/互评/日志的 RLS 是「仅项目成员可见」，管理员非成员直接查看不到）
-- ============================================================
CREATE OR REPLACE FUNCTION get_admin_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION '仅管理员可查看数据统计';
  END IF;
  RETURN jsonb_build_object(
    'profiles',          (SELECT count(*) FROM profiles),
    'projects',          (SELECT count(*) FROM projects),
    'project_members',   (SELECT count(*) FROM project_members),
    'tasks',             (SELECT count(*) FROM tasks),
    'task_reviews',      (SELECT count(*) FROM task_reviews),
    'completion_reviews',(SELECT count(*) FROM completion_reviews),
    'project_diary',     (SELECT count(*) FROM project_diary),
    'evidence',          (SELECT count(*) FROM evidence),
    'reports',           (SELECT count(*) FROM reports),
    'appeals',           (SELECT count(*) FROM appeals),
    'project_list', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'title', p.title,
        'status', p.status,
        'member_count', (SELECT count(*) FROM project_members m WHERE m.project_id = p.id)
      ) ORDER BY p.created_at), '[]'::jsonb)
      FROM projects p
    )
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION get_admin_stats() FROM anon, public;
GRANT EXECUTE ON FUNCTION get_admin_stats() TO authenticated;
