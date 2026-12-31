-- 2026-02-07: Add visible_to_all column to project_events
ALTER TABLE IF EXISTS project_events
  ADD COLUMN IF NOT EXISTS visible_to_all BOOLEAN DEFAULT FALSE;

-- Ensure column exists for existing deployments
-- Note: run this migration via Supabase CLI or psql
