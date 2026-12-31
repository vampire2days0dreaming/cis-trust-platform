import React from 'react';

export default function ContactWithSafety({ value, type = '联系方式' }) {
  if (!value) return null;

  const displayLabel = type;

  return (
    <div className="contact-with-safety">
      <span className="chip">{value}</span>
      <div className="safety-note" style={{ marginTop: 6, color: '#a00', fontSize: '0.85em' }}>
        <strong>安全提醒：</strong>公开{displayLabel}可能带来隐私风险。建议先通过站内私信联系，对方确认后再交换个人联系方式。
      </div>
    </div>
  );
}
