-- Enable RLS on project tables
ALTER TABLE project_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_messages ENABLE ROW LEVEL SECURITY;

-- ============================================
-- project_events RLS Policies
-- ============================================

-- Allow users to view events from projects they own or are members of
CREATE POLICY "view_project_events"
  ON project_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_events.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow users to insert events (owner or members)
CREATE POLICY "insert_project_events"
  ON project_events FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_events.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow users to update their own events or all events if owner
CREATE POLICY "update_project_events"
  ON project_events FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_events.project_id
        AND projects.owner_id = auth.uid()
    )
    OR created_by = auth.uid()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_events.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow users to delete their own events or all events if owner
CREATE POLICY "delete_project_events"
  ON project_events FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_events.project_id
        AND projects.owner_id = auth.uid()
    )
    OR created_by = auth.uid()
  );

-- ============================================
-- project_tasks RLS Policies
-- ============================================

-- Allow users to view tasks from projects they own or are members of
CREATE POLICY "view_project_tasks"
  ON project_tasks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_tasks.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow owner to insert tasks
CREATE POLICY "insert_project_tasks"
  ON project_tasks FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_tasks.project_id
        AND projects.owner_id = auth.uid()
    )
  );

-- Allow owner to update tasks
CREATE POLICY "update_project_tasks"
  ON project_tasks FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_tasks.project_id
        AND projects.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_tasks.project_id
        AND projects.owner_id = auth.uid()
    )
  );

-- Allow owner to delete tasks
CREATE POLICY "delete_project_tasks"
  ON project_tasks FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_tasks.project_id
        AND projects.owner_id = auth.uid()
    )
  );

-- ============================================
-- project_messages RLS Policies
-- ============================================

-- Allow users to view messages from projects they own or are members of
CREATE POLICY "view_project_messages"
  ON project_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_messages.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow users to insert messages in their projects
CREATE POLICY "insert_project_messages"
  ON project_messages FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_messages.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow users to update their own messages
CREATE POLICY "update_project_messages"
  ON project_messages FOR UPDATE
  USING (from_user = auth.uid())
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_messages.project_id
        AND (projects.owner_id = auth.uid() OR projects.id IN (
          SELECT project_id FROM project_members WHERE user_id = auth.uid()
        ))
    )
  );

-- Allow users to delete their own messages
CREATE POLICY "delete_project_messages"
  ON project_messages FOR DELETE
  USING (from_user = auth.uid());
