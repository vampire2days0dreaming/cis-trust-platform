-- ============================================================
-- 2026-10-06 补齐 OngoingProjects / ProjectStatusManager 所需的 5 张缺失表
-- （旧 migration 20260206~09 用 INT/BIGINT 主键，与线上 UUID 主键不兼容，从未应用）
-- 本次按 UUID 主键重写，并一并补齐 projects 缺列、appeals.email、type 枚举、两个定时函数。
-- 全部幂等，可重复运行。
-- ============================================================

-- 1) 日历事件表（OngoingProjects 的「日历」tab）
CREATE TABLE IF NOT EXISTS project_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  date DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  visible_to_all BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_project_events_project_id ON project_events(project_id);

-- 2) 轻量任务表（OngoingProjects 的「任务分配」tab，与 tasks 表无关）
CREATE TABLE IF NOT EXISTS project_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assignee UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assignee_name TEXT,
  due DATE,
  completed BOOLEAN DEFAULT FALSE,
  verify TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_project_tasks_project_id ON project_tasks(project_id);

-- 3) 项目群聊/私聊消息表
CREATE TABLE IF NOT EXISTS project_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  from_user UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  from_name TEXT,
  to_user UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  to_name TEXT,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_project_messages_project_id ON project_messages(project_id);

-- 4) 项目日记表
--    注意：前端 addDiary 不传 title，故 title 给默认 '' 避免 title.slice 报错
CREATE TABLE IF NOT EXISTS project_diary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  diary_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_diary_project_id ON project_diary(project_id);
CREATE INDEX IF NOT EXISTS idx_project_diary_created_by ON project_diary(created_by);

-- 5) 项目状态变更历史表（ProjectStatusManager 使用）
CREATE TABLE IF NOT EXISTS project_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_project_status_history_project_id ON project_status_history(project_id);

-- ============================================================
-- 6) projects 缺失列（ProjectStatusManager / 状态归档用）
-- ============================================================
ALTER TABLE projects ADD COLUMN IF NOT EXISTS max_team_size INT DEFAULT 10;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS status_note TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS last_reminder_sent_at TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS final_deadline DATE;

-- ============================================================
-- 7) appeals：加 email 列 + 放宽 type 枚举（登录制，user_id 保持 NOT NULL）
--    前端 Appeal.jsx 使用 account_review/content_report/user_complaint/suggestion/other
-- ============================================================
ALTER TABLE appeals ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE appeals DROP CONSTRAINT IF EXISTS appeals_type_check;
ALTER TABLE appeals ADD CONSTRAINT appeals_type_check
  CHECK (type IN ('audit','behavior','suggestion','bug','account_review','content_report','user_complaint','other'));

-- ============================================================
-- 8) RLS 策略（5 张新表）
--    通用「owner 或 项目成员」判断：
--      owner：   auth.uid() = (SELECT owner_id FROM projects WHERE id = <tbl>.project_id)
--      member：  is_project_member(<tbl>.project_id)   （SECURITY DEFINER，已存在，避免自引用递归）
-- ============================================================
ALTER TABLE project_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_diary ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_status_history ENABLE ROW LEVEL SECURITY;

-- project_events
DROP POLICY IF EXISTS "view_project_events" ON project_events;
CREATE POLICY "view_project_events" ON project_events FOR SELECT
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_events.project_id)
         OR is_project_member(project_events.project_id));

DROP POLICY IF EXISTS "insert_project_events" ON project_events;
CREATE POLICY "insert_project_events" ON project_events FOR INSERT
  WITH CHECK (created_by = auth.uid()
              AND (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_events.project_id)
                   OR is_project_member(project_events.project_id)));

DROP POLICY IF EXISTS "update_project_events" ON project_events;
CREATE POLICY "update_project_events" ON project_events FOR UPDATE
  USING (created_by = auth.uid()
         OR auth.uid() = (SELECT owner_id FROM projects WHERE id = project_events.project_id));

DROP POLICY IF EXISTS "delete_project_events" ON project_events;
CREATE POLICY "delete_project_events" ON project_events FOR DELETE
  USING (created_by = auth.uid()
         OR auth.uid() = (SELECT owner_id FROM projects WHERE id = project_events.project_id));

-- project_tasks
DROP POLICY IF EXISTS "view_project_tasks" ON project_tasks;
CREATE POLICY "view_project_tasks" ON project_tasks FOR SELECT
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_tasks.project_id)
         OR is_project_member(project_tasks.project_id));

DROP POLICY IF EXISTS "insert_project_tasks" ON project_tasks;
CREATE POLICY "insert_project_tasks" ON project_tasks FOR INSERT
  WITH CHECK (created_by = auth.uid()
              AND (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_tasks.project_id)
                   OR is_project_member(project_tasks.project_id)));

DROP POLICY IF EXISTS "update_project_tasks" ON project_tasks;
CREATE POLICY "update_project_tasks" ON project_tasks FOR UPDATE
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_tasks.project_id)
         OR assignee = auth.uid());

DROP POLICY IF EXISTS "delete_project_tasks" ON project_tasks;
CREATE POLICY "delete_project_tasks" ON project_tasks FOR DELETE
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_tasks.project_id));

-- project_messages
DROP POLICY IF EXISTS "view_project_messages" ON project_messages;
CREATE POLICY "view_project_messages" ON project_messages FOR SELECT
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_messages.project_id)
         OR is_project_member(project_messages.project_id));

DROP POLICY IF EXISTS "insert_project_messages" ON project_messages;
CREATE POLICY "insert_project_messages" ON project_messages FOR INSERT
  WITH CHECK (from_user = auth.uid()
              AND (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_messages.project_id)
                   OR is_project_member(project_messages.project_id)));

DROP POLICY IF EXISTS "update_project_messages" ON project_messages;
CREATE POLICY "update_project_messages" ON project_messages FOR UPDATE
  USING (from_user = auth.uid());

DROP POLICY IF EXISTS "delete_project_messages" ON project_messages;
CREATE POLICY "delete_project_messages" ON project_messages FOR DELETE
  USING (from_user = auth.uid());

-- project_diary
DROP POLICY IF EXISTS "view_project_diary" ON project_diary;
CREATE POLICY "view_project_diary" ON project_diary FOR SELECT
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_diary.project_id)
         OR is_project_member(project_diary.project_id));

DROP POLICY IF EXISTS "insert_project_diary" ON project_diary;
CREATE POLICY "insert_project_diary" ON project_diary FOR INSERT
  WITH CHECK (created_by = auth.uid()
              AND (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_diary.project_id)
                   OR is_project_member(project_diary.project_id)));

DROP POLICY IF EXISTS "update_project_diary" ON project_diary;
CREATE POLICY "update_project_diary" ON project_diary FOR UPDATE
  USING (created_by = auth.uid()
         OR auth.uid() = (SELECT owner_id FROM projects WHERE id = project_diary.project_id));

DROP POLICY IF EXISTS "delete_project_diary" ON project_diary;
CREATE POLICY "delete_project_diary" ON project_diary FOR DELETE
  USING (created_by = auth.uid()
         OR auth.uid() = (SELECT owner_id FROM projects WHERE id = project_diary.project_id));

-- project_status_history（只允许 owner 写，append-only）
DROP POLICY IF EXISTS "view_project_status_history" ON project_status_history;
CREATE POLICY "view_project_status_history" ON project_status_history FOR SELECT
  USING (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_status_history.project_id)
         OR is_project_member(project_status_history.project_id));

DROP POLICY IF EXISTS "insert_project_status_history" ON project_status_history;
CREATE POLICY "insert_project_status_history" ON project_status_history FOR INSERT
  WITH CHECK (auth.uid() = (SELECT owner_id FROM projects WHERE id = project_status_history.project_id));

-- ============================================================
-- 9) 两个定时/工具函数（UUID 版本，替换旧 INT 版本）
-- ============================================================
CREATE OR REPLACE FUNCTION archive_inactive_projects()
RETURNS TABLE(archived_count INT) AS $$
DECLARE
  count INT;
BEGIN
  UPDATE projects
  SET status = 'archived', archived_at = now()
  WHERE status IN ('recruiting', 'recruiting_done', 'completed')
    AND (now() - updated_at) > INTERVAL '180 days'
    AND archived_at IS NULL;

  GET DIAGNOSTICS count = ROW_COUNT;
  RETURN QUERY SELECT count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_projects_needing_reminder()
RETURNS TABLE(
  project_id UUID,
  owner_id UUID,
  title TEXT,
  days_inactive INT,
  last_reminder_sent_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.owner_id,
    p.title,
    EXTRACT(DAY FROM (now() - p.updated_at))::INT AS days,
    p.last_reminder_sent_at
  FROM projects p
  WHERE p.status IN ('recruiting', 'recruiting_done')
    AND (now() - p.updated_at) > INTERVAL '90 days'
    AND (p.last_reminder_sent_at IS NULL OR (now() - p.last_reminder_sent_at) > INTERVAL '30 days');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 这两个函数仅需登录用户调用（前端 projectStatusManager.js 通过 supabase.rpc 调用）
REVOKE EXECUTE ON FUNCTION archive_inactive_projects() FROM anon, public;
REVOKE EXECUTE ON FUNCTION get_projects_needing_reminder() FROM anon, public;
GRANT EXECUTE ON FUNCTION archive_inactive_projects() TO authenticated;
GRANT EXECUTE ON FUNCTION get_projects_needing_reminder() TO authenticated;
