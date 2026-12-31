import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import ReputationPanel from '../components/features/ReputationPanel';
import ContactWithSafety from '../components/ui/ContactWithSafety';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

export default function ProfileDetail() {
  const { id } = useParams();
  const { supabase } = useSupabase();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!supabase || !id) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        // 兼容按 profiles.id 或 user_id 定位（人才市场卡片传的是 id）
        const { data, error: fetchError } = await withRetry(() => withTimeout(
          supabase.from('profiles').select('*').or(`id.eq.${id},user_id.eq.${id}`).maybeSingle(),
          30000,
          '加载人才档案'
        ));
        if (fetchError) throw fetchError;
        if (!cancelled) setProfile(data || null);
      } catch (err) {
        console.error('加载人才档案失败:', err);
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [supabase, id]);

  if (loading) {
    return (
      <main className="container" style={{ padding: '40px 16px', minHeight: '60vh' }}>
        <div className="empty">加载中...</div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="container" style={{ padding: '40px 16px', minHeight: '60vh' }}>
        <div className="empty">未找到该人才档案</div>
        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <Link to="/profiles" className="btn">返回人才市场</Link>
        </div>
      </main>
    );
  }

  const majors = profile.majors || [];
  const skills = profile.skills || [];

  return (
    <main className="container" style={{ maxWidth: '880px', margin: '24px auto', padding: '0 16px' }}>
      <div className="card" style={{ padding: '28px' }}>
        {/* 头部：头像 + 昵称 + 基本资料 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '28px' }}>
          <div style={{
            width: '80px',
            height: '80px',
            borderRadius: '50%',
            background: profile.avatar_url
              ? `url(${profile.avatar_url})`
              : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontWeight: 'bold',
            fontSize: '30px',
            flexShrink: 0
          }}>
            {!profile.avatar_url && (profile.nickname || '用').charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ margin: '0 0 8px', fontSize: '28px' }}>{profile.nickname}</h1>
            <div style={{ color: 'var(--muted)', fontSize: '14px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              {profile.university && <span>🏫 {profile.university}</span>}
              {profile.grade && <span>🎓 {profile.grade}</span>}
              {profile.email && <span>✉️ {profile.email}</span>}
            </div>
          </div>
        </div>

        {profile.bio && (
          <section style={{ marginBottom: '24px' }}>
            <h3 style={{ marginTop: 0 }}>自我介绍</h3>
            <p style={{ lineHeight: 1.7, whiteSpace: 'pre-wrap', margin: 0 }}>{profile.bio}</p>
          </section>
        )}

        <section style={{ marginBottom: '24px' }}>
          <h3 style={{ marginTop: 0 }}>四维声誉</h3>
          <ReputationPanel profile={profile} />
        </section>

        {(majors.length > 0 || skills.length > 0) && (
          <section style={{ marginBottom: '24px' }}>
            {majors.length > 0 && (
              <div className="meta-row" style={{ marginBottom: '10px' }}>
                <strong>专业：</strong>
                <span className="badges">
                  {majors.map((m) => <span key={m} className="chip">{m}</span>)}
                </span>
              </div>
            )}
            {skills.length > 0 && (
              <div className="meta-row">
                <strong>技能：</strong>
                <span className="badges">
                  {skills.map((t) => <span key={t} className="chip"><span className="dot"></span>{t}</span>)}
                </span>
              </div>
            )}
          </section>
        )}

        {profile.contact_info?.note && (
          <section style={{ marginBottom: '24px' }}>
            <h3 style={{ marginTop: 0 }}>联系方式</h3>
            <ContactWithSafety value={profile.contact_info?.note} type="联系方式" />
          </section>
        )}

        <div style={{ marginTop: '24px' }}>
          <Link to="/profiles" className="btn">返回人才市场</Link>
        </div>
      </div>
    </main>
  );
}
