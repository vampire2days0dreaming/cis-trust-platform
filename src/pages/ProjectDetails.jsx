import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import { useTasks } from '../hooks/useTasks';
import { useProjectMembers } from '../hooks/useProjectMembers';
import AgreementSign from '../components/features/AgreementSign';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';
import '../styles/project.css';

const STATUS_LABEL = {
  todo: '待办',
  in_progress: '进行中',
  review: '待验收',
  completed: '已完成',
  cancelled: '已取消'
};

export default function ProjectDetails() {
  const { id } = useParams();
  const { supabase, authUser } = useSupabase();
  const { tasks, loading: tasksLoading } = useTasks(id);
  const { members } = useProjectMembers(id);

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showApply, setShowApply] = useState(false);
  const [applyMessage, setApplyMessage] = useState('');
  const [applying, setApplying] = useState(false);
  const [myApplication, setMyApplication] = useState(null);
  const [signed, setSigned] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewTask, setReviewTask] = useState(null);
  const [review, setReview] = useState({ c: 5, w: 5, d: 5 });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [ownerName, setOwnerName] = useState('');

  useEffect(() => {
    if (!supabase || !id) return;

    const load = async () => {
      setLoading(true);
      try {
        const { data, error } = await withRetry(() => withTimeout(
          supabase
            .from('projects')
            .select('*')
            .eq('id', id)
            .single(),
          30000,
          '加载项目'
        ));

        if (error) {
          console.error(error);
          setProject(null);
        } else {
          setProject(data);
        }
      } catch (err) {
        console.error(err);
        setProject(null);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [supabase, id]);

  // 从 profiles 表查负责人昵称（profiles 公开可见，无需登录）
  useEffect(() => {
    if (!supabase || !project?.owner_id) return;
    withRetry(() => withTimeout(
      supabase.from('profiles').select('nickname').eq('user_id', project.owner_id).maybeSingle(),
      30000,
      '加载负责人'
    )).then(({ data }) => setOwnerName(data?.nickname || '未知用户'));
  }, [supabase, project?.owner_id]);

  useEffect(() => {
    if (!supabase || !id || !authUser) return;
    withRetry(() => withTimeout(
      supabase.from('project_applications')
        .select('*')
        .eq('project_id', id)
        .eq('user_id', authUser.id)
        .maybeSingle(),
      30000,
      '加载申请'
    )).then(({ data }) => setMyApplication(data || null));
  }, [supabase, id, authUser?.id]);

  // 加载协议签署状态（预先立约）
  useEffect(() => {
    if (!supabase || !id || !authUser) { setSigned(false); return; }
    withRetry(() => withTimeout(
      supabase.from('project_agreements')
        .select('id')
        .eq('project_id', id)
        .eq('user_id', authUser.id)
        .maybeSingle(),
      30000,
      '加载协议状态'
    )).then(({ data }) => setSigned(!!data));
  }, [supabase, id, authUser?.id]);

  // 加载本项目所有任务的互评记录（用于展示「谁评了谁」）
  const loadReviews = async (taskIds) => {
    if (!supabase || !authUser || !taskIds || taskIds.length === 0) {
      setReviews([]);
      return;
    }
    const { data } = await withRetry(() => withTimeout(
      supabase
        .from('task_reviews')
        .select('*')
        .in('task_id', taskIds)
        .order('created_at', { ascending: true }),
      30000,
      '加载互评'
    ));
    setReviews(data || []);
  };

  useEffect(() => {
    loadReviews(tasks.map((t) => t.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, id, tasks, authUser]);

  const handleApply = async () => {
    if (!supabase || !authUser) return;
    setApplying(true);
    try {
      const { error } = await withRetry(() => withTimeout(
        supabase.from('project_applications').insert({
          project_id: id,
          user_id: authUser.id,
          message: applyMessage.trim(),
          status: 'pending'
        }),
        30000,
        '提交申请'
      ));
      if (error) throw error;
      setMyApplication({ status: 'pending' });
      setShowApply(false);
      setApplyMessage('');
      alert('申请已提交，等待负责人审核');
    } catch (err) {
      alert('申请失败: ' + err.message);
    } finally {
      setApplying(false);
    }
  };

  const isOwner = !!(authUser && project && project.owner_id === authUser.id);
  const isMember = isOwner || members.some((m) => m.user_id === authUser?.id);
  const memberName = (uid) => {
    if (!uid) return '未分配';
    return members.find((m) => m.user_id === uid)?.userName || '未知用户';
  };

  // 当前用户能否给该任务互评：已完成 + 有执行者 + 不是自己 + 未评过 + 是项目成员
  const canReview = (t) => {
    if (!authUser || !isMember) return false;
    if (t.status !== 'completed' || !t.assignee_id) return false;
    if (t.assignee_id === authUser.id) return false;
    return !reviews.some((r) => r.task_id === t.id && r.reviewer_id === authUser.id);
  };

  const handleSubmitReview = async () => {
    if (!reviewTask || !authUser || !supabase) return;
    const isOwnerReviewer = project && project.owner_id === authUser.id;
    setSubmittingReview(true);
    try {
      const { error } = await withRetry(() => withTimeout(
        supabase.from('task_reviews').upsert({
          task_id: reviewTask.id,
          reviewer_id: authUser.id,
          reviewee_id: reviewTask.assignee_id,
          c_score: review.c,
          w_score: isOwnerReviewer ? review.w : null,
          d_score: review.d
        }, { onConflict: 'task_id,reviewer_id' }),
        30000,
        '提交互评'
      ));
      if (error) throw error;
      setReviewTask(null);
      setReview({ c: 5, w: 5, d: 5 });
      alert('互评已提交');
      await loadReviews(tasks.map((t) => t.id));
    } catch (err) {
      alert('提交互评失败: ' + err.message);
    } finally {
      setSubmittingReview(false);
    }
  };

  const stars = (val, onChange) => (
    <span style={{ display: 'inline-flex', gap: '2px' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, padding: 0, color: n <= val ? '#ffb400' : 'var(--border)' }}
        >
          ★
        </button>
      ))}
    </span>
  );

  if (loading) return <div className="project-page">加载中…</div>;
  if (!project) return <div className="project-page">未找到该项目</div>;

  const achievements = project.achievements || [];

  return (
    <div className="project-page">
      <div className="project-hero">
        <h1>{project.title}</h1>
        <div className="project-hero-meta">
          <div>负责人：{ownerName || '未知用户'}</div>
          <div>信誉分：{project.reputation || 0}</div>
          <div>成员：{members.length}</div>
        </div>
      </div>

      <section className="project-section">
        <h2>项目简介</h2>
        <p>{project.private_brief || project.public_brief || '暂无简介'}</p>
      </section>

      {authUser && !isMember && (
        <section className="project-section">
          <h2>申请加入</h2>
          {myApplication ? (
            <div>
              <div>
                申请状态：{myApplication.status === 'pending' ? '⏳ 待审核' : myApplication.status === 'accepted' ? '✅ 已通过' : myApplication.status === 'rejected' ? '❌ 已拒绝' : myApplication.status}
              </div>
              {myApplication.status === 'pending' && !signed && (
                <div style={{ marginTop: 16 }}>
                  <AgreementSign project={project} supabase={supabase} authUser={authUser} onSigned={() => setSigned(true)} />
                </div>
              )}
              {signed && (
                <p style={{ marginTop: 12, color: 'var(--muted)' }}>✅ 已签署项目协议（预先立约），等待负责人审核</p>
              )}
            </div>
          ) : !showApply ? (
            <button className="primary" onClick={() => setShowApply(true)}>申请加入</button>
          ) : (
            <div>
              <textarea value={applyMessage} onChange={(e) => setApplyMessage(e.target.value)} placeholder="留言给负责人（可选）" rows={3} style={{ width: '100%', marginBottom: 8, padding: 8 }} />
              <button className="primary" onClick={handleApply} disabled={applying}>{applying ? '提交中...' : '提交申请'}</button>
              <button className="ghost" onClick={() => setShowApply(false)} style={{ marginLeft: 8 }}>取消</button>
            </div>
          )}
        </section>
      )}

      <section className="project-section">
        <h2>任务列表</h2>
        {tasksLoading ? (
          <div>加载中…</div>
        ) : tasks.length === 0 ? (
          <div>暂无任务</div>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {tasks.map((t) => {
              const taskReviews = reviews.filter((r) => r.task_id === t.id);
              return (
                <li key={t.id} style={{ padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <strong>{t.title}</strong>
                    <span style={{ fontSize: 12, color: t.status === 'completed' ? 'green' : 'var(--muted)' }}>
                      {STATUS_LABEL[t.status] || t.status}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>执行者：{memberName(t.assignee_id)}</span>
                  </div>

                  {taskReviews.length > 0 && (
                    <div style={{ marginTop: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                      {taskReviews.map((r) => (
                        <div key={r.id}>
                          {memberName(r.reviewer_id)} 评 {memberName(r.reviewee_id)}：C {r.c_score}
                          {r.w_score != null ? ` · W ${r.w_score}` : ''} · D {r.d_score}
                        </div>
                      ))}
                    </div>
                  )}

                  {canReview(t) && (
                    <button
                      className="primary small"
                      style={{ marginTop: 8 }}
                      onClick={() => { setReviewTask(t); setReview({ c: 5, w: 5, d: 5 }); }}
                    >
                      互评
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {reviewTask && (
        <section className="project-section" style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>互评：{reviewTask.title}</h3>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 0 }}>
            {isOwner ? '你是负责人：评价沟通(C)、工作(W)、协作(D) 三维' : '你是项目成员：评价沟通(C)、协作(D) 两维'}
          </p>
          <div style={{ marginBottom: 4 }}>沟通(C)：{stars(review.c, (v) => setReview({ ...review, c: v }))}</div>
          {isOwner && <div style={{ marginBottom: 4 }}>工作(W)：{stars(review.w, (v) => setReview({ ...review, w: v }))}</div>}
          <div style={{ marginBottom: 8 }}>协作(D)：{stars(review.d, (v) => setReview({ ...review, d: v }))}</div>
          <div>
            <button className="primary" onClick={handleSubmitReview} disabled={submittingReview}>{submittingReview ? '提交中...' : '提交互评'}</button>
            <button className="ghost" style={{ marginLeft: 8 }} onClick={() => setReviewTask(null)}>取消</button>
          </div>
        </section>
      )}

      <section className="project-section">
        <h2>成员</h2>
        <div className="members-grid">
          {members.length === 0 && <div>当前暂无成员</div>}
          {members.map((m) => (
            <div key={m.id || m.user_id} className="member-card">
              <div className="member-avatar">{(m.userName || '匿').slice(0, 1)}</div>
              <div className="member-info">
                <div className="member-name">{m.userName || '未知用户'}</div>
                <div className="member-role">{m.role || '成员'}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="project-section">
        <h2>成果</h2>
        {achievements.length === 0 && <div>暂无成果记录</div>}
        <ul className="achievements-list">
          {achievements.map(a => (
            <li key={a.id || a.title} className="achievement-item">
              <div className="achievement-title">{a.title || a.name}</div>
              <div className="achievement-desc">{a.description || a.summary}</div>
            </li>
          ))}
        </ul>
      </section>

      <div style={{ marginTop: 24 }}>
        <Link to="/projects" className="btn">返回项目列表</Link>
      </div>
    </div>
  );
}
