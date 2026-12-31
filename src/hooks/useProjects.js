import { useState, useEffect } from 'react';
import { useSupabase } from './useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

// 自定义 Hook：管理项目数据（从 Supabase 数据库）
export function useProjects() {
  const { supabase, authUser } = useSupabase();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 从数据库加载项目
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    fetchProjects();
  }, [supabase]);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const { data, error: fetchError } = await withRetry(() => withTimeout(
        supabase
          .from('projects')
          .select('*')
          .order('created_at', { ascending: false }),
        30000,
        '加载项目'
      ));

      if (fetchError) throw fetchError;

      const projectList = data || [];
      // 批量查负责人「评价信誉」（rep_eval），用于项目卡片「信誉」；失败不影响项目列表
      const ownerIds = [...new Set(projectList.map(p => p.owner_id))];
      const ownerRepMap = {};
      if (ownerIds.length > 0) {
        try {
          const { data: profs } = await withRetry(() => withTimeout(
            supabase.from('profiles').select('user_id, rep_eval').in('user_id', ownerIds),
            30000,
            '加载负责人信誉'
          ));
          (profs || []).forEach(p => { ownerRepMap[p.user_id] = p.rep_eval; });
        } catch (e) {
          console.warn('加载负责人信誉失败（不影响项目列表）:', e?.message || e);
        }
      }

      setProjects(projectList.map(p => ({ ...p, owner_rep: ownerRepMap[p.owner_id] ?? null })));
      setError(null);
    } catch (err) {
      console.error('加载项目失败:', err);
      setError(err.message);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  // helper: 当 authUser 尚未存在时尝试从 supabase 客户端获取
  const getCurrentUser = async () => {
    if (authUser) return authUser;
    if (!supabase) return null;

    try {
      const {
        data: { user }
      } = await supabase.auth.getUser();

      if (user) {
        // 仅在本 hook 内部使用，不尝试同步回 useSupabase 状态
        return {
          id: user.id,
          email: user.email,
          name:
            user.user_metadata?.name ||
            user.email?.split('@')[0] ||
            '用户'
        };
      }
    } catch (e) {
      console.warn('从 Supabase 获取用户信息失败:', e);
    }

    return null;
  };

  // 创建新项目
  const createProject = async (projectData) => {
    if (!supabase) {
      throw new Error('Supabase 尚未初始化，请稍候再试');
    }

    const user = await getCurrentUser();
    if (!user) {
      throw new Error('请先登录');
    }

    try {
      const { data, error: insertError } = await withRetry(() => withTimeout(
        supabase
          .from('projects')
          .insert({
            owner_id: user.id,
            title: projectData.title,
            public_description: null,
            private_brief: projectData.privateBrief || null,
            required_majors: projectData.majors || [],
            required_skills: projectData.requiredTags || [],
            required_roles: projectData.roles || [],
            goal: projectData.goal || 'project',
            contact_info: projectData.contact ? { note: projectData.contact } : null,
            status: projectData.status || 'recruiting',
            team_size: 1, // 新建项目初始只有发起人
            max_team_size: projectData.max_team_size
              ? parseInt(projectData.max_team_size, 10)
              : null,
            has_prize: !!projectData.hasPrize,
            prize_allocation: projectData.prizeAllocation || null
          })
          .select()
          .single(),
        30000,
        '发布项目'
      ));

      if (insertError) throw insertError;
      
      setProjects([data, ...projects]);
      return data;
    } catch (err) {
      console.error('创建项目失败:', err);
      throw err;
    }
  };

  // 更新项目
  const updateProject = async (projectId, updates) => {
    if (!supabase) {
      throw new Error('Supabase 尚未初始化，请稍候再试');
    }

    const user = await getCurrentUser();
    if (!user) {
      throw new Error('请先登录');
    }

    try {
      const { data, error: updateError } = await withRetry(() => withTimeout(
        supabase
          .from('projects')
          .update({
            ...updates,
            updated_at: new Date().toISOString()
          })
          .eq('id', projectId)
          .eq('owner_id', user.id) // 确保只能更新自己的项目
          .select()
          .single(),
        30000,
        '更新项目'
      ));

      if (updateError) throw updateError;

      setProjects(projects.map(p => p.id === projectId ? data : p));
      return data;
    } catch (err) {
      console.error('更新项目失败:', err);
      throw err;
    }
  };

  // 删除项目
  const deleteProject = async (projectId) => {
    if (!supabase) {
      throw new Error('Supabase 尚未初始化，请稍候再试');
    }

    const user = await getCurrentUser();
    if (!user) {
      throw new Error('请先登录');
    }

    try {
      const { error: deleteError } = await withRetry(() => withTimeout(
        supabase
          .from('projects')
          .delete()
          .eq('id', projectId)
          .eq('owner_id', user.id),
        30000,
        '删除项目'
      ));

      if (deleteError) throw deleteError;

      setProjects(projects.filter(p => p.id !== projectId));
    } catch (err) {
      console.error('删除项目失败:', err);
      throw err;
    }
  };

  // 获取用户自己的项目
  const getMyProjects = () => {
    if (!authUser) return [];
    return projects.filter(p => p.owner_id === authUser.id);
  };

  return {
    projects,
    loading,
    error,
    createProject,
    updateProject,
    deleteProject,
    getMyProjects,
    refresh: fetchProjects
  };
}


