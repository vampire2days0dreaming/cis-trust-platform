-- 2026-02-06: Add tables for ongoing projects features
-- 注意：请在 Supabase 控制台或迁移环境中运行此文件

CREATE TABLE IF NOT EXISTS project_events (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT NOT NULL,
  title TEXT NOT NULL,
  date DATE,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_events_project_id ON project_events(project_id);

CREATE TABLE IF NOT EXISTS project_tasks (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT NOT NULL,
  title TEXT NOT NULL,
  assignee UUID,
  assignee_name TEXT,
  due DATE,
  completed BOOLEAN DEFAULT FALSE,
  verify TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_project_id ON project_tasks(project_id);

CREATE TABLE IF NOT EXISTS project_messages (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT NOT NULL,
  from_user UUID,
  from_name TEXT,
  to_user UUID,
  to_name TEXT,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_messages_project_id ON project_messages(project_id);
