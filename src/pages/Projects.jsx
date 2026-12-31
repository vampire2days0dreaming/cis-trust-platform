import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjects } from '../hooks/useProjects';
import { useMyProfile } from '../hooks/useMyProfile';
import { scoreMatch } from '../utils/matching';
import ContactWithSafety from '../components/ui/ContactWithSafety';

function Projects() {
  const navigate = useNavigate();
  const { projects, loading: projectsLoading } = useProjects();
  const { profile: myProfile } = useMyProfile();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMajor, setFilterMajor] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // 从数据中提取所有专业和标签
  const dictionaries = useMemo(() => {
    const majors = new Set();
    const tags = new Set();
    projects.forEach(p => {
      (p.required_majors || []).forEach(m => majors.add(m));
      const requiredTags = p.required_skills || [];
      requiredTags.forEach(t => tags.add(t));
    });
    return { majors: Array.from(majors).sort(), tags: Array.from(tags).sort() };
  }, [projects]);

  const getStatusInfo = (status) => {
    const statusMap = {
      recruiting: { emoji: '🔴', label: '招募中', color: '#ff6b6b' },
      recruiting_done: { emoji: '🟡', label: '已满员', color: '#ffd93d' },
      completed: { emoji: '🟢', label: '项目结束', color: '#6bcf7f' },
      archived: { emoji: '⚫', label: '已归档', color: '#999' }
    };
    return statusMap[status] || statusMap['recruiting'];
  };

  // 过滤项目
  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter(p => {
      const text = `${p.title} ${(p.private_brief || p.privateBrief || '')}`.toLowerCase();
      const requiredTags = p.required_skills || [];
      const majors = p.required_majors || [];
      const textOk = !q 
        || text.includes(q) 
        || requiredTags.some(t => t.toLowerCase().includes(q))
        || majors.some(m => m.toLowerCase().includes(q));
      const majorOk = !filterMajor || majors.includes(filterMajor);
      const tagOk = !filterTag || requiredTags.includes(filterTag);
      const statusOk = !filterStatus || p.status === filterStatus;
      return textOk && majorOk && tagOk && statusOk;
    });
  }, [projects, searchQuery, filterMajor, filterTag, filterStatus]);

  const handleProjectClick = (projectId) => {
    navigate(`/project/${projectId}`);
  };

  return (
    <main className="container">
      <div className="toolbar">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索项目、标签或专业…"
        />
        <div className="filters">
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">按状态筛选</option>
            <option value="recruiting">🔴 招募中</option>
            <option value="recruiting_done">🟡 已满员</option>
            <option value="completed">🟢 项目结束</option>
          </select>
          <select value={filterMajor} onChange={(e) => setFilterMajor(e.target.value)}>
            <option value="">按专业筛选</option>
            {dictionaries.majors.map(major => (
              <option key={major} value={major}>{major}</option>
            ))}
          </select>
          <select value={filterTag} onChange={(e) => setFilterTag(e.target.value)}>
            <option value="">按标签筛选</option>
            {dictionaries.tags.map(tag => (
              <option key={tag} value={tag}>{tag}</option>
            ))}
          </select>
        </div>
      </div>
      {projectsLoading ? (
        <div className="empty">加载中...</div>
      ) : (
        <div className="grid">
          {filteredProjects.length === 0 ? (
            <div className="empty">暂无项目，去"发布项目"创建你的想法吧。</div>
          ) : (
            filteredProjects.map(project => {
              // 转换数据库字段格式为匹配算法期望的格式
              const projectForMatch = {
                ...project,
                requiredTags: project.required_skills || [],
                majors: project.required_majors || []
              };
              const score = myProfile ? scoreMatch(projectForMatch, {
                ...myProfile,
                tags: myProfile.skills || [],
                majors: myProfile.majors || []
              }) : null;
              return (
                <ProjectCard
                  key={project.id}
                  project={project}
                  score={score}
                  onClick={() => handleProjectClick(project.id)}
                  getStatusInfo={getStatusInfo}
                />
              );
            })
          )}
        </div>
      )}
    </main>
  );
}

function ProjectCard({ project, score, onClick, getStatusInfo }) {
  const majors = project.required_majors || [];
  const requiredTags = project.required_skills || [];
  const roles = project.required_roles || [];
  const statusInfo = getStatusInfo(project.status || 'recruiting');
  const daysSinceUpdate = project.updated_at 
    ? Math.floor((Date.now() - new Date(project.updated_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;
  
  return (
    <div className="card item project-card-clickable" onClick={onClick} style={{ cursor: 'pointer' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <h3 style={{ margin: 0 }}>{project.title}</h3>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '8px',
          fontSize: '0.9em',
          padding: '4px 8px',
          borderRadius: '4px',
          background: `${statusInfo.color}20`,
          color: statusInfo.color,
          fontWeight: 'bold',
          whiteSpace: 'nowrap'
        }}>
          <span>{statusInfo.emoji}</span>
          <span>{statusInfo.label}</span>
        </div>
      </div>
      {daysSinceUpdate > 90 && (
        <div style={{ 
          fontSize: '0.85em', 
          color: '#ff6b6b', 
          marginBottom: '8px',
          padding: '6px 8px',
          background: '#ff6b6b20',
          borderRadius: '4px',
          borderLeft: '3px solid #ff6b6b'
        }}>
          ⚠️ 已 {daysSinceUpdate} 天未更新，建议项目方更新项目进展！
        </div>
      )}
      <div className="meta">
        <div className="meta-row">
          <strong>需要专业：</strong>
          {majors.length > 0 ? (
            majors.map(m => <span key={m} className="chip">{m}</span>)
          ) : (
            <span className="chip">不限</span>
          )}
        </div>
        <div className="meta-row">
          <strong>需要技能：</strong>
          {requiredTags.length > 0 ? (
            requiredTags.map(t => (
              <span key={t} className="chip"><span className="dot"></span>{t}</span>
            ))
          ) : (
            <span className="chip">不限</span>
          )}
        </div>
        <div className="meta-row">
          <strong>需要人员：</strong>
          {roles.length > 0 ? (
            roles.map(r => <span key={r} className="chip">{r}</span>)
          ) : (
            <span className="chip">不限</span>
          )}
        </div>
        <div className="meta-row">
          <strong>目标：</strong>
          <span className="chip">{project.goal}</span>
        </div>
        <div className="meta-row">
          <strong>团队规模：</strong>
          <span className="chip">{project.team_size || 0} 人</span>
        </div>
        {project.contact_info?.note && (
          <div className="meta-row">
            <strong>联系：</strong>
            <ContactWithSafety value={project.contact_info?.note} type="联系方式" />
          </div>
        )}
      </div>
      {score !== null && (
        <>
          <div className="match-score" title="匹配度综合计算：技能、专业、文本上下文">
            匹配度 {(score * 100).toFixed(0)}%
          </div>
          <div className="score-bar" aria-hidden="true">
            <div style={{ width: `${Math.round(score * 100)}%` }}></div>
          </div>
        </>
      )}
    </div>
  );
}

export default Projects;

