import React from 'react';

/**
 * 四维声誉雷达图：评价信誉 E* / 行为信誉 B* / 稳定性 S* / 成果信誉 O（星数归一化）。
 * 数据来自 profiles 的 rep_eval / rep_behavior / rep_stability / rep_outcome。
 *
 * - compact: 紧凑模式（用于人才档案卡片，小雷达 + 2×2 分数）
 * - 非 compact: 完整大图（用于个人主页声誉页，大雷达 + 分数条）
 */

const AXES = [
  { key: 'eval', short: '评价', label: '评价信誉', color: '#0b84ff' },
  { key: 'behavior', short: '行为', label: '行为信誉', color: '#00c2a8' },
  { key: 'stability', short: '稳定', label: '稳定性', color: '#b07cff' },
  { key: 'outcome', short: '成果', label: '成果信誉', color: '#ffb400' },
];

function toPct(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (Number.isNaN(n)) return null;
  return Math.max(0, Math.min(100, n));
}

function outcomeStars(profile) {
  return Number(profile?.rep_outcome) || 0;
}

function getDims(profile) {
  const stars = outcomeStars(profile);
  return [
    { ...AXES[0], value: toPct(profile?.rep_eval), raw: profile?.rep_eval },
    { ...AXES[1], value: toPct(profile?.rep_behavior), raw: profile?.rep_behavior },
    { ...AXES[2], value: toPct(profile?.rep_stability), raw: profile?.rep_stability },
    { ...AXES[3], value: Math.min(100, stars * 20), raw: stars },
  ];
}

const hasAnyData = (dims) => dims.some((d) => d.value != null);

// 四轴雷达图（上/右/下/左 = 评价/行为/稳定/成果）
function Radar({ dims, size, pad, labelPad, fontSize }) {
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - pad;
  const angles = [-90, 0, 90, 180]; // top, right, bottom, left (deg)

  const point = (i, r) => {
    const rad = (angles[i] * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  };
  const polyPoints = (r) =>
    [0, 1, 2, 3].map((i) => point(i, r).map((n) => n.toFixed(1)).join(',')).join(' ');

  const grid = [0.25, 0.5, 0.75, 1];
  const valPts = dims.map((d, i) => point(i, (R * (d.value == null ? 0 : d.value)) / 100));

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible', flexShrink: 0 }}>
      {grid.map((g) => (
        <polygon key={g} points={polyPoints(R * g)} fill="none" stroke="var(--border)" strokeWidth="1" />
      ))}
      {[0, 1, 2, 3].map((i) => {
        const [x, y] = point(i, R);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border)" strokeWidth="1" />;
      })}
      <polygon
        points={valPts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}
        fill="rgba(11,132,255,0.25)"
        stroke="#0b84ff"
        strokeWidth="2"
      />
      {dims.map((d, i) => {
        const [x, y] = point(i, (R * (d.value == null ? 0 : d.value)) / 100);
        return <circle key={d.key} cx={x} cy={y} r="3" fill={d.color} />;
      })}
      {dims.map((d, i) => {
        const [x, y] = point(i, R + labelPad);
        return (
          <text key={d.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={fontSize} fill="var(--text-secondary)">
            {d.short}
          </text>
        );
      })}
    </svg>
  );
}

export default function ReputationPanel({ profile, compact = false }) {
  const dims = getDims(profile);
  const stars = outcomeStars(profile);

  if (!hasAnyData(dims)) {
    return (
      <div style={{ color: 'var(--text-secondary)', fontSize: '13px', padding: '8px 0' }}>
        暂无声誉数据（完成互评 / 任务 / 日记后自动生成）
      </div>
    );
  }

  if (compact) {
    return (
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
        <Radar dims={dims} size={112} pad={20} labelPad={14} fontSize={11} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', flex: 1, minWidth: '124px' }}>
          {dims.map((d) => (
            <div key={d.key} style={{ fontSize: '12px' }}>
              <div style={{ color: 'var(--text-secondary)' }}>{d.short}</div>
              <div style={{ fontWeight: 700 }}>
                {d.key === 'outcome' ? (
                  <span style={{ color: '#ffb400' }}>★{stars}</span>
                ) : (
                  <span>{d.value == null ? '—' : Math.round(d.value)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: '28px', alignItems: 'center', flexWrap: 'wrap' }}>
      <Radar dims={dims} size={240} pad={30} labelPad={18} fontSize={13} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minWidth: '200px' }}>
        {dims.map((d) => (
          <div key={d.key}>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '2px' }}>{d.label}</div>
            {d.key === 'outcome' ? (
              <div style={{ color: '#ffb400', fontSize: '18px', lineHeight: 1 }}>
                {'★'.repeat(Math.min(stars, 8))}
                {stars > 8 ? '…' : ''}
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginLeft: '6px' }}>{stars} 星</span>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ flex: 1, height: '7px', background: 'var(--bg-secondary)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${d.value == null ? 0 : Math.round(d.value)}%`, height: '100%', background: d.color, borderRadius: '4px' }} />
                </div>
                <strong style={{ width: '34px', textAlign: 'right' }}>{d.value == null ? '—' : Math.round(d.value)}</strong>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
