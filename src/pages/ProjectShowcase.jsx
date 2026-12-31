import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ProjectCard from '../components/features/ProjectCard';
import { useProjects } from '../hooks/useProjects';
import '../styles/project.css';

const DEFAULT_MAJORS = ['计算机', '设计', '工商管理', '电子信息', '金融', '法学'];
const DEFAULT_TAGS = ['前端', '后端', 'UI/UX', '产品', '数据分析', '运营'];

export default function ProjectShowcase() {
  const navigate = useNavigate();
  const { projects = [], loading, error } = useProjects();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMajor, setFilterMajor] = useState('');
  const [filterTag, setFilterTag] = useState('');

  // 字典：用于索引显示
  const dictionaries = useMemo(() => {
    const majors = new Set();
    const tags = new Set();
    (projects || []).forEach(p => {
      (p.required_majors || []).forEach(m => majors.add(m));
      const required = p.required_skills || [];
      required.forEach(t => tags.add(t));
    });

    const majorsArr = Array.from(majors).sort();
    const tagsArr = Array.from(tags).sort();

    return {
      majors: majorsArr.length ? majorsArr : DEFAULT_MAJORS,
      tags: tagsArr.length ? tagsArr : DEFAULT_TAGS
    };
  }, [projects]);

  const featured = (projects || []).slice(0, 6);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (projects || []).filter(p => {
      const text = `${p.title} ${(p.private_brief || p.privateBrief || '')}`.toLowerCase();
      const required = p.required_skills || [];
      const majors = p.required_majors || [];
      const textOk = !q || text.includes(q) || required.some(t => t.toLowerCase().includes(q)) || majors.some(m => m.toLowerCase().includes(q));
      const majorOk = !filterMajor || majors.includes(filterMajor);
      const tagOk = !filterTag || required.includes(filterTag);
      return textOk && majorOk && tagOk;
    });
  }, [projects, searchQuery, filterMajor, filterTag]);

  const handleIndexClick = (type, value) => {
    if (type === 'major') setFilterMajor(value);
    else setFilterTag(value);
  };

  const handleProjectClick = (id) => navigate(`/project/${id}`);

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
          <select value={filterMajor} onChange={(e) => setFilterMajor(e.target.value)}>
            <option value="">按专业筛选</option>
            {dictionaries.majors.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <select value={filterTag} onChange={(e) => setFilterTag(e.target.value)}>
            <option value="">按标签筛选</option>
            {dictionaries.tags.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      <section className="card" id="showcaseIndex">
        <h3>索引</h3>
        <div className="meta-row">
          <strong>专业：</strong>
          <span className="badges">
            {dictionaries.majors.map(m => (
              <button key={m} className="chip" onClick={() => handleIndexClick('major', m)}>{m}</button>
            ))}
          </span>
        </div>
        <div className="meta-row">
          <strong>技能：</strong>
          <span className="badges">
            {dictionaries.tags.map(t => (
              <button key={t} className="chip" onClick={() => handleIndexClick('tag', t)}>{t}</button>
            ))}
          </span>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>精选项目</h2>
          <div>
            <Link to="/new-project" className="btn">发布新项目</Link>
            <Link to="/market" className="ghost" style={{ marginLeft: 8 }}>进入项目集市</Link>
          </div>
        </div>

        {loading && <div>加载中…</div>}
        {error && <div className="error">加载失败: {error}</div>}

        <div className="projects-grid" style={{ marginTop: 12 }}>
          {featured.length === 0 && !loading && <div>暂无精选项目</div>}
          {featured.map(p => (
            <div key={p.id} style={{ cursor: 'pointer' }} onClick={() => handleProjectClick(p.id)}>
              <ProjectCard project={p} />
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 18 }}>
        <h2>全部项目</h2>
        {loading && <div>加载中…</div>}
        <div className="grid">
          {filtered.length === 0 && !loading ? (
            <div className="empty">没有符合条件的项目。</div>
          ) : (
            filtered.map(p => (
              <div key={p.id} onClick={() => handleProjectClick(p.id)} style={{ cursor: 'pointer' }}>
                <ProjectCard project={p} />
              </div>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
