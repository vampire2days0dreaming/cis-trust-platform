import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjects } from '../hooks/useProjects';
import { useSupabase } from '../hooks/useSupabase';
import TagInput from '../components/ui/TagInput';

function NewProject() {
  const navigate = useNavigate();
  const { createProject } = useProjects();
  const { authUser, authLoading } = useSupabase();
  const supabaseUrl =
    import.meta.env.VITE_SUPABASE_URL ||
    (typeof window !== 'undefined' ? window.__CIS_SUPABASE_URL__ : '') ||
    '';

  React.useEffect(() => {
    if (!authLoading && !authUser) {
      navigate('/auth?mode=login');
    }
  }, [authLoading, authUser, navigate]);
  const [formData, setFormData] = useState({
    title: '',
    privateBrief: '',
    majors: [],
    requiredTags: [],
    roles: [],
    goal: 'project',
    contact: '',
    status: 'recruiting',
    max_team_size: '',
    status_note: '',
    hasPrize: false,
    prizeAllocation: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [diag, setDiag] = useState(null);

  const checkSupabaseConnection = async () => {
    if (!supabaseUrl) {
      setDiag({ ok: false, message: '未找到 Supabase URL 配置' });
      return;
    }

    try {
      const url = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/health`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        setDiag({ ok: true, message: 'Supabase 连接正常' });
      } else {
        setDiag({ ok: false, message: `连接失败: ${response.status} ${response.statusText}` });
      }
    } catch (err) {
      setDiag({ ok: false, message: `连接错误: ${err.message}` });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (authLoading) {
      setError('正在验证登录状态，请稍候');
      return;
    }
    if (!authUser) {
      setError('请先登录才能发布项目');
      return;
    }
    setSubmitting(true);
    setError(null);
    setDiag(null);

    try {
      console.log('开始发布项目，formData:', formData);
      const result = await createProject(formData);
      console.log('项目发布成功:', result);
      
      // 重置表单
      setFormData({
        title: '',
        privateBrief: '',
        majors: [],
        requiredTags: [],
        roles: [],
        goal: 'project',
        contact: '',
        status: 'recruiting',
        max_team_size: 10,
        status_note: '',
        hasPrize: false,
        prizeAllocation: ''
      });

      alert('发布成功！项目已添加到项目集市中。');
      navigate('/projects');
    } catch (err) {
      console.error('发布失败:', err);
      // 尽量把 Supabase 的信息透出，方便定位 RLS / 字段 / 权限等问题
      const cause = err?.cause || err;
      const extra = [];
      if (cause?.code) extra.push(`code=${cause.code}`);
      if (cause?.details) extra.push(`details=${cause.details}`);
      if (cause?.hint) extra.push(`hint=${cause.hint}`);
      let msg = err?.message || '发布失败，请重试';
      if (msg === 'Failed to fetch' || /Failed to fetch/i.test(msg)) {
        msg =
          `无法连接到 Supabase（Failed to fetch）。\n` +
          `- 请先点下方「检测 Supabase 连接」确认是否网络可达\n` +
          (supabaseUrl ? `- Supabase URL：${supabaseUrl}\n` : '') +
          `- 常见原因：当前网络/代理拦截 supabase.co、DNS 解析失败、证书/系统时间不正确`;
      } else if (msg.includes('RLS')) {
        msg =
          `发布失败：Supabase 行级安全策略阻止了操作。\n` +
          `- 请检查 projects 表的 RLS 策略是否正确配置\n` +
          `- 确保当前用户有插入项目的权限`;
      } else if (msg.includes('column')) {
        msg =
          `发布失败：表结构不匹配。\n` +
          `- 请检查 projects 表是否存在所有必要的字段\n` +
          `- 建议在 Supabase 控制台中重新加载 schema`;
      } else if (msg.includes('user')) {
        msg =
          `发布失败：用户认证问题。\n` +
          `- 请尝试退出后重新登录\n` +
          `- 确保您的账号已正确绑定到 Supabase`;
      }
      const errorMessage = extra.length ? `${msg}\n${extra.join('\n')}` : msg;
      console.error('详细错误信息:', errorMessage);
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '24px', alignItems: 'flex-start', width: '100%', maxWidth: '1100px', margin: '24px 0 24px 16px', padding: '0 16px' }}>
      {/* 侧边菜单：历史项目 / 项目发布 / 智能匹配人才 */}
      <aside className="card" style={{ padding: '20px 18px', position: 'sticky', top: '88px' }}>
        <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '16px' }}>项目工具</h3>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            className="ghost"
            style={{ textAlign: 'left' }}
            onClick={() => navigate('/projects')}
          >
            历史发布项目
          </button>
          <button
            type="button"
            className="primary"
            style={{ textAlign: 'left' }}
          >
            项目发布（当前）
          </button>
          <button
            type="button"
            className="ghost"
            style={{ textAlign: 'left' }}
            onClick={() => navigate('/profiles')}
          >
            智能匹配人才
          </button>
        </nav>
      </aside>

      {/* 项目发布表单 */}
      <form onSubmit={handleSubmit} className="card form">
        <h2>发布新项目</h2>
        {error && (
          <div className="auth-error" style={{ marginBottom: '12px', whiteSpace: 'pre-wrap' }}>
            {error}
          </div>
        )}
        {diag && (
          <div
            className="auth-error"
            style={{
              marginBottom: '12px',
              whiteSpace: 'pre-wrap',
              background: diag.ok ? 'rgba(16, 185, 129, 0.12)' : undefined,
              borderColor: diag.ok ? 'rgba(16, 185, 129, 0.35)' : undefined
            }}
          >
            {diag.message}
          </div>
        )}
        {!authLoading && !authUser && (
          <div className="auth-error" style={{ marginBottom: '12px' }}>
            ⚠️ 请先登录，然后再发布项目。
          </div>
        )}



        <label>
          项目名称
          <input
            type="text"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="例如：AI 辅助校园二手交易平台"
            required
          />
        </label>
        <label>
          项目简介（不公开，仅团队内部）
          <textarea
            value={formData.privateBrief}
            onChange={(e) => setFormData({ ...formData, privateBrief: e.target.value })}
            placeholder="一句话描述项目目标与亮点（不对外展示）"
            rows="3"
          />
        </label>
        <label>
          需要的专业（标签，回车或逗号创建）
          <TagInput
            initialValues={formData.majors}
            onChange={(majors) => setFormData({ ...formData, majors })}
          />
        </label>
        <label>
          需要的技能（标签，回车或逗号创建）
          <TagInput
            initialValues={formData.requiredTags}
            onChange={(requiredTags) => setFormData({ ...formData, requiredTags })}
          />
        </label>
        <label>
          需要的人员/角色（标签，回车或逗号创建）
          <TagInput
            initialValues={formData.roles}
            onChange={(roles) => setFormData({ ...formData, roles })}
          />
        </label>
        <label>
          合作目标
          <select
            value={formData.goal}
            onChange={(e) => setFormData({ ...formData, goal: e.target.value })}
          >
            <option value="project">做项目</option>
            <option value="startup">创业</option>
            <option value="investment">投资</option>
            <option value="competition">大赛</option>
            <option value="research">科研</option>
          </select>
        </label>
        <label>
          项目状态
          <select
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          >
            <option value="recruiting">🔴 招募中</option>
            <option value="recruiting_done">🟡 已满员</option>
            <option value="completed">🟢 项目结束</option>
          </select>
          <div style={{ marginTop: 6, color: 'var(--muted)', fontSize: '0.9em' }}>
            ✓ 招募中：正在寻找团队成员  |  已满员：团队已满，不再招募  |  项目结束：项目完成
          </div>
        </label>
        <label>
          目标团队规模（人数）
          <input
            type="number"
            min="1"
            max="100"
            value={formData.max_team_size}
            onChange={(e) => setFormData({ ...formData, max_team_size: e.target.value === '' ? '' : parseInt(e.target.value) || '' })}
            placeholder="请输入团队规模"
          />
        </label>
        <label>
          状态说明（可选）
          <input
            type="text"
            value={formData.status_note}
            onChange={(e) => setFormData({ ...formData, status_note: e.target.value })}
            placeholder="例如：还需要前端工程师 / 即将启动 / 已成功融资等"
          />
        </label>
        <label>
          联系方式（可选）
          <input
            type="text"
            value={formData.contact}
            onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
            placeholder="邮箱/微信/QQ/手机号"
          />
        <div style={{ marginTop: 6, color: 'var(--muted)', fontSize: '0.9em' }}>
          安全提醒：建议先通过站内私信确认对方身份，再在项目页公开手机或微信等联系方式，以减少骚扰风险。
        </div>
        </label>
        <label>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <input type="checkbox" checked={formData.hasPrize} onChange={(e) => setFormData({ ...formData, hasPrize: e.target.checked })} />
            涉及奖金（有奖金分配需求）
          </span>
        </label>
        {formData.hasPrize && (
          <label>
            奖金分配方案 <span style={{ color: 'var(--bad)' }}>*</span>
            <textarea
              value={formData.prizeAllocation}
              onChange={(e) => setFormData({ ...formData, prizeAllocation: e.target.value })}
              placeholder="例如：奖金按贡献分配；发起人占 50%，其余按任务完成量均分"
              rows="3"
              required
            />
            <small style={{ color: 'var(--text-secondary)' }}>平台不经手资金，仅保存约定记录；全体成员签署后才可开始</small>
          </label>
        )}
        <div className="actions">
          <button
            type="submit"
            className="primary"
            disabled={submitting || authLoading || !authUser}
          >
            {authLoading
              ? '正在验证登录...'
              : submitting
              ? '发布中...'
              : '发布项目'}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={checkSupabaseConnection}
            disabled={submitting}
            title={supabaseUrl ? `将请求 ${supabaseUrl.replace(/\/$/, '')}/auth/v1/health` : '未找到 Supabase URL'}
          >
            检测 Supabase 连接
          </button>
          <button type="reset" className="ghost" onClick={() => setFormData({
            title: '',
            privateBrief: '',
            majors: [],
            requiredTags: [],
            roles: [],
            goal: 'project',
            contact: '',
            status: 'recruiting',
            max_team_size: 10,
            status_note: '',
            hasPrize: false,
            prizeAllocation: ''
          })}>
            重置
          </button>
        </div>
      </form>
    </main>
  );
}

export default NewProject;

