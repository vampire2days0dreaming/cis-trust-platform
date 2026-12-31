/**
 * 项目状态管理工具函数
 * 用于处理项目的自动归档、提醒等操作
 * 
 * 这些函数通常在后端或定时任务中调用
 */

/**
 * 获取需要提醒的项目列表
 * - 项目状态为"招募中"或"已满员"
 * - 90天以上未更新
 * - 上次提醒30天以上或从未提醒
 */
export async function getProjectsNeedingReminder(supabase) {
  try {
    const { data, error } = await supabase.rpc('get_projects_needing_reminder');
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('获取需要提醒的项目失败:', err);
    return [];
  }
}

/**
 * 自动归档长期未更新的项目
 * - 项目状态为"招募中"、"已满员"或"完成"
 * - 180天以上未更新
 */
export async function archiveInactiveProjects(supabase) {
  try {
    const { data, error } = await supabase.rpc('archive_inactive_projects');
    if (error) throw error;
    return data?.[0]?.archived_count || 0;
  } catch (err) {
    console.error('自动归档项目失败:', err);
    return 0;
  }
}

/**
 * 发送提醒通知给项目负责人
 * （需要集成通知系统，如邮件、站内消息等）
 */
export async function sendProjectReminders(supabase, projectsNeedingReminder) {
  const reminders = [];
  
  for (const project of projectsNeedingReminder) {
    try {
      // 这里可以集成邮件、站内消息等通知系统
      // 示例：发送邮件通知
      reminders.push({
        projectId: project.project_id,
        ownerId: project.owner_id,
        title: project.title,
        daysInactive: project.days_inactive,
        message: `您的项目 "${project.title}" 已 ${project.days_inactive} 天未更新，建议更新项目进展以吸引更多伙伴。`
      });

      // 更新最后提醒时间
      await supabase
        .from('projects')
        .update({ last_reminder_sent_at: new Date().toISOString() })
        .eq('id', project.project_id);
    } catch (err) {
      console.error(`为项目 ${project.project_id} 发送提醒失败:`, err);
    }
  }

  return reminders;
}

/**
 * 获取项目状态统计信息
 */
export async function getProjectStatusStats(supabase) {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('status', { count: 'exact' });
    
    if (error) throw error;

    const stats = {
      recruiting: 0,
      recruiting_done: 0,
      completed: 0,
      archived: 0,
      total: data?.length || 0
    };

    data?.forEach(p => {
      if (p.status in stats) {
        stats[p.status]++;
      }
    });

    return stats;
  } catch (err) {
    console.error('获取项目统计信息失败:', err);
    return { recruiting: 0, recruiting_done: 0, completed: 0, archived: 0, total: 0 };
  }
}

/**
 * 获取项目状态变更历史
 */
export async function getProjectStatusHistory(supabase, projectId) {
  try {
    const { data, error } = await supabase
      .from('project_status_history')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('获取项目状态历史失败:', err);
    return [];
  }
}

/**
 * 手动更新项目的 updated_at 字段（用于更新最后修改时间）
 */
export async function refreshProjectUpdateTime(supabase, projectId) {
  try {
    const { error } = await supabase
      .from('projects')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', projectId);
    
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('更新项目修改时间失败:', err);
    return false;
  }
}

/**
 * 获取在招项目总数
 */
export async function getActiveRecruitingCount(supabase) {
  try {
    const { count, error } = await supabase
      .from('projects')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'recruiting');
    
    if (error) throw error;
    return count || 0;
  } catch (err) {
    console.error('获取在招项目总数失败:', err);
    return 0;
  }
}

/**
 * 检查项目是否需要自动归档
 */
export function shouldArchiveProject(project) {
  if (!project || project.archived_at) return false;
  
  if (!['recruiting', 'recruiting_done', 'completed'].includes(project.status)) {
    return false;
  }

  const daysSinceUpdate = Math.floor(
    (Date.now() - new Date(project.updated_at).getTime()) / (1000 * 60 * 60 * 24)
  );

  return daysSinceUpdate > 180;
}

/**
 * 检查项目是否需要提醒
 */
export function shouldRemindProject(project) {
  if (!['recruiting', 'recruiting_done'].includes(project.status)) {
    return false;
  }

  const daysSinceUpdate = Math.floor(
    (Date.now() - new Date(project.updated_at).getTime()) / (1000 * 60 * 60 * 24)
  );

  if (daysSinceUpdate <= 90) return false;

  // 如果从未提醒过，返回true
  if (!project.last_reminder_sent_at) return true;

  // 检查距离上次提醒是否超过30天
  const daysSinceReminder = Math.floor(
    (Date.now() - new Date(project.last_reminder_sent_at).getTime()) / (1000 * 60 * 60 * 24)
  );

  return daysSinceReminder > 30;
}

export default {
  getProjectsNeedingReminder,
  archiveInactiveProjects,
  sendProjectReminders,
  getProjectStatusStats,
  getProjectStatusHistory,
  refreshProjectUpdateTime,
  getActiveRecruitingCount,
  shouldArchiveProject,
  shouldRemindProject
};
