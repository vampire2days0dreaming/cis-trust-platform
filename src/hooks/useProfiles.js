import { useState, useEffect } from 'react';
import { useSupabase } from './useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

// 自定义 Hook：管理人才档案数据（从 Supabase 数据库）
export function useProfiles() {
  const { supabase } = useSupabase();
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 从数据库加载档案
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    loadProfiles();
  }, [supabase]);

  const loadProfiles = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const { data, error: fetchError } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false }),
        30000,
        '加载档案'
      ));

      if (fetchError) throw fetchError;
      setProfiles(data || []);
      setError(null);
    } catch (err) {
      console.error('加载档案失败:', err);
      setError(err.message);
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  };

  // 创建或更新档案
  const upsertProfile = async (profileData) => {
    if (!supabase || !profileData.user_id) {
      throw new Error('请先登录');
    }

    try {
      const { data, error: upsertError } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .upsert(profileData, {
            onConflict: 'user_id'
          })
          .select()
          .single(),
        30000,
        '保存档案'
      ));

      if (upsertError) throw upsertError;

      // 更新本地状态
      const existingIndex = profiles.findIndex(p => p.user_id === profileData.user_id);
      if (existingIndex >= 0) {
        setProfiles(profiles.map((p, i) => i === existingIndex ? data : p));
      } else {
        setProfiles([data, ...profiles]);
      }

      return data;
    } catch (err) {
      console.error('保存档案失败:', err);
      throw err;
    }
  };


  // 删除档案
  const deleteProfile = async (userId) => {
    if (!supabase) {
      throw new Error('请先登录');
    }

    try {
      const { error: deleteError } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .delete()
          .eq('user_id', userId),
        30000,
        '删除档案'
      ));

      if (deleteError) throw deleteError;

      setProfiles(profiles.filter(p => p.user_id !== userId));
    } catch (err) {
      console.error('删除档案失败:', err);
      throw err;
    }
  };

  return {
    profiles,
    loading,
    error,
    upsertProfile,
    deleteProfile,
    refresh: loadProfiles
  };
}

