-- ============================================================
-- 2026-10-07 四维声誉模型（能力信任）
-- 去掉单一 trust_score；评分从 5 维改 3 维（task_reviews 按任务互评）；
-- profiles 加四维列；新增成果凭证 evidence；提供 recompute_user_reputation + 触发器。
-- 全部幂等，可重复运行。
-- ============================================================

-- ------------------------------------------------------------
-- 1) 去掉单一总分 trust_score
-- ------------------------------------------------------------
DROP TRIGGER IF EXISTS on_project_review_update_trust ON project_reviews;
DROP FUNCTION IF EXISTS update_trust_score_on_review();
DROP INDEX IF EXISTS idx_profiles_trust_score;
ALTER TABLE profiles DROP COLUMN IF EXISTS trust_score;

-- ------------------------------------------------------------
-- 2) profiles 加四维列
-- ------------------------------------------------------------
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rep_eval NUMERIC(5,2);       -- 评价信誉 E*
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rep_behavior NUMERIC(5,2);   -- 行为信誉 B*
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rep_stability NUMERIC(5,2);  -- 稳定性 S*
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rep_outcome INT DEFAULT 0;   -- 成果信誉（星数）
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS rep_updated_at TIMESTAMPTZ;

-- ------------------------------------------------------------
-- 3) 新建 task_reviews（按任务过程性互评，三维 1-5）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS task_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  c_score INT NOT NULL CHECK (c_score BETWEEN 1 AND 5),  -- 沟通
  w_score INT NOT NULL CHECK (w_score BETWEEN 1 AND 5),  -- 工作
  d_score INT NOT NULL CHECK (d_score BETWEEN 1 AND 5),  -- 协作
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(task_id, reviewer_id),
  CONSTRAINT task_reviews_no_self CHECK (reviewer_id <> reviewee_id)
);
CREATE INDEX IF NOT EXISTS idx_task_reviews_reviewee ON task_reviews(reviewee_id);
CREATE INDEX IF NOT EXISTS idx_task_reviews_task ON task_reviews(task_id);

-- ------------------------------------------------------------
-- 4) 新建 evidence（成果凭证）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_evidence_user ON evidence(user_id);
CREATE INDEX IF NOT EXISTS idx_evidence_status ON evidence(status);

-- ------------------------------------------------------------
-- RLS
-- ------------------------------------------------------------
ALTER TABLE task_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence ENABLE ROW LEVEL SECURITY;

-- task_reviews：项目成员可见；本人提交（且为项目成员）
DROP POLICY IF EXISTS "task_reviews_select_members" ON task_reviews;
CREATE POLICY "task_reviews_select_members" ON task_reviews FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = task_reviews.task_id
      AND is_project_member(t.project_id)
  ));

DROP POLICY IF EXISTS "task_reviews_insert_own" ON task_reviews;
CREATE POLICY "task_reviews_insert_own" ON task_reviews FOR INSERT
  WITH CHECK (reviewer_id = auth.uid() AND EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = task_reviews.task_id
      AND is_project_member(t.project_id)
  ));

-- evidence：本人可查/可写；审核通过的公开可见
DROP POLICY IF EXISTS "evidence_select_own_or_public" ON evidence;
CREATE POLICY "evidence_select_own_or_public" ON evidence FOR SELECT
  USING (user_id = auth.uid() OR status = 'approved');

DROP POLICY IF EXISTS "evidence_insert_own" ON evidence;
CREATE POLICY "evidence_insert_own" ON evidence FOR INSERT
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "evidence_update_own" ON evidence;
CREATE POLICY "evidence_update_own" ON evidence FOR UPDATE
  USING (user_id = auth.uid());

-- ------------------------------------------------------------
-- 5) 工具函数：去极值平均（≥ min_trim 时去掉 1 个最大 + 1 个最小）
--    E* 用 min_trim=5；B* 的迟交 d 用 min_trim=6（迟交次数 >5 去极值）
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION _rep_trimmed_avg(vals numeric[], min_trim int)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT avg(x) FROM (
    SELECT x,
           row_number() OVER (ORDER BY x ASC)  AS lo,
           row_number() OVER (ORDER BY x DESC) AS hi
    FROM unnest(vals) AS x
  ) s
  WHERE (coalesce(array_length(vals, 1), 0) < min_trim) OR (lo > 1 AND hi > 1)
$$;

-- ------------------------------------------------------------
-- 6) 核心计算函数 recompute_user_reputation
--    按三维评分 + 任务 + 日记 + 成果，重算四维并写回 profiles
--    SECURITY DEFINER：内部 UPDATE profiles 需绕过 RLS（评的是别人）
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION recompute_user_reputation(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_c numeric;
  v_w numeric;
  v_d numeric;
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
  -- ===== 评价信誉 E* + 稳定性 S* 的输入（项目粒度三维均值）=====
  WITH ps AS (
    SELECT
      t.project_id,
      _rep_trimmed_avg(array_agg(tr.c_score), 5) AS c_p,
      _rep_trimmed_avg(array_agg(tr.w_score), 5) AS w_p,
      _rep_trimmed_avg(array_agg(tr.d_score), 5) AS d_p,
      max(tr.created_at) AS assessed_at
    FROM task_reviews tr
    JOIN tasks t ON t.id = tr.task_id
    WHERE tr.reviewee_id = _user_id
    GROUP BY t.project_id
  )
  SELECT
    avg(c_p),
    avg(w_p),
    avg(d_p),
    variance(w_p) FILTER (WHERE assessed_at >= now() - interval '12 months')
  INTO v_c, v_w, v_d, v_w_var
  FROM ps;

  IF v_c IS NOT NULL AND v_w IS NOT NULL AND v_d IS NOT NULL THEN
    v_eval := 0.34 * v_c + 0.29 * v_w + 0.37 * v_d;          -- E (1~5)
    v_eval := GREATEST(0, LEAST(100, (v_eval - 1) / 4.0 * 100)); -- E* (0~100)
  ELSE
    v_eval := NULL;
  END IF;

  IF v_w_var IS NOT NULL THEN
    v_stability := 100 * (1 - LEAST(v_w_var / 4.0, 1));       -- S*（样本方差/4.0，阈值封顶）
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

  -- 迟交天数 d：completed_at > due_date 的天数；迟交次数 >5 去极值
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

  -- I：最近连续 21 天有项目日记（跨项目，断一天即 0）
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

  -- ===== 成果信誉（审核通过的凭证数）=====
  SELECT count(*) INTO v_outcome FROM evidence WHERE user_id = _user_id AND status = 'approved';

  -- ===== 写回 profiles =====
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

-- ------------------------------------------------------------
-- 7) 触发器（数据变更后重算相关用户四维）
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_task_reviews_recompute()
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

DROP TRIGGER IF EXISTS task_reviews_recompute ON task_reviews;
CREATE TRIGGER task_reviews_recompute
  AFTER INSERT OR UPDATE OR DELETE ON task_reviews
  FOR EACH ROW EXECUTE FUNCTION trg_task_reviews_recompute();

CREATE OR REPLACE FUNCTION trg_tasks_recompute()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recompute_user_reputation(OLD.assignee_id);
    RETURN OLD;
  ELSE
    PERFORM recompute_user_reputation(NEW.assignee_id);
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS tasks_recompute ON tasks;
CREATE TRIGGER tasks_recompute
  AFTER INSERT OR UPDATE OR DELETE ON tasks
  FOR EACH ROW EXECUTE FUNCTION trg_tasks_recompute();

CREATE OR REPLACE FUNCTION trg_diary_recompute()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recompute_user_reputation(OLD.created_by);
    RETURN OLD;
  ELSE
    PERFORM recompute_user_reputation(NEW.created_by);
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS diary_recompute ON project_diary;
CREATE TRIGGER diary_recompute
  AFTER INSERT OR UPDATE OR DELETE ON project_diary
  FOR EACH ROW EXECUTE FUNCTION trg_diary_recompute();

CREATE OR REPLACE FUNCTION trg_evidence_recompute()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM recompute_user_reputation(OLD.user_id);
    RETURN OLD;
  ELSE
    PERFORM recompute_user_reputation(NEW.user_id);
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS evidence_recompute ON evidence;
CREATE TRIGGER evidence_recompute
  AFTER INSERT OR UPDATE OR DELETE ON evidence
  FOR EACH ROW EXECUTE FUNCTION trg_evidence_recompute();

-- 禁止直接 RPC 调用 recompute（仅由上面的 SECURITY DEFINER 触发器以 owner 身份调用）
REVOKE EXECUTE ON FUNCTION recompute_user_reputation(uuid) FROM anon, authenticated, public;
