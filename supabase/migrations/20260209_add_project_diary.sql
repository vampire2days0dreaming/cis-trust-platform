-- Create project_diary table for project journal entries
CREATE TABLE IF NOT EXISTS project_diary (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  diary_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX idx_project_diary_project_id ON project_diary(project_id);
CREATE INDEX idx_project_diary_created_by ON project_diary(created_by);
CREATE INDEX idx_project_diary_created_at ON project_diary(created_at DESC);

-- Enable RLS on project_diary table
ALTER TABLE project_diary ENABLE ROW LEVEL SECURITY;

-- RLS Policy 1: Allow project members to view all diary entries
CREATE POLICY view_project_diary ON project_diary
  FOR SELECT
  USING (
    project_id IN (
      SELECT project_id FROM project_members WHERE user_id = auth.uid()
    )
    OR
    (SELECT owner_id FROM projects WHERE id = project_id) = auth.uid()
  );

-- RLS Policy 2: Allow authenticated users to insert diary entries
CREATE POLICY insert_project_diary ON project_diary
  FOR INSERT
  WITH CHECK (
    auth.uid() = created_by
    AND
    project_id IN (
      SELECT project_id FROM project_members WHERE user_id = auth.uid()
    )
    OR
    (SELECT owner_id FROM projects WHERE id = project_id) = auth.uid()
  );

-- RLS Policy 3: Allow users to update their own diary entries or project owner
CREATE POLICY update_project_diary ON project_diary
  FOR UPDATE
  USING (
    auth.uid() = created_by
    OR
    (SELECT owner_id FROM projects WHERE id = project_id) = auth.uid()
  )
  WITH CHECK (
    auth.uid() = created_by
    OR
    (SELECT owner_id FROM projects WHERE id = project_id) = auth.uid()
  );

-- RLS Policy 4: Allow users to delete their own diary entries or project owner
CREATE POLICY delete_project_diary ON project_diary
  FOR DELETE
  USING (
    auth.uid() = created_by
    OR
    (SELECT owner_id FROM projects WHERE id = project_id) = auth.uid()
  );

-- Trigger to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_project_diary_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS project_diary_update_timestamp ON project_diary;
CREATE TRIGGER project_diary_update_timestamp
  BEFORE UPDATE ON project_diary
  FOR EACH ROW
  EXECUTE FUNCTION update_project_diary_timestamp();
