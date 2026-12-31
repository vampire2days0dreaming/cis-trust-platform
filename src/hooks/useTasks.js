import { useState, useEffect } from 'react';
import { useSupabase } from './useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

// 自定义 Hook：管理任务数据
export function useTasks(projectId) {
  const { supabase, authUser } = useSupabase();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // 登录态未就位时保持 loading=true，避免闪现「暂无任务」；authUser 就位后自动重取
    if (!authUser) {
      setTasks([]);
      return;
    }
    if (!supabase || !projectId) {
      setLoading(false);
      return;
    }
    loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, projectId, authUser]);

  const loadTasks = async () => {
    if (!supabase || !authUser || !projectId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const { data, error: fetchError } = await withRetry(() => withTimeout(
        supabase.from('tasks').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
        30000,
        '加载任务'
      ));

      if (fetchError) throw fetchError;
      setTasks(data || []);
      setError(null);
    } catch (err) {
      console.error('加载任务失败:', err);
      setError(err.message);
      setTasks([]);
    } finally {
      setLoading(false);
    }
  };

  // 创建任务
  const createTask = async (taskData) => {
    if (!supabase || !authUser || !projectId) {
      throw new Error('请先登录或选择项目');
    }

    try {
      const { data, error: insertError } = await withRetry(() => withTimeout(
        supabase
          .from('tasks')
          .insert({
            project_id: projectId,
            creator_id: authUser.id,
            assignee_id: taskData.assigneeId || null,
            title: taskData.title,
            description: taskData.description || null,
            status: taskData.status || 'todo',
            priority: taskData.priority || 'medium',
            due_date: taskData.dueDate || null
          })
          .select()
          .single(),
        30000,
        '创建任务'
      ));

      if (insertError) throw insertError;
      setTasks([data, ...tasks]);
      return data;
    } catch (err) {
      console.error('创建任务失败:', err);
      throw err;
    }
  };

  // 更新任务
  const updateTask = async (taskId, updates) => {
    if (!supabase || !authUser) {
      throw new Error('请先登录');
    }

    try {
      const updateData = {
        ...updates,
        updated_at: new Date().toISOString()
      };

      // 如果状态变为 completed，记录完成时间
      if (updates.status === 'completed' && !updates.completed_at) {
        updateData.completed_at = new Date().toISOString();
      }
      // 如果状态从 completed 变为其他，清除完成时间
      if (updates.status && updates.status !== 'completed') {
        updateData.completed_at = null;
      }

      const { data, error: updateError } = await withRetry(() => withTimeout(
        supabase.from('tasks').update(updateData).eq('id', taskId).select().single(),
        30000,
        '更新任务'
      ));

      if (updateError) throw updateError;
      setTasks(tasks.map(t => t.id === taskId ? data : t));
      return data;
    } catch (err) {
      console.error('更新任务失败:', err);
      throw err;
    }
  };

  // 删除任务
  const deleteTask = async (taskId) => {
    if (!supabase || !authUser) {
      throw new Error('请先登录');
    }

    try {
      const { error: deleteError } = await withRetry(() => withTimeout(
        supabase.from('tasks').delete().eq('id', taskId),
        30000,
        '删除任务'
      ));

      if (deleteError) throw deleteError;
      setTasks(tasks.filter(t => t.id !== taskId));
    } catch (err) {
      console.error('删除任务失败:', err);
      throw err;
    }
  };

  // 获取任务统计
  const getTaskStats = () => {
    const total = tasks.length;
    const pending = tasks.filter(t => t.status === 'todo').length;
    const inProgress = tasks.filter(t => t.status === 'in_progress').length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const cancelled = tasks.filter(t => t.status === 'cancelled').length;
    const progress = total > 0 ? (completed / total) * 100 : 0;

    return {
      total,
      pending,
      inProgress,
      completed,
      cancelled,
      progress: Math.round(progress)
    };
  };

  return {
    tasks,
    loading,
    error,
    createTask,
    updateTask,
    deleteTask,
    getTaskStats,
    refresh: loadTasks
  };
}
