import React, { useState } from 'react';

/**
 * 项目状态管理组件
 * 用于在项目详情页面中更新项目状态
 */
function ProjectStatusManager({ project, isOwner, onStatusUpdate, supabase, authUser }) {
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState(project?.status || 'recruiting');
  const [maxTeamSize, setMaxTeamSize] = useState(project?.max_team_size || 10);
  const [statusNote, setStatusNote] = useState(project?.status_note || '');
  const [updating, setUpdating] = useState(false);

  const getStatusInfo = (status) => {
    const statusMap = {
      recruiting: { emoji: '🔴', label: '招募中', description: '正在寻找团队成员' },
      recruiting_done: { emoji: '🟡', label: '已满员', description: '团队已满，不再招募' },
      completed: { emoji: '🟢', label: '项目结束', description: '项目完成' },
      archived: { emoji: '⚫', label: '已归档', description: '项目已归档' }
    };
    return statusMap[status] || statusMap['recruiting'];
  };

  const handleStatusUpdate = async () => {
    if (!project || !isOwner) return;
    
    setUpdating(true);
    try {
      const oldStatus = project.status;
      
      // 更新项目状态
      const { error: updateError } = await supabase
        .from('projects')
        .update({
          status: selectedStatus,
          max_team_size: maxTeamSize,
          status_note: statusNote,
          updated_at: new Date().toISOString()
        })
        .eq('id', project.id);

      if (updateError) throw updateError;

      // 记录状态变更历史
      if (oldStatus !== selectedStatus) {
        await supabase
          .from('project_status_history')
          .insert({
            project_id: project.id,
            old_status: oldStatus,
            new_status: selectedStatus,
            changed_by: authUser?.id,
            reason: statusNote
          });
      }

      alert('项目状态已更新！');
      setShowStatusModal(false);
      onStatusUpdate?.();
    } catch (err) {
      console.error('更新状态失败:', err);
      alert('更新失败: ' + err.message);
    } finally {
      setUpdating(false);
    }
  };

  const statusInfo = getStatusInfo(project?.status || 'recruiting');
  const daysSinceUpdate = project?.updated_at
    ? Math.floor((Date.now() - new Date(project.updated_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return (
    <div style={{ marginBottom: '24px' }}>
      {/* 项目状态显示 */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '12px 16px',
        background: `${statusInfo.emoji === '🔴' ? '#ff6b6b' : statusInfo.emoji === '🟡' ? '#ffd93d' : '#6bcf7f'}20`,
        borderRadius: '8px',
        borderLeft: `4px solid ${statusInfo.emoji === '🔴' ? '#ff6b6b' : statusInfo.emoji === '🟡' ? '#ffd93d' : '#6bcf7f'}`
      }}>
        <div>
          <div style={{ fontSize: '0.9em', color: 'var(--muted)' }}>当前项目状态</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <span style={{ fontSize: '1.5em' }}>{statusInfo.emoji}</span>
            <div>
              <div style={{ fontWeight: 'bold' }}>{statusInfo.label}</div>
              <div style={{ fontSize: '0.85em', color: 'var(--muted)' }}>{statusInfo.description}</div>
            </div>
          </div>
          {project?.status_note && (
            <div style={{ fontSize: '0.85em', color: 'var(--muted)', marginTop: '6px', fontStyle: 'italic' }}>
              💬 {project.status_note}
            </div>
          )}
          <div style={{ fontSize: '0.8em', color: 'var(--muted)', marginTop: '4px' }}>
            📅 最后更新：{daysSinceUpdate} 天前
          </div>
        </div>
        {isOwner && (
          <button
            className="primary"
            onClick={() => setShowStatusModal(true)}
            style={{ whiteSpace: 'nowrap' }}
          >
            更新状态
          </button>
        )}
      </div>

      {/* 长期未更新警告 */}
      {daysSinceUpdate > 90 && (
        <div style={{
          marginTop: '12px',
          padding: '12px 16px',
          background: '#ff6b6b20',
          borderRadius: '8px',
          borderLeft: '4px solid #ff6b6b',
          color: '#ff6b6b'
        }}>
          <div style={{ fontWeight: 'bold' }}>⚠️ 项目长期未更新</div>
          <div style={{ fontSize: '0.9em', marginTop: '4px' }}>
            您的项目已 {daysSinceUpdate} 天未更新。为了让感兴趣的伙伴及时了解项目进展，建议您定期更新项目状态或关键信息。
          </div>
          {isOwner && (
            <button
              className="ghost"
              onClick={() => setShowStatusModal(true)}
              style={{ marginTop: '8px' }}
            >
              立即更新
            </button>
          )}
        </div>
      )}

      {/* 状态更新模态框 */}
      {showStatusModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000
        }}>
          <div className="card" style={{ maxWidth: '500px', width: '90%', padding: '24px' }}>
            <h3>更新项目状态</h3>
            
            <label style={{ marginTop: '16px' }}>
              <strong>项目状态</strong>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="recruiting">🔴 招募中 - 正在寻找团队成员</option>
                <option value="recruiting_done">🟡 已满员 - 团队已满，不再招募</option>
                <option value="completed">🟢 项目结束 - 项目完成</option>
              </select>
            </label>

            <label>
              <strong>目标团队规模</strong>
              <input
                type="number"
                min="1"
                max="100"
                value={maxTeamSize}
                onChange={(e) => setMaxTeamSize(parseInt(e.target.value) || 1)}
              />
              <div style={{ fontSize: '0.9em', color: 'var(--muted)', marginTop: '4px' }}>
                当前团队人数：{project?.team_size || 0}
              </div>
            </label>

            <label>
              <strong>状态说明（可选）</strong>
              <textarea
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="例如：还需要前端工程师和产品设计师 / 即将启动融资 / 已获得天使轮融资等"
                rows="3"
              />
              <div style={{ fontSize: '0.9em', color: 'var(--muted)', marginTop: '4px' }}>
                这个说明会显示在项目列表和项目详情中，帮助伙伴们更好地了解项目现状
              </div>
            </label>

            <div style={{ marginTop: '20px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                className="ghost"
                onClick={() => setShowStatusModal(false)}
                disabled={updating}
              >
                取消
              </button>
              <button
                className="primary"
                onClick={handleStatusUpdate}
                disabled={updating}
              >
                {updating ? '更新中...' : '确认更新'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProjectStatusManager;
