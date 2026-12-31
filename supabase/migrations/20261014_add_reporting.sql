-- ============================================================
-- 2026-10-14 制度信任：举报机制（五步）
-- 举报 → 形式审查 → 标记双方 → （撤销）。附证据材料；空口举报不进入。
-- 幂等，可重复运行。
-- ============================================================

-- 1) 举报表
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('plagiarism','fraud','prize','misconduct','illegal','other')),
  description TEXT NOT NULL,
  evidence TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','marked','rejected','resolved')),
  review_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT reports_no_self CHECK (reporter_id <> reported_id)
);
CREATE INDEX IF NOT EXISTS idx_reports_reported ON reports(reported_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

-- 2) 争议标记表（双方档案各一条「存在争议记录」标记，仅双方可见）
CREATE TABLE IF NOT EXISTS dispute_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_at TIMESTAMPTZ DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  UNIQUE(report_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_dispute_marks_user ON dispute_marks(user_id);

-- RLS
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispute_marks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reports_insert_own" ON reports;
CREATE POLICY "reports_insert_own" ON reports FOR INSERT
  WITH CHECK (reporter_id = auth.uid());

DROP POLICY IF EXISTS "reports_select_involved" ON reports;
CREATE POLICY "reports_select_involved" ON reports FOR SELECT
  USING (reporter_id = auth.uid() OR reported_id = auth.uid() OR is_admin());

DROP POLICY IF EXISTS "dispute_marks_select_own" ON dispute_marks;
CREATE POLICY "dispute_marks_select_own" ON dispute_marks FOR SELECT
  USING (user_id = auth.uid() OR is_admin());

-- 3) 形式审查（管理员通过→标记双方；驳回→说明理由）
CREATE OR REPLACE FUNCTION review_report(_report_id uuid, _approve boolean, _notes text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reporter uuid;
  v_reported uuid;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION '仅管理员可审查举报';
  END IF;

  SELECT reporter_id, reported_id INTO v_reporter, v_reported
  FROM reports WHERE id = _report_id;
  IF NOT FOUND THEN RAISE EXCEPTION '举报不存在'; END IF;

  IF _approve THEN
    UPDATE reports
    SET status = 'marked', review_notes = COALESCE(_notes, '审查通过'), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    WHERE id = _report_id;

    INSERT INTO dispute_marks (report_id, user_id)
    VALUES (_report_id, v_reporter), (_report_id, v_reported)
    ON CONFLICT (report_id, user_id) DO NOTHING;
  ELSE
    UPDATE reports
    SET status = 'rejected', review_notes = _notes, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    WHERE id = _report_id;
  END IF;
END;
$$;

-- 4) 撤销（和解/不成立 → 撤销标记，审计保留）
CREATE OR REPLACE FUNCTION resolve_report(_report_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION '仅管理员可处理';
  END IF;

  UPDATE reports SET status = 'resolved', updated_at = now() WHERE id = _report_id;
  UPDATE dispute_marks SET status = 'revoked', revoked_at = now() WHERE report_id = _report_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION review_report(uuid, boolean, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION resolve_report(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION review_report(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION resolve_report(uuid) TO authenticated;
