import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

const REPORT_TYPES = { plagiarism: '抄袭侵权', fraud: '成果造假', prize: '奖金分配纠纷', misconduct: '恶意行为', illegal: '违法违规内容', other: '其它' };
const REPORT_STATUS = { pending: '待审查', marked: '已标记', rejected: '已驳回', resolved: '已撤销' };

function Admin() {
  const { supabase, authUser } = useSupabase();
  const [users, setUsers] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [reports, setReports] = useState([]);
  const [filter, setFilter] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dataStats, setDataStats] = useState(null);

  useEffect(() => {
    loadData();
  }, [supabase, authUser]);

  const loadData = async () => {
    if (!supabase || !authUser) {
      setLoading(false);
      return;
    }

    try {
      // 加载用户数据（真实用户表是 profiles，不是 users）
      const { data: usersData, error: usersError } = await withRetry(() => withTimeout(
        supabase.from('profiles').select('*'),
        30000,
        '加载用户'
      ));

      if (usersError) {
        console.error('加载用户数据失败:', usersError);
      } else {
        setUsers(usersData || []);
      }

      // 加载上诉数据
      const { data: appealsData, error: appealsError } = await withRetry(() => withTimeout(
        supabase.from('appeals').select('*'),
        30000,
        '加载上诉'
      ));

      if (appealsError) {
        console.error('加载上诉数据失败:', appealsError);
      } else {
        setAppeals(appealsData || []);
      }

      // 加载成果凭证数据
      const { data: evidenceData, error: evidenceError } = await withRetry(() => withTimeout(
        supabase.from('evidence').select('*').order('created_at', { ascending: false }),
        30000,
        '加载成果'
      ));

      if (evidenceError) {
        console.error('加载成果数据失败:', evidenceError);
      } else {
        setEvidence(evidenceData || []);
      }

      // 加载举报数据
      const { data: reportsData, error: reportsError } = await withRetry(() => withTimeout(
        supabase.from('reports').select('*').order('created_at', { ascending: false }),
        30000,
        '加载举报'
      ));

      if (reportsError) {
        console.error('加载举报失败:', reportsError);
      } else {
        setReports(reportsData || []);
      }

      // 数据统计（仅管理员，SECURITY DEFINER 绕过 RLS）
      try {
        const { data: statsData, error: statsError } = await withRetry(() => withTimeout(
          supabase.rpc('get_admin_stats'),
          30000,
          '加载数据统计'
        ));
        if (statsError) {
          console.error('加载数据统计失败:', statsError);
        } else {
          setDataStats(statsData || null);
        }
      } catch (statsErr) {
        console.error('加载数据统计异常:', statsErr);
      }
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (userId) => {
    if (!supabase) return;

    try {
      const { data, error } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .update({
            is_student_verified: true,
            review_status: 'approved',
            reviewed_at: new Date().toISOString()
          })
          .eq('id', userId)
          .select()
          .single(),
        30000,
        '批准用户'
      ));

      if (error) {
        console.error('批准用户失败:', error);
      } else {
        setUsers(users.map(user => user.id === userId ? data : user));
      }
    } catch (err) {
      console.error('批准用户失败:', err);
    }
  };

  const handleReject = async (userId, reason) => {
    const rejectionReason = reason || prompt('请输入拒绝原因：');
    if (!rejectionReason || !supabase) return;

    try {
      const { data, error } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .update({
            is_student_verified: false,
            review_status: 'rejected',
            rejection_reason: rejectionReason,
            reviewed_at: new Date().toISOString()
          })
          .eq('id', userId)
          .select()
          .single(),
        30000,
        '拒绝用户'
      ));

      if (error) {
        console.error('拒绝用户失败:', error);
      } else {
        setUsers(users.map(user => user.id === userId ? data : user));
      }
    } catch (err) {
      console.error('拒绝用户失败:', err);
    }
  };

  const handleEvidenceApprove = async (id) => {
    if (!supabase) return;
    try {
      const { data, error } = await withRetry(() => withTimeout(
        supabase
          .from('evidence')
          .update({ status: 'approved' })
          .eq('id', id)
          .select()
          .single(),
        30000,
        '通过成果'
      ));
      if (error) throw error;
      setEvidence((prev) => prev.map((e) => (e.id === id ? data : e)));
    } catch (err) {
      console.error('审核成果失败:', err);
      alert('审核失败: ' + err.message);
    }
  };

  const handleEvidenceReject = async (id) => {
    if (!supabase) return;
    try {
      const { data, error } = await withRetry(() => withTimeout(
        supabase
          .from('evidence')
          .update({ status: 'rejected' })
          .eq('id', id)
          .select()
          .single(),
        30000,
        '驳回成果'
      ));
      if (error) throw error;
      setEvidence((prev) => prev.map((e) => (e.id === id ? data : e)));
    } catch (err) {
      console.error('驳回成果失败:', err);
      alert('驳回失败: ' + err.message);
    }
  };

  const reloadReports = async () => {
    if (!supabase) return;
    const { data, error } = await withRetry(() => withTimeout(
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
      30000,
      '加载举报'
    ));
    if (!error) setReports(data || []);
  };

  const handleReviewReport = async (id, approve, notes) => {
    if (!supabase) return;
    try {
      const { error } = await supabase.rpc('review_report', { _report_id: id, _approve: approve, _notes: notes || null });
      if (error) throw error;
      alert(approve ? '已通过并标记双方' : '已驳回');
      reloadReports();
    } catch (err) {
      alert('审查失败: ' + err.message);
    }
  };

  const handleResolveReport = async (id) => {
    if (!supabase) return;
    try {
      const { error } = await supabase.rpc('resolve_report', { _report_id: id });
      if (error) throw error;
      alert('已撤销标记');
      reloadReports();
    } catch (err) {
      alert('撤销失败: ' + err.message);
    }
  };

  const stats = {
    pending: users.filter(u => u.review_status === 'pending').length,
    approved: users.filter(u => u.review_status === 'approved').length,
    rejected: users.filter(u => u.review_status === 'rejected').length,
    total: users.length
  };

  const filteredUsers = users.filter(user => {
    if (!filter) return true;
    const searchTerm = filter.toLowerCase();
    return (
      user.email?.toLowerCase().includes(searchTerm) ||
      user.phone?.includes(searchTerm) ||
      user.university?.toLowerCase().includes(searchTerm) ||
      (user.majors || []).some(m => m?.toLowerCase().includes(searchTerm))
    );
  });

  const pendingUsers = filteredUsers.filter(u => u.review_status === 'pending');
  const historyUsers = filteredUsers.filter(u => u.review_status !== 'pending');

  return (
    <main className="container" style={{ maxWidth: '1080px', margin: '32px auto', padding: '0 16px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0', fontSize: '1rem', color: 'var(--text-secondary)' }}>待审核用户</h3>
          <strong style={{ display: 'block', fontSize: '2rem', marginTop: '8px' }}>{stats.pending}</strong>
        </div>
        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0', fontSize: '1rem', color: 'var(--text-secondary)' }}>已通过</h3>
          <strong style={{ display: 'block', fontSize: '2rem', marginTop: '8px' }}>{stats.approved}</strong>
        </div>
        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0', fontSize: '1rem', color: 'var(--text-secondary)' }}>已拒绝</h3>
          <strong style={{ display: 'block', fontSize: '2rem', marginTop: '8px' }}>{stats.rejected}</strong>
        </div>
        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0', fontSize: '1rem', color: 'var(--text-secondary)' }}>总用户数</h3>
          <strong style={{ display: 'block', fontSize: '2rem', marginTop: '8px' }}>{stats.total}</strong>
        </div>
      </div>

      <section className="card" style={{ marginBottom: '24px' }}>
        <h2 style={{ marginBottom: '20px' }}>数据统计</h2>
        {!dataStats ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '20px' }}>
            仅管理员可查看（请用 admin@cis.test 登录）
          </p>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px', marginBottom: '20px' }}>
              {[
                ['项目', dataStats.projects],
                ['项目成员', dataStats.project_members],
                ['任务', dataStats.tasks],
                ['任务互评', dataStats.task_reviews],
                ['结项评价', dataStats.completion_reviews],
                ['项目日志', dataStats.project_diary],
                ['成果凭证', dataStats.evidence],
                ['举报', dataStats.reports],
                ['上诉', dataStats.appeals],
                ['用户', dataStats.profiles]
              ].map(([label, val]) => (
                <div key={label} style={{ padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{label}</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '700', marginTop: '6px' }}>{val ?? '—'}</div>
                </div>
              ))}
            </div>

            <h3 style={{ marginBottom: '12px' }}>项目列表</h3>
            {(!dataStats.project_list || dataStats.project_list.length === 0) ? (
              <p style={{ color: 'var(--text-secondary)' }}>暂无项目</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>项目</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>状态</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>成员数</th>
                  </tr>
                </thead>
                <tbody>
                  {dataStats.project_list.map((p, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px 12px' }}>{p.title}</td>
                      <td style={{ padding: '10px 12px' }}>{p.status}</td>
                      <td style={{ padding: '10px 12px' }}>{p.member_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </section>

      <section className="card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <h2>待审核用户</h2>
          <input
            type="text"
            placeholder="搜索邮箱、手机、大学、专业..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            style={{ flex: 1, maxWidth: '300px', marginLeft: '16px' }}
          />
        </div>
        {pendingUsers.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px' }}>暂无待审核用户</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>邮箱</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>手机</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>大学</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>年级</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>专业</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>学生证</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {pendingUsers.map(user => (
                <tr key={user.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px' }}>{user.email}</td>
                  <td style={{ padding: '12px 16px' }}>{user.phone}</td>
                  <td style={{ padding: '12px 16px' }}>{user.university}</td>
                  <td style={{ padding: '12px 16px' }}>{user.grade}</td>
                  <td style={{ padding: '12px 16px' }}>{(user.majors || []).join(', ')}</td>
                  <td style={{ padding: '12px 16px' }}>
                    {user.student_card_image && (
                      <img
                        src={user.student_card_image}
                        alt="学生证"
                        style={{
                          width: '60px',
                          height: '40px',
                          objectFit: 'cover',
                          borderRadius: '6px',
                          border: '1px solid var(--border)',
                          cursor: 'pointer'
                        }}
                        onClick={() => setSelectedImage(user.student_card_image)}
                      />
                    )}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => handleApprove(user.id)}
                        className="primary small"
                      >
                        通过
                      </button>
                      <button
                        onClick={() => handleReject(user.id)}
                        className="ghost small"
                        style={{ color: 'var(--bad)' }}
                      >
                        拒绝
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ marginBottom: '24px' }}>
        <h2 style={{ marginBottom: '20px' }}>审核历史</h2>
        {historyUsers.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px' }}>暂无审核历史</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>邮箱</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>状态</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>审核时间</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>备注</th>
              </tr>
            </thead>
            <tbody>
              {historyUsers.map(user => (
                <tr key={user.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px' }}>{user.email}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        borderRadius: '999px',
                        padding: '4px 10px',
                        fontSize: '0.85rem',
                        background: user.review_status === 'approved' ? '#e8f6ef' : '#fdeaea',
                        color: user.review_status === 'approved' ? '#0d7a41' : '#c32f27'
                      }}
                    >
                      {user.review_status === 'approved' ? '✓ 已通过' : '✗ 已拒绝'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {user.reviewed_at ? new Date(user.reviewed_at).toLocaleString('zh-CN') : '-'}
                  </td>
                  <td style={{ padding: '12px 16px' }}>{user.rejection_reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: '20px' }}>上诉记录</h2>
        {appeals.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px' }}>暂无上诉记录</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>邮箱</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>类型</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>主题</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>提交时间</th>
              </tr>
            </thead>
            <tbody>
              {appeals.map((appeal, index) => (
                <tr key={index} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px' }}>{appeal.email}</td>
                  <td style={{ padding: '12px 16px' }}>{appeal.type}</td>
                  <td style={{ padding: '12px 16px' }}>{appeal.subject}</td>
                  <td style={{ padding: '12px 16px' }}>
                    {appeal.created_at ? new Date(appeal.created_at).toLocaleString('zh-CN') : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ marginBottom: '24px' }}>
        <h2 style={{ marginBottom: '20px' }}>成果审核</h2>
        {evidence.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px' }}>暂无成果提交</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>成果</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>链接</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>状态</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>提交时间</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {evidence.map((ev) => (
                <tr key={ev.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px' }}>{ev.title}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <a href={ev.url} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>查看</a>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {ev.status === 'approved' ? '✅ 已通过' : ev.status === 'rejected' ? '❌ 已拒绝' : '⏳ 待审核'}
                  </td>
                  <td style={{ padding: '12px 16px' }}>{ev.created_at ? new Date(ev.created_at).toLocaleString('zh-CN') : '-'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    {ev.status === 'pending' ? (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="primary small" onClick={() => handleEvidenceApprove(ev.id)}>通过</button>
                        <button className="ghost small" style={{ color: 'var(--bad)' }} onClick={() => handleEvidenceReject(ev.id)}>不通过</button>
                      </div>
                    ) : (
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ marginBottom: '24px' }}>
        <h2 style={{ marginBottom: '20px' }}>举报审查</h2>
        {reports.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '40px' }}>暂无举报</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>类型</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>举报人</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>被举报人</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>内容 / 证据</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>状态</th>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px' }}>{REPORT_TYPES[r.type] || r.type}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>{String(r.reporter_id).slice(0, 8)}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-secondary)' }}>{String(r.reported_id).slice(0, 8)}</td>
                  <td style={{ padding: '12px 16px', maxWidth: 280 }}>
                    <div>{r.description}</div>
                    {r.evidence && <div style={{ fontSize: 12, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>证据：{r.evidence}</div>}
                  </td>
                  <td style={{ padding: '12px 16px' }}>{REPORT_STATUS[r.status] || r.status}</td>
                  <td style={{ padding: '12px 16px' }}>
                    {r.status === 'pending' && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="primary small" onClick={() => handleReviewReport(r.id, true)}>通过（标记）</button>
                        <button className="ghost small" style={{ color: 'var(--bad)' }} onClick={() => handleReviewReport(r.id, false, prompt('驳回理由：') || '')}>驳回</button>
                      </div>
                    )}
                    {r.status === 'marked' && (
                      <button className="ghost small" onClick={() => handleResolveReport(r.id)}>撤销标记</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selectedImage && (
        <dialog
          open
          style={{
            border: 'none',
            background: 'rgba(0, 0, 0, 0.8)',
            padding: '20px',
            borderRadius: '8px',
            maxWidth: '90vw',
            maxHeight: '90vh'
          }}
          onClick={() => setSelectedImage(null)}
        >
          <img
            src={selectedImage}
            alt="学生证预览"
            style={{ maxWidth: '100%', height: 'auto', borderRadius: '8px' }}
            onClick={(e) => e.stopPropagation()}
          />
          <button
            onClick={() => setSelectedImage(null)}
            style={{
              marginTop: '16px',
              padding: '8px 16px',
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer'
            }}
          >
            关闭
          </button>
        </dialog>
      )}
    </main>
  );
}

export default Admin;




