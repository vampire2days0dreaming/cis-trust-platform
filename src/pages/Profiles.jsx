import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfiles } from '../hooks/useProfiles';
import ContactWithSafety from '../components/ui/ContactWithSafety';
import ReputationPanel from '../components/features/ReputationPanel';

// 如果还没有任何人才档案，用一组默认专业和技能填充索引，避免空白
const DEFAULT_MAJORS = ['计算机', '设计', '工商管理', '电子信息', '金融', '法学', '新闻传播'];
const DEFAULT_TAGS = ['前端', '后端', 'UI/UX', '产品', '数据分析', '投资', '运营'];

function Profiles() {
  const navigate = useNavigate();
  const { profiles, loading: profilesLoading } = useProfiles();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMajor, setFilterMajor] = useState('');
  const [filterTag, setFilterTag] = useState('');

  // 从数据中提取所有专业和标签
  const dictionaries = useMemo(() => {
    const majors = new Set();
    const tags = new Set();
    profiles.forEach(p => {
      (p.majors || []).forEach(m => majors.add(m));
      (p.skills || []).forEach(t => tags.add(t));
    });

    let majorsArr = Array.from(majors).sort();
    let tagsArr = Array.from(tags).sort();

    // 如果当前还没有任何档案，就展示一组默认索引，避免“索引”区域完全空白
    if (majorsArr.length === 0) {
      majorsArr = DEFAULT_MAJORS;
    }
    if (tagsArr.length === 0) {
      tagsArr = DEFAULT_TAGS;
    }

    return { majors: majorsArr, tags: tagsArr };
  }, [profiles]);

  // 过滤人才档案
  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter(u => {
      const text = `${u.nickname} ${u.bio}`.toLowerCase();
      const textOk = !q 
        || text.includes(q) 
        || (u.skills || []).some(t => t.toLowerCase().includes(q))
        || (u.majors || []).some(m => m.toLowerCase().includes(q));
      const majorOk = !filterMajor || (u.majors || []).includes(filterMajor);
      const tagOk = !filterTag || (u.skills || []).includes(filterTag);
      return textOk && majorOk && tagOk;
    });
  }, [profiles, searchQuery, filterMajor, filterTag]);

  const handleProfileClick = (profileId) => {
    navigate(`/profile/${profileId}`);
  };

  const handleIndexClick = (type, value) => {
    if (type === 'major') {
      setFilterMajor(value);
    } else {
      setFilterTag(value);
    }
  };

  return (
    <main className="container">
      <div className="toolbar">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索人才、技能或专业…"
        />
        <div className="filters">
          <select value={filterMajor} onChange={(e) => setFilterMajor(e.target.value)}>
            <option value="">按专业筛选</option>
            {dictionaries.majors.map(major => (
              <option key={major} value={major}>{major}</option>
            ))}
          </select>
          <select value={filterTag} onChange={(e) => setFilterTag(e.target.value)}>
            <option value="">按技能筛选</option>
            {dictionaries.tags.map(tag => (
              <option key={tag} value={tag}>{tag}</option>
            ))}
          </select>
        </div>
      </div>

      <section className="card" id="profilesIndex">
        <h3>索引</h3>
        <div className="meta-row">
          <strong>专业：</strong>
          <span className="badges">
            {dictionaries.majors.map(m => (
              <button
                key={m}
                className="chip"
                onClick={() => handleIndexClick('major', m)}
              >
                {m}
              </button>
            ))}
          </span>
        </div>
        <div className="meta-row">
          <strong>技能：</strong>
          <span className="badges">
            {dictionaries.tags.map(t => (
              <button
                key={t}
                className="chip"
                onClick={() => handleIndexClick('tag', t)}
              >
                {t}
              </button>
            ))}
          </span>
        </div>
      </section>

      {profilesLoading ? (
        <div className="empty">加载中...</div>
      ) : (
        <div className="grid">
          {filteredProfiles.length === 0 ? (
            <div className="empty">暂无人才档案。</div>
          ) : (
            filteredProfiles.map(profile => (
              <ProfileCard
                key={profile.id || profile.user_id}
                profile={profile}
                onClick={() => handleProfileClick(profile.id || profile.user_id)}
              />
            ))
          )}
        </div>
      )}
    </main>
  );
}

function ProfileCard({ profile, onClick }) {
  const majors = profile.majors || [];
  const tags = profile.skills || [];
  
  return (
    <div className="card item profile-card-clickable" onClick={onClick} style={{ cursor: 'pointer' }}>
      <h3>{profile.nickname}</h3>
      <p>{profile.bio || ''}</p>
      {majors.length > 0 && (
        <div className="badges">
          {majors.map(m => (
            <span key={m} className="chip">{m}</span>
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <div className="badges">
          {tags.map(t => (
            <span key={t} className="chip"><span className="dot"></span>{t}</span>
          ))}
        </div>
      )}
      <div style={{ margin: '10px 0 6px', borderTop: '1px solid var(--border)' }} />
      <ReputationPanel profile={profile} compact />
      {profile.contact_info?.note && (
        <div className="meta-row">
          <strong>联系：</strong>
          <ContactWithSafety value={profile.contact_info?.note} type="联系方式" />
        </div>
      )}
    </div>
  );
}

export default Profiles;

