import React from 'react';
import { Link } from 'react-router-dom';

export default function ProjectCard({ project }) {
  const {
    id,
    title,
    private_brief: brief,
    team_size = 0,
    owner_rep = null,
    required_majors: majors = [],
    required_skills: required_tags = []
  } = project || {};

  return (
    <Link to={`/project/${id}`} className="project-card-link">
      <div className="project-card">
        <div className="project-card-header">
          <h3 className="project-card-title">{title || '未命名项目'}</h3>
          <div className="project-card-reputation">信誉：{owner_rep != null ? Math.round(owner_rep) : '—'}</div>
        </div>
        <p className="project-card-brief">{brief || '暂无简介'}</p>
        <div className="project-card-meta">
          <div className="project-card-members">成员：{team_size}</div>
          <div className="project-card-majors">{(majors || []).slice(0,3).join(' · ')}</div>
        </div>
        <div className="project-card-tags">
          {(required_tags || []).slice(0,5).map((t, i) => (
            <span key={i} className="project-tag">{t}</span>
          ))}
        </div>
      </div>
    </Link>
  );
}
