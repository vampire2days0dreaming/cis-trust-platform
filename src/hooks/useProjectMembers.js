import { useState, useEffect } from 'react';
import { useSupabase } from './useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

// 自定义 Hook：管理项目成员
export function useProjectMembers(projectId) {
  const { supabase, authUser } = useSupabase();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // 登录态未就位时保持 loading=true，避免闪现「暂无成员」；authUser 就位后自动重取
    if (!authUser) {
      setMembers([]);
      return;
    }
    if (!supabase || !projectId) {
      setLoading(false);
      return;
    }
    loadMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, projectId, authUser]);

  const loadMembers = async () => {
    if (!supabase || !authUser || !projectId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      // 获取成员列表，并关联用户信息
      const { data, error: fetchError } = await withRetry(() => withTimeout(
        supabase.from('project_members').select('*').eq('project_id', projectId).order('joined_at', { ascending: true }),
        30000,
        '加载成员'
      ));

      if (fetchError) throw fetchError;

      // 获取用户详细信息（通过 profiles 表）
      const memberData = await Promise.all(
        (data || []).map(async (member) => {
          // 获取用户档案信息
          const { data: profile } = await withRetry(() => withTimeout(
            supabase.from('profiles').select('nickname, email').eq('user_id', member.user_id).single(),
            30000,
            '加载成员档案'
          ));

          return {
            ...member,
            userName: profile?.nickname || '未命名用户',
            userEmail: profile?.email || ''
          };
        })
      );

      setMembers(memberData);
      setError(null);
    } catch (err) {
      console.error('加载成员失败:', err);
      setError(err.message);
      setMembers([]);
    } finally {
      setLoading(false);
    }
  };

  // 添加成员
  const addMember = async (userId, role = 'member') => {
    if (!supabase || !authUser || !projectId) {
      throw new Error('请先登录或选择项目');
    }

    try {
      const { data, error: insertError } = await withRetry(() => withTimeout(
        supabase
          .from('project_members')
          .insert({
            project_id: projectId,
            user_id: userId,
            role
          })
          .select()
          .single(),
        30000,
        '添加成员'
      ));

      if (insertError) throw insertError;

      // 获取用户信息
      const { data: profile } = await withRetry(() => withTimeout(
        supabase.from('profiles').select('nickname, email').eq('user_id', userId).single(),
        30000,
        '加载成员档案'
      ));

      const newMember = {
        ...data,
        userName: profile?.nickname || '未命名用户',
        userEmail: profile?.email || ''
      };

      setMembers([...members, newMember]);
      return data;
    } catch (err) {
      console.error('添加成员失败:', err);
      throw err;
    }
  };

  // 更新成员角色
  const updateMemberRole = async (memberId, newRole) => {
    if (!supabase || !authUser) {
      throw new Error('请先登录');
    }

    try {
      const { data, error: updateError } = await withRetry(() => withTimeout(
        supabase.from('project_members').update({ role: newRole }).eq('id', memberId).select().single(),
        30000,
        '更新成员角色'
      ));

      if (updateError) throw updateError;
      setMembers(members.map(m => m.id === memberId ? { ...m, ...data } : m));
      return data;
    } catch (err) {
      console.error('更新成员角色失败:', err);
      throw err;
    }
  };

  // 移除成员
  const removeMember = async (memberId) => {
    if (!supabase || !authUser) {
      throw new Error('请先登录');
    }

    try {
      const { error: deleteError } = await withRetry(() => withTimeout(
        supabase.from('project_members').delete().eq('id', memberId),
        30000,
        '移除成员'
      ));

      if (deleteError) throw deleteError;
      setMembers(members.filter(m => m.id !== memberId));
    } catch (err) {
      console.error('移除成员失败:', err);
      throw err;
    }
  };

  // 检查当前用户是否是项目成员
  const isMember = () => {
    if (!authUser) return false;
    return members.some(m => m.user_id === authUser.id);
  };

  // 检查当前用户是否是项目管理员或所有者
  const isAdmin = () => {
    if (!authUser) return false;
    const member = members.find(m => m.user_id === authUser.id);
    return member && (member.role === 'owner' || member.role === 'admin');
  };

  // 获取当前用户的角色
  const getCurrentUserRole = () => {
    if (!authUser) return null;
    const member = members.find(m => m.user_id === authUser.id);
    return member?.role || null;
  };

  return {
    members,
    loading,
    error,
    addMember,
    updateMemberRole,
    removeMember,
    isMember,
    isAdmin,
    getCurrentUserRole,
    refresh: loadMembers
  };
}
