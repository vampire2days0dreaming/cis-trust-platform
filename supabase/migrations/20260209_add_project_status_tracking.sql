-- Add project status tracking fields
ALTER TABLE projects ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'recruiting'; -- recruiting, recruiting_done, completed, archived
ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT now();
ALTER TABLE projects ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS last_reminder_sent_at TIMESTAMP;

-- Create index for status queries
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON projects(updated_at);

-- Add columns for status management
ALTER TABLE projects ADD COLUMN IF NOT EXISTS team_size INT DEFAULT 0; -- 当前团队人数
ALTER TABLE projects ADD COLUMN IF NOT EXISTS max_team_size INT DEFAULT 10; -- 目标团队规模
ALTER TABLE projects ADD COLUMN IF NOT EXISTS status_note VARCHAR(255); -- 状态说明（可选）

-- Create a table to track status change history
CREATE TABLE IF NOT EXISTS project_status_history (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  old_status VARCHAR(20),
  new_status VARCHAR(20) NOT NULL,
  changed_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason VARCHAR(255),
  created_at TIMESTAMP DEFAULT now()
);

-- Create index for history queries
CREATE INDEX IF NOT EXISTS idx_project_status_history_project_id ON project_status_history(project_id);
CREATE INDEX IF NOT EXISTS idx_project_status_history_created_at ON project_status_history(created_at);

-- Enable RLS on status history table
ALTER TABLE project_status_history ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Anyone can view project status history
CREATE POLICY "view_project_status_history"
  ON project_status_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_status_history.project_id
    )
  );

-- RLS Policy: Only project owner can insert status history
CREATE POLICY "insert_project_status_history"
  ON project_status_history FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_status_history.project_id
        AND projects.owner_id = auth.uid()
    )
  );

-- Create a function to auto-archive inactive projects (180+ days without update)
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

-- Create a function to send reminders for inactive projects (90+ days without update)
CREATE OR REPLACE FUNCTION get_projects_needing_reminder()
RETURNS TABLE(
  project_id BIGINT,
  owner_id UUID,
  title VARCHAR,
  days_inactive INT,
  last_reminder_sent_at TIMESTAMP
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.owner_id,
    p.title,
    EXTRACT(DAY FROM (now() - p.updated_at))::INT as days,
    p.last_reminder_sent_at
  FROM projects p
  WHERE p.status IN ('recruiting', 'recruiting_done')
    AND (now() - p.updated_at) > INTERVAL '90 days'
    AND (p.last_reminder_sent_at IS NULL OR (now() - p.last_reminder_sent_at) > INTERVAL '30 days');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_projects_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_projects_timestamp ON projects;
CREATE TRIGGER trigger_update_projects_timestamp
BEFORE UPDATE ON projects
FOR EACH ROW
EXECUTE FUNCTION update_projects_timestamp();
