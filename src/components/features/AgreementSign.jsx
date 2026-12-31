import React, { useState } from 'react';
import { withTimeout } from '../../utils/withTimeout';
import { withRetry } from '../../utils/withRetry';

// 三类强制协议（占位文本，可后续替换为正式版本）
const BASE_AGREEMENTS = [
  {
    key: 'confidentiality',
    title: '保密协议',
    text: '本人承诺对项目未公开信息（技术方案、商业计划、数据等）严格保密，不向项目团队以外泄露；违反者承担相应责任。'
  },
  {
    key: 'originality',
    title: '原创承诺',
    text: '本人承诺提交的成果为原创，不侵犯他人知识产权；如发现侵权，承担相应后果并配合平台处理。'
  },
  {
    key: 'collaboration',
    title: '协作协议（成果归属）',
    text: '本人同意项目成果默认按成员贡献共同所有；知识产权归属及收益分配以项目发起人发布的分配方案为准。'
  }
];

/**
 * 项目协议签署组件。发起/加入项目时强制签署。
 * 若项目涉及奖金，额外签署「奖金分配合同」。
 */
export default function AgreementSign({ project, supabase, authUser, onSigned }) {
  const hasPrize = !!project?.has_prize;
  const agreements = hasPrize
    ? [...BASE_AGREEMENTS, { key: 'prize', title: '奖金分配合同', text: project.prize_allocation || '（发起人未填写具体分配方案）' }]
    : BASE_AGREEMENTS;

  const [checked, setChecked] = useState({
    confidentiality: false,
    originality: false,
    collaboration: false,
    prize: false
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const allChecked = agreements.every((a) => checked[a.key]);

  const handleSign = async () => {
    if (!allChecked) return;
    setSubmitting(true);
    setError('');
    try {
      const { error: insertError } = await withRetry(() => withTimeout(
        supabase.from('project_agreements').insert({
          project_id: project.id,
          user_id: authUser.id,
          agreement_version: 'v1'
        }),
        30000,
        '签署协议'
      ));
      if (insertError) throw insertError;

      if (hasPrize) {
        const { error: prizeError } = await withRetry(() => withTimeout(
          supabase.from('prize_signatures').insert({
            project_id: project.id,
            user_id: authUser.id
          }),
          30000,
          '签署奖金合同'
        ));
        if (prizeError) throw prizeError;
      }

      onSigned?.();
    } catch (err) {
      setError('签署失败: ' + (err.message || '请重试'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card" style={{ padding: 20 }}>
      <h3 style={{ marginTop: 0 }}>请先签署项目协议</h3>
      <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 16 }}>
        参与项目前须签署以下{hasPrize ? '四' : '三'}类强制协议，签署后才可使用项目协作功能。
      </p>
      {agreements.map((a) => (
        <div key={a.key} style={{ marginBottom: 12, padding: 12, background: 'var(--bg-secondary)', borderRadius: 6 }}>
          <label style={{ fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
            <input
              type="checkbox"
              checked={checked[a.key]}
              onChange={(e) => setChecked({ ...checked, [a.key]: e.target.checked })}
              style={{ marginTop: 2 }}
            />
            <span>{a.title}</span>
          </label>
          <p style={{ margin: '6px 0 0 22px', fontSize: 13, color: 'var(--text-secondary)' }}>{a.text}</p>
        </div>
      ))}
      {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
      <button className="primary" disabled={!allChecked || submitting} onClick={handleSign}>
        {submitting ? '签署中...' : '我已阅读并同意签署'}
      </button>
    </div>
  );
}
