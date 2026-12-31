import React from 'react';
import { useProjects } from '../hooks/useProjects';
import ProjectCard from '../components/features/ProjectCard';
import '../styles/project.css';

export default function ProjectsMarket() {
  const { projects, loading, error } = useProjects();

  return (
    <div className="projects-market">
      <div className="market-header">
        <h1>项目集市</h1>
        <p className="market-sub">在这里浏览项目并联系发起人；人才集市在「人才」页具有同等地位。</p>
      </div>

      <div className="projects-grid">
        {loading && <div>加载中…</div>}
        {error && <div className="error">加载失败: {error}</div>}
        {!loading && projects.length === 0 && <div>暂无项目</div>}
        {projects.map(p => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
    </div>
  );
}
