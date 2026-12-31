-- ============================================================
-- 2026-10-10 三维评价规则 + 结项评价
-- 1) task_reviews.w_score 改可空（成员只打 C/R，不打 W；负责人打 W/C/R）
-- 2) 新增 completion_reviews（结项时所有成员给负责人打 W）
-- 3) 重写 recompute_user_reputation：W 合并「任务(负责人评)+结项(成员评)」两来源
-- 幂等，可重复运行。
-- ============================================================

-- 1) w_score 改可空
ALTER TABLE task_reviews ALTER COLUMN w_score DROP NOT NULL;

-- 2) 结项评价表
CREATE TABLE IF NOT EXISTS completion_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  w_score INT NOT NULL CHECK (w_score BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, reviewer_id),
  CONSTRAINT completion_no_self CHECK (reviewer_id <> reviewee_id)
);
CREATE INDEX IF NOT EXISTS idx_completion_reviews_reviewee ON completion_reviews(reviewee_id);
CREATE INDEX IF NOT EXISTS idx_completion_reviews_project ON completion_reviews(project_id);

ALTER TABLE completion_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "completion_select_members" ON completion_reviews;
CREATE POLICY "completion_select_members" ON completion_reviews FOR SELECT
  USING (is_project_member(project_id));

DROP POLICY IF EXISTS "completion_insert_own" ON completion_reviews;
CREATE POLICY "completion_insert_own" ON completion_reviews FOR INSERT
  WITH CHECK (reviewer_id = auth.uid() AND is_project_member(project_id));

-- 3) 重写计算函数
CREATE OR REPLACE FUNCTION recompute_user_reputation(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_c numeric;
  v_w numeric;
  v_r numeric;
  v_eval numeric;
  v_completed int;
  v_total int;
  v_late_days numeric;
  v_streak int;
  v_behavior numeric;
  v_w_var numeric;
  v_stability numeric;
  v_outcome int;
BEGIN
  -- ===== 评价信誉 E* + 稳定性 S* =====
  -- C/R：任务互评（负责人+成员都评）；W：任务互评(仅负责人) + 结项(成员评负责人)
  WITH task_scores AS (
    SELECT t.project_id, tr.c_score, tr.d_score, tr.w_score, tr.created_at
    FROM task_reviews tr
    JOIN tasks t ON t.id = tr.task_id
    WHERE tr.reviewee_id = _user_id
  ),
  comp_scores AS (
    SELECT project_id, NULL::int AS c_score, NULL::int AS d_score, w_score, created_at
    FROM completion_reviews
    WHERE reviewee_id = _user_id
  ),
  all_scores AS (
    SELECT * FROM task_scores
    UNION ALL
    SELECT * FROM comp_scores
  ),
  per_project AS (
    SELECT project_id,
      _rep_trimmed_avg(array_agg(c_score::numeric) FILTER (WHERE c_score IS NOT NULL), 5) AS c_p,
      _rep_trimmed_avg(array_agg(d_score::numeric) FILTER (WHERE d_score IS NOT NULL), 5) AS r_p,
      _rep_trimmed_avg(array_agg(w_score::numeric) FILTER (WHERE w_score IS NOT NULL), 5) AS w_p,
      max(created_at) AS assessed_at
    FROM all_scores
    GROUP BY project_id
  )
  SELECT
    avg(c_p),
    avg(r_p),
    avg(w_p),
    variance(w_p) FILTER (WHERE assessed_at >= now() - interval '12 months')
  INTO v_c, v_r, v_w, v_w_var
  FROM per_project;

  IF v_c IS NOT NULL AND v_w IS NOT NULL AND v_r IS NOT NULL THEN
    v_eval := 0.34 * v_c + 0.29 * v_w + 0.37 * v_r;
    v_eval := GREATEST(0, LEAST(100, (v_eval - 1) / 4.0 * 100));
  ELSE
    v_eval := NULL;
  END IF;

  IF v_w_var IS NOT NULL THEN
    v_stability := 100 * (1 - LEAST(v_w_var / 4.0, 1));
  ELSE
    v_stability := NULL;
  END IF;

  -- ===== 行为信誉 B* =====
  SELECT
    count(*) FILTER (WHERE status = 'completed'),
    count(*) FILTER (WHERE status <> 'cancelled')
  INTO v_completed, v_total
  FROM tasks
  WHERE assignee_id = _user_id;

  WITH late AS (
    SELECT EXTRACT(EPOCH FROM (completed_at - due_date)) / 86400.0 AS days
    FROM tasks
    WHERE assignee_id = _user_id
      AND status = 'completed'
      AND completed_at IS NOT NULL
      AND due_date IS NOT NULL
      AND completed_at > due_date
  )
  SELECT _rep_trimmed_avg(array_agg(days), 6) INTO v_late_days FROM late;

  WITH d AS (
    SELECT DISTINCT diary_date FROM project_diary WHERE created_by = _user_id
  )
  SELECT count(*) INTO v_streak
  FROM (
    SELECT diary_date,
           row_number() OVER (ORDER BY diary_date DESC) AS rn,
           (SELECT max(diary_date) FROM d) AS latest
    FROM d
  ) s
  WHERE latest - (rn - 1)::int = diary_date;

  v_behavior := GREATEST(0, LEAST(100,
    100.0 * CASE WHEN v_total > 0 THEN v_completed::numeric / v_total ELSE 0 END
    - 10 * COALESCE(v_late_days, 0)
    + 20 * (CASE WHEN COALESCE(v_streak, 0) >= 21 THEN 1 ELSE 0 END)
  ));

  -- ===== 成果信誉 =====
  SELECT count(*) INTO v_outcome FROM evidence WHERE user_id = _user_id AND status = 'approved';

  UPDATE profiles
  SET rep_eval = v_eval,
      rep_behavior = v_behavior,
      rep_stability = v_stability,
      rep_outcome = v_outcome,
      rep_updated_at = now(),
      updated_at = now()
  WHERE user_id = _user_id;
END;
$$;

-- 4) 结项评价触发器
CREATE OR REPLACE FUNCTION trg_completion_recompute()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recompute_user_reputation(OLD.reviewee_id);
    RETURN OLD;
  ELSE
    PERFORM recompute_user_reputation(NEW.reviewee_id);
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS completion_recompute ON completion_reviews;
CREATE TRIGGER completion_recompute
  AFTER INSERT OR UPDATE OR DELETE ON completion_reviews
  FOR EACH ROW EXECUTE FUNCTION trg_completion_recompute();
