import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMyProfile } from '../hooks/useMyProfile';
import { useProjects } from '../hooks/useProjects';
import { scoreMatch } from '../utils/matching';
import TagInput from '../components/ui/TagInput';
import { useSupabase } from '../hooks/useSupabase';
import ReputationPanel from '../components/features/ReputationPanel';
import { sha256Hex } from '../utils/sha256';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

function MyProfile() {
  const navigate = useNavigate();
  const { authUser, updateAuthUser, supabase } = useSupabase();
  const { profile: myProfile, saveProfile, deleteProfile, loading: profileLoading } = useMyProfile();
  const { projects, getMyProjects, refresh: refreshProjects } = useProjects();
  const [activeTab, setActiveTab] = useState('profile'); // 'profile', 'projects'
  
  // 获取用户自己的项目
  const myProjects = useMemo(() => {
    if (!authUser) return [];
    return getMyProjects ? getMyProjects() : projects.filter(p => p.owner_id === authUser.id);
  }, [projects, authUser, getMyProjects]);
  const [formData, setFormData] = useState({
    name: '',
    photo: '',
    majors: [],
    tags: [],
    grade: '',
    achievements: '',
    bio: '',
    contact: ''
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [evidence, setEvidence] = useState([]);
  const [evidenceForm, setEvidenceForm] = useState({ title: '', url: '' });
  const [evidenceSaving, setEvidenceSaving] = useState(false);
  const [disputeMarks, setDisputeMarks] = useState([]);
  const [myReviews, setMyReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // 处理头像文件上传
  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('请上传图片文件');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('图片大小不能超过 2MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setFormData({ ...formData, photo: e.target.result });
      setError(null); // 清除之前的错误
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (myProfile) {
      // 已有档案：用数据库里的信息填充表单
      setFormData({
        name: myProfile.nickname || '',
        photo: myProfile.avatar_url || '',
        majors: myProfile.majors || [],
        tags: myProfile.skills || [],
        grade: myProfile.grade || '',
        achievements: Array.isArray(myProfile.contact_info?.achievements)
          ? myProfile.contact_info.achievements.map(a => `${a.title || ''}|${a.url || ''}`).join('\n')
          : '',
        bio: myProfile.bio || '',
        contact: myProfile.contact_info?.note || ''
      });
    } else if (authUser) {
      // 刚登录、还没有人才档案：用登录信息做智能预填
      const defaultName =
        authUser.user_metadata?.name ||
        authUser.name ||
        authUser.email?.split('@')[0] ||
        '';
      setFormData(prev => ({
        ...prev,
        name: prev.name || defaultName,
        photo: prev.photo || authUser.photo || '', // 从认证状态获取头像
        // 其它字段保持用户可能已经输入的值
      }));
    }
  }, [myProfile, authUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    
    try {
      const achievements = formData.achievements
        .split('\n')
        .map(line => line.trim())
        .filter(line => line)
        .map(line => {
          const parts = line.split('|').map(p => p.trim());
          return {
            title: parts[0] || '',
            url: parts[1] || ''
          };
        });

      const savedProfile = await saveProfile({
        name: formData.name,
        photo: formData.photo,
        majors: formData.majors,
        tags: formData.tags,
        grade: formData.grade,
        achievements,
        bio: formData.bio,
        contact: formData.contact
      });

      // 同步更新全局认证状态，使导航栏头像和昵称实时更新
      if (authUser && savedProfile) {
        updateAuthUser({
          id: authUser.id,
          email: authUser.email,
          name: formData.name || authUser.name,
          photo: formData.photo || authUser.photo
        });
      }

      alert('保存成功！');
    } catch (err) {
      console.error('保存失败:', err);
      setError(err.message || '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('确定要删除档案吗？')) {
      return;
    }

    try {
      await deleteProfile();
      setFormData({
        name: '',
        photo: '',
        majors: [],
        tags: [],
        grade: '',
        achievements: '',
        bio: '',
        contact: ''
      });
      alert('删除成功！');
    } catch (err) {
      console.error('删除失败:', err);
      alert('删除失败: ' + (err.message || '请重试'));
    }
  };

  // 加载我的成果凭证
  const loadEvidence = async () => {
    if (!authUser || !supabase) return;
    const { data, error: evError } = await withRetry(() => withTimeout(
      supabase
        .from('evidence')
        .select('*')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false }),
      30000,
      '加载成果'
    ));
    if (!evError) setEvidence(data || []);
  };

  const loadDisputeMarks = async () => {
    if (!authUser || !supabase) return;
    const { data, error: dmError } = await withRetry(() => withTimeout(
      supabase
        .from('dispute_marks')
        .select('*')
        .eq('user_id', authUser.id)
        .eq('status', 'active'),
      30000,
      '加载争议记录'
    ));
    if (!dmError) setDisputeMarks(data || []);
  };

  // 加载「别人给我的原始评价明细」：任务互评（C/W/D）+ 结项评价（W）
  const loadMyReviews = async () => {
    if (!authUser || !supabase) return;
    setReviewsLoading(true);
    try {
      const { data: tr } = await withRetry(() => withTimeout(
        supabase
          .from('task_reviews')
          .select('id, c_score, w_score, d_score, created_at, reviewer_id, task_id')
          .eq('reviewee_id', authUser.id)
          .order('created_at', { ascending: false }),
        30000,
        '加载互评'
      ));
      const { data: cr } = await withRetry(() => withTimeout(
        supabase
          .from('completion_reviews')
          .select('id, w_score, created_at, reviewer_id, project_id')
          .eq('reviewee_id', authUser.id)
          .order('created_at', { ascending: false }),
        30000,
        '加载结项评价'
      ));

      const taskReviews = tr || [];
      const completionReviews = cr || [];

      const reviewerIds = new Set();
      const taskIds = new Set();
      const projectIds = new Set();
      taskReviews.forEach((r) => { reviewerIds.add(r.reviewer_id); taskIds.add(r.task_id); });
      completionReviews.forEach((r) => { reviewerIds.add(r.reviewer_id); projectIds.add(r.project_id); });

      const reviewerMap = {};
      const taskMap = {};
      const projectMap = {};

      if (reviewerIds.size) {
        const { data: profs } = await withRetry(() => withTimeout(
          supabase.from('profiles').select('user_id, nickname, email').in('user_id', [...reviewerIds]),
          30000,
          '加载评价者'
        ));
        (profs || []).forEach((p) => { reviewerMap[p.user_id] = p.nickname || p.email || '未知用户'; });
      }
      if (taskIds.size) {
        const { data: tasks } = await withRetry(() => withTimeout(
          supabase.from('tasks').select('id, title').in('id', [...taskIds]),
          30000,
          '加载任务'
        ));
        (tasks || []).forEach((t) => { taskMap[t.id] = t.title || '任务'; });
      }
      if (projectIds.size) {
        const { data: projs } = await withRetry(() => withTimeout(
          supabase.from('projects').select('id, title').in('id', [...projectIds]),
          30000,
          '加载项目'
        ));
        (projs || []).forEach((p) => { projectMap[p.id] = p.title || '项目'; });
      }

      const rows = [];
      taskReviews.forEach((r) => {
        rows.push({
          id: `t-${r.id}`,
          kind: 'task',
          reviewer: reviewerMap[r.reviewer_id] || '未知用户',
          source: taskMap[r.task_id] || '任务',
          c: r.c_score,
          w: r.w_score,
          d: r.d_score,
          created_at: r.created_at
        });
      });
      completionReviews.forEach((r) => {
        rows.push({
          id: `c-${r.id}`,
          kind: 'completion',
          reviewer: reviewerMap[r.reviewer_id] || '未知用户',
          source: `${projectMap[r.project_id] || '项目'}（结项）`,
          c: null,
          w: r.w_score,
          d: null,
          created_at: r.created_at
        });
      });

      setMyReviews(rows);
    } catch (err) {
      console.error('加载评价明细失败:', err);
      setMyReviews([]);
    } finally {
      setReviewsLoading(false);
    }
  };

  useEffect(() => {
    if (authUser && supabase) { loadEvidence(); loadDisputeMarks(); loadMyReviews(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser, supabase]);

  const handleEvidenceSubmit = async (e) => {
    e.preventDefault();
    if (!authUser || !supabase) return;
    if (!evidenceForm.title.trim() || !evidenceForm.url.trim()) {
      setError('请填写成果名称和链接');
      return;
    }
    setEvidenceSaving(true);
    setError(null);
    try {
      const hash = await sha256Hex(evidenceForm.url.trim());
      const { error: insertError } = await withRetry(() => withTimeout(
        supabase.from('evidence').insert({
          user_id: authUser.id,
          title: evidenceForm.title.trim(),
          url: evidenceForm.url.trim(),
          sha256: hash
        }),
        30000,
        '提交成果'
      ));
      if (insertError) throw insertError;
      setEvidenceForm({ title: '', url: '' });
      await loadEvidence();
      alert('成果已提交，待审核通过后计入成果信誉星数');
    } catch (err) {
      console.error('提交成果失败:', err);
      setError('提交成果失败：' + err.message);
    } finally {
      setEvidenceSaving(false);
    }
  };

  // 计算匹配的项目
  const matchedProjects = useMemo(() => {
    if (!myProfile) return [];
    return projects
      .map(p => {
        // 转换数据库字段格式
        const projectForMatch = {
          ...p,
          requiredTags: p.required_skills || [],
          majors: p.required_majors || []
        };
        const profileForMatch = {
          ...myProfile,
          tags: myProfile.skills || [],
          majors: myProfile.majors || []
        };
        return { project: p, score: scoreMatch(projectForMatch, profileForMatch) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map(({ project }) => project);
  }, [projects, myProfile]);

  const handleRefreshMatches = () => {
    // 重新从后端拉取项目数据，匹配列表自动根据最新数据更新
    refreshProjects?.();
    // 平滑滚动到匹配区域
    const el = document.getElementById('myMatches');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* 最左端：个人中心导航和为我匹配的项目 */}
      <aside style={{ width: '260px', padding: '24px 16px', borderRight: '1px solid var(--border)', position: 'sticky', top: 0, height: '100vh' }}>
        <div className="card" style={{ padding: '20px 18px', marginBottom: '16px' }}>
          <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '16px' }}>个人中心</h3>
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              className={activeTab === 'profile' ? 'primary' : 'ghost'}
              style={{ textAlign: 'left' }}
              onClick={() => setActiveTab('profile')}
            >
              个人信息
            </button>
            <button
              type="button"
              className={activeTab === 'projects' ? 'primary' : 'ghost'}
              style={{ textAlign: 'left' }}
              onClick={() => setActiveTab('projects')}
            >
              历史项目
            </button>
            <button
              type="button"
              className={activeTab === 'reputation' ? 'primary' : 'ghost'}
              style={{ textAlign: 'left' }}
              onClick={() => setActiveTab('reputation')}
            >
              声誉
            </button>
          </nav>
        </div>
        
        {/* 为我匹配的项目 */}
        {myProfile && (
          <section className="card" id="myMatches">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px' }}>为我匹配的项目</h3>
              <button
                type="button"
                className="ghost small"
                onClick={handleRefreshMatches}
              >
                重新智能匹配
              </button>
            </div>
            <div className="grid">
              {matchedProjects.length === 0 ? (
                <div className="empty">暂无匹配项目。</div>
              ) : (
                matchedProjects.map(project => {
                  const projectForMatch = {
                    ...project,
                    requiredTags: project.required_skills || [],
                    majors: project.required_majors || []
                  };
                  const profileForMatch = {
                    ...myProfile,
                    tags: myProfile.skills || [],
                    majors: myProfile.majors || []
                  };
                  const score = scoreMatch(projectForMatch, profileForMatch);
                  return (
                    <div
                      key={project.id}
                      className="card item project-card-clickable"
                      onClick={() => navigate(`/project/${project.id}`)}
                      style={{ cursor: 'pointer' }}
                    >
                      <h3 style={{ fontSize: '14px' }}>{project.title}</h3>
                      <div className="match-score">
                        匹配度 {(score * 100).toFixed(0)}%
                      </div>
                      <div className="score-bar">
                        <div style={{ width: `${Math.round(score * 100)}%` }}></div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}
      </aside>

      {/* 右侧主要内容：我的人才档案 */}
      <main className="container" style={{ flex: 1, padding: '24px' }}>
        {profileLoading ? (
          <div className="empty">加载中...</div>
        ) : (
          <>
            {/* 个人信息标签页 */}
            {activeTab === 'profile' && (
              <form onSubmit={handleSubmit} className="card form">
                <h2>我的人才档案</h2>
                <p style={{ margin: '4px 0 20px', color: 'var(--text-secondary)', fontSize: '14px' }}>
                  完善你的专业与技能标签，系统会根据这些信息<span style={{ fontWeight: 600 }}>智能匹配最适合你的项目</span>，
                  结果会展示在左侧的「为我匹配的项目」中。
                </p>
                {error && (
                  <div className="auth-error" style={{ marginBottom: '12px' }}>
                    {error}
                  </div>
                )}
                <label>
                  代号 / 昵称
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="例如：张三 / Alex"
                    required
                  />
                </label>
                <label>
                  头像
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
                    {/* 头像预览 */}
                    <div style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '50%',
                      background: formData.photo
                        ? `url(${formData.photo})`
                        : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                      fontWeight: 'bold',
                      fontSize: '24px',
                      border: '2px solid var(--border)'
                    }}>
                      {!formData.photo && (formData.name ? formData.name.charAt(0).toUpperCase() : '用')}
                    </div>

                    {/* 上传区域 */}
                    <div style={{ flex: 1 }}>
                      <label
                        htmlFor="avatar-upload"
                        style={{
                          border: '2px dashed var(--border)',
                          borderRadius: '8px',
                          padding: '16px',
                          textAlign: 'center',
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          background: 'var(--bg-secondary)',
                          display: 'block'
                        }}
                        onMouseEnter={(e) => e.target.style.borderColor = 'var(--primary)'}
                        onMouseLeave={(e) => e.target.style.borderColor = 'var(--border)'}
                      >
                        📷 点击上传头像图片
                        <br />
                        <small style={{ color: 'var(--text-secondary)' }}>支持 JPG、PNG 格式，大小不超过 2MB</small>
                      </label>
                      <input
                        id="avatar-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        style={{ display: 'none' }}
                      />
                    </div>
                  </div>
                </label>
                <label>
                  专业（标签形式，回车或逗号创建）
                  <TagInput
                    initialValues={formData.majors}
                    onChange={(majors) => setFormData({ ...formData, majors })}
                    placeholder="输入专业后按回车或逗号"
                  />
                </label>
                <label>
                  技能（标签形式，回车或逗号创建）
                  <TagInput
                    initialValues={formData.tags}
                    onChange={(tags) => setFormData({ ...formData, tags })}
                    placeholder="输入技能后按回车或逗号"
                  />
                </label>
                <label>
                  年级
                  <select
                    value={formData.grade}
                    onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                  >
                    <option value="">请选择年级</option>
                    <option value="大一">大一</option>
                    <option value="大二">大二</option>
                    <option value="大三">大三</option>
                    <option value="大四">大四</option>
                    <option value="研究生">研究生</option>
                    <option value="博士生">博士生</option>
                  </select>
                </label>
                <label>
                  成果（每行一个链接，格式：描述|链接）
                  <textarea
                    value={formData.achievements}
                    onChange={(e) => setFormData({ ...formData, achievements: e.target.value })}
                    rows="4"
                    placeholder="例如：&#10;项目A|https://example.com/project-a&#10;作品B|https://example.com/work-b"
                  />
                  <small style={{ color: 'var(--text-secondary)' }}>每行一个成果，格式：描述|链接</small>
                </label>
                <label>
                  自我介绍
                  <textarea
                    value={formData.bio}
                    onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                    rows="3"
                    placeholder="一句话介绍自己与擅长领域"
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
                    安全提醒：建议先通过站内私信确认对方身份，再在个人档案或项目页公开手机或微信等联系方式，以降低被骚扰的风险。
                  </div>
                </label>
                <div className="actions">
                  <button type="submit" className="primary" disabled={saving}>
                    {saving ? '保存中...' : '保存档案'}
                  </button>
                  <button type="button" onClick={handleDelete} className="danger ghost" disabled={saving || !myProfile}>
                    删除档案
                  </button>
                </div>
              </form>
            )}

            {/* 历史项目标签页 */}
            {activeTab === 'projects' && (
              <div className="card">
                <h2 style={{ marginTop: 0, marginBottom: '20px' }}>历史项目</h2>
                {myProjects.length === 0 ? (
                  <div className="empty">
                    你还没有发布过项目。
                    <div style={{ marginTop: '12px' }}>
                      <button
                        type="button"
                        className="primary small"
                        onClick={() => navigate('/new-project')}
                      >
                        去发布项目
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid">
                    {myProjects.map(project => (
                      <div
                        key={project.id}
                        className="card item project-card-clickable"
                        onClick={() => navigate(`/project/${project.id}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <h3 style={{ margin: '0 0 8px' }}>{project.title}</h3>
                        {project.private_brief || project.privateBrief ? (
                          <p style={{ 
                            margin: '0 0 8px', 
                            color: 'var(--text-secondary)', 
                            fontSize: '14px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical'
                          }}>
                            {project.private_brief || project.privateBrief}
                          </p>
                        ) : null}
                        <div style={{ 
                          fontSize: '12px', 
                          color: 'var(--muted)', 
                          marginTop: '8px',
                          display: 'flex',
                          gap: '12px',
                          flexWrap: 'wrap'
                        }}>
                          <span>发布时间：{new Date(project.created_at || project.createdAt || Date.now()).toLocaleDateString()}</span>
                          {project.goal && (
                            <span>目标：{project.goal === 'startup' ? '创业' : project.goal === 'project' ? '做项目' : project.goal === 'investment' ? '投资' : project.goal === 'competition' ? '大赛' : project.goal === 'research' ? '科研' : project.goal}</span>
                          )}
                        </div>
                        {(project.required_majors && project.required_majors.length > 0) && (
                          <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {project.required_majors.slice(0, 3).map((major, idx) => (
                              <span key={idx} className="chip" style={{ fontSize: '12px' }}>
                                {major}
                              </span>
                            ))}
                            {project.required_majors.length > 3 && (
                              <span className="chip" style={{ fontSize: '12px' }}>
                                +{project.required_majors.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 声誉标签页 */}
            {activeTab === 'reputation' && (
              <div className="card">
                <h2 style={{ marginTop: 0, marginBottom: '20px' }}>声誉</h2>
                <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0 4px' }}>
                  <ReputationPanel profile={myProfile} />
                </div>

                {/* 原始评价明细：谁给我评了 C/W/D、几分，便于对照雷达图验证 */}
                <h3 style={{ margin: '20px 0 12px' }}>原始评价明细（互评 C / W / D）</h3>
                {reviewsLoading ? (
                  <div className="empty">加载中...</div>
                ) : myReviews.length === 0 ? (
                  <div className="empty">暂无评价记录（在项目中被成员互评后显示）</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px', fontWeight: 600 }}>评价者</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600 }}>来源</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600 }}>沟通 C</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600 }}>工作 W</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600 }}>协作 D</th>
                          <th style={{ padding: '8px 10px', fontWeight: 600 }}>时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {myReviews.map((r) => (
                          <tr key={r.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            <td style={{ padding: '8px 10px' }}>{r.reviewer}</td>
                            <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{r.source}</td>
                            <td style={{ padding: '8px 10px' }}>{r.c == null ? '—' : `${r.c}★`}</td>
                            <td style={{ padding: '8px 10px' }}>{r.w == null ? '—' : `${r.w}★`}</td>
                            <td style={{ padding: '8px 10px' }}>{r.d == null ? '—' : `${r.d}★`}</td>
                            <td style={{ padding: '8px 10px', color: 'var(--muted)', fontSize: '12px' }}>
                              {r.created_at ? new Date(r.created_at).toLocaleDateString('zh-CN') : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {disputeMarks.length > 0 && (
                  <div style={{ marginTop: 16, padding: 12, background: 'rgba(255,193,7,0.12)', borderRadius: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                    ⚠️ 存在争议记录（{disputeMarks.length} 条），仅你与对方可见，不影响升学就业等用途。
                  </div>
                )}
                <hr style={{ margin: '24px 0', border: 'none', borderTop: '1px solid var(--border)' }} />
                <h3 style={{ margin: '0 0 12px' }}>提交成果（举证）</h3>
                {error && <div className="auth-error" style={{ marginBottom: '12px' }}>{error}</div>}
                <form onSubmit={handleEvidenceSubmit} style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                  <input type="text" placeholder="成果名称（GitHub 仓库 / 论文 / 获奖证书）" value={evidenceForm.title} onChange={(e) => setEvidenceForm({ ...evidenceForm, title: e.target.value })} style={{ flex: 2, minWidth: '180px' }} />
                  <input type="url" placeholder="链接 URL" value={evidenceForm.url} onChange={(e) => setEvidenceForm({ ...evidenceForm, url: e.target.value })} style={{ flex: 2, minWidth: '180px' }} />
                  <button type="submit" className="primary" disabled={evidenceSaving}>{evidenceSaving ? '提交中...' : '提交成果'}</button>
                </form>
                <h4 style={{ margin: '0 0 8px', fontSize: '14px' }}>我的成果</h4>
                {evidence.length === 0 ? (
                  <div className="empty" style={{ padding: '12px' }}>暂无成果</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {evidence.map((ev) => (
                      <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'var(--bg-secondary)', borderRadius: '6px' }}>
                        <div>
                          <a href={ev.url} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>{ev.title}</a>
                          <span style={{ marginLeft: '10px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                            {ev.status === 'approved' ? '✅ 已通过' : ev.status === 'rejected' ? '❌ 已拒绝' : '⏳ 待审核'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default MyProfile;

