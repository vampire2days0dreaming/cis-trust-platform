import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

function Appeal() {
  const navigate = useNavigate();
  const { authUser, supabase } = useSupabase();
  const [formData, setFormData] = useState({
    email: '',
    type: '',
    subject: '',
    content: ''
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authUser?.email) {
      setFormData(prev => ({ ...prev, email: authUser.email }));
    }
  }, [authUser]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // 必须登录后才能提交申诉（appeals 表 RLS：user_id = auth.uid()）
    if (!authUser || !supabase) {
      setError('请先登录后再提交申诉');
      return;
    }

    setSubmitting(true);

    // 验证
    if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      setError('请输入正确的邮箱格式');
      setSubmitting(false);
      return;
    }

    if (!formData.type) {
      setError('请选择上诉类型');
      setSubmitting(false);
      return;
    }

    if (!formData.subject.trim()) {
      setError('请填写主题');
      setSubmitting(false);
      return;
    }

    if (!formData.content.trim() || formData.content.trim().length < 10) {
      setError('请详细描述您的问题，至少10个字符');
      setSubmitting(false);
      return;
    }

    // 写入数据库 appeals 表（登录制：user_id = 当前用户）
    const { error: insertError } = await withRetry(() => withTimeout(
      supabase
        .from('appeals')
        .insert({
          user_id: authUser.id,
          email: formData.email,
          type: formData.type,
          subject: formData.subject,
          content: formData.content,
          status: 'pending'
        }),
      30000,
      '提交上诉'
    ));

    if (insertError) {
      setError('提交失败：' + insertError.message);
      setSubmitting(false);
      return;
    }

    alert('上诉信件已成功投递！我们会尽快处理您的申诉。');

    // 清空表单
    setFormData({
      email: authUser?.email || '',
      type: '',
      subject: '',
      content: ''
    });
    
    setSubmitting(false);
    navigate(-1);
  };

  const today = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <main className="container" style={{ maxWidth: '800px', margin: '40px auto', padding: '0 20px' }}>
      <div className="card">
        <h2 style={{ marginBottom: '24px' }}>📮 提交上诉信件</h2>
        <p style={{ color: 'var(--muted)', marginBottom: '30px' }}>
          如果您对审核结果有异议，或对平台有任何建议，请通过此通道提交。我们会认真处理每一封来信。
        </p>

        {error && (
          <div style={{
            color: 'var(--bad)',
            margin: '20px 0',
            padding: '12px',
            background: 'rgba(255, 107, 107, 0.1)',
            borderRadius: '4px'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ marginTop: '30px' }}>
          <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600' }}>
            您的邮箱 <span style={{ color: 'var(--bad)' }}>*</span>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="your@example.com"
              required
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '8px',
                border: '1px solid var(--border)',
                borderRadius: '6px',
                background: '#0f1322',
                color: 'var(--text)'
              }}
            />
          </label>

          <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600' }}>
            上诉类型 <span style={{ color: 'var(--bad)' }}>*</span>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value })}
              required
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '8px',
                border: '1px solid var(--border)',
                borderRadius: '6px',
                background: '#0f1322',
                color: 'var(--text)'
              }}
            >
              <option value="">请选择上诉类型</option>
              <option value="account_review">账号审核申诉</option>
              <option value="content_report">内容举报</option>
              <option value="user_complaint">用户投诉</option>
              <option value="suggestion">建议反馈</option>
              <option value="other">其他</option>
            </select>
          </label>

          <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600' }}>
            主题 <span style={{ color: 'var(--bad)' }}>*</span>
            <input
              type="text"
              value={formData.subject}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              placeholder="请简要描述您的问题"
              required
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '8px',
                border: '1px solid var(--border)',
                borderRadius: '6px',
                background: '#0f1322',
                color: 'var(--text)'
              }}
            />
          </label>

          <div style={{
            background: '#fff',
            border: '1px solid #e0e0e0',
            borderRadius: '8px',
            padding: '60px 80px',
            margin: '30px 0',
            position: 'relative',
            minHeight: '400px',
            color: '#333'
          }}>
            <div style={{
              position: 'absolute',
              top: '40px',
              right: '40px',
              width: '80px',
              height: '80px',
              border: '3px dashed #999',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#999',
              fontSize: '0.8rem',
              textAlign: 'center',
              background: 'rgba(255,255,255,0.8)'
            }}>
              邮<br/>戳
            </div>

            <div style={{ textAlign: 'right', marginBottom: '40px', paddingBottom: '20px', borderBottom: '2px solid #e0e0e0' }}>
              <div style={{ color: '#666', fontSize: '0.9rem' }}>{today}</div>
            </div>

            <div style={{ margin: '30px 0 20px 0', fontSize: '1.1rem' }}>
              尊敬的管理员：
            </div>

            <div style={{ marginBottom: '30px' }}>
              <textarea
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                placeholder="请在此处详细描述您的问题、申诉理由或建议..."
                required
                rows="10"
                style={{
                  width: '100%',
                  border: 'none',
                  outline: 'none',
                  fontFamily: 'inherit',
                  fontSize: '1rem',
                  lineHeight: '1.8',
                  color: '#333',
                  resize: 'vertical',
                  background: 'transparent',
                  minHeight: '200px'
                }}
              />
            </div>

            <div style={{ marginTop: '60px', textAlign: 'right' }}>
              <div style={{
                marginTop: '60px',
                borderTop: '1px solid #333',
                display: 'inline-block',
                minWidth: '200px',
                paddingTop: '10px'
              }}>
                此致<br/>敬礼
              </div>
            </div>
          </div>

          <div style={{ marginTop: '40px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="ghost"
            >
              取消
            </button>
            <button
              type="submit"
              className="primary"
              disabled={submitting}
            >
              {submitting ? '提交中...' : '📮 投递信件'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default Appeal;




