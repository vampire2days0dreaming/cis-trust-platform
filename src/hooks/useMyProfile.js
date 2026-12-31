import { useState, useEffect } from 'react';
import { useSupabase } from './useSupabase';
import { withTimeout } from '../utils/withTimeout';
import { withRetry } from '../utils/withRetry';

// 自定义 Hook：管理当前用户的档案（从 Supabase 数据库）
export function useMyProfile() {
  const { supabase, authUser } = useSupabase();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 从数据库加载当前用户的档案
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    if (!authUser) {
      // 登录态未就位时保持 loading=true，避免闪现空表单
      setProfile(null);
      return;
    }
    loadProfile();
  }, [supabase, authUser]);

  const loadProfile = async () => {
    if (!authUser) return;

    setLoading(true);

    if (!supabase) {
      setLoading(false);
      return;
    }

    try {
      const { data, error: fetchError } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .select('*')
          .eq('user_id', authUser.id)
          .single(),
        30000,
        '加载档案'
      ));

      if (fetchError && fetchError.code !== 'PGRST116') throw fetchError; // PGRST116 = not found

      setProfile(data || null);
      setError(null);
    } catch (err) {
      console.error('加载档案失败:', err);
      setError(err.message);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  };

  // 保存或更新档案
  const saveProfile = async (profileData) => {
    if (!authUser) {
      throw new Error('请先登录');
    }

    const contactInfo = {};
    if (profileData.contact) contactInfo.note = profileData.contact;
    if (Array.isArray(profileData.achievements) && profileData.achievements.length > 0) {
      contactInfo.achievements = profileData.achievements;
    }

    // 隐私设置：默认公开（内测阶段合理默认值），已存在的值保持不变
    const existingPrivacy = profile?.privacy_settings || {};
    const privacy_settings = {
      ...existingPrivacy,
      profile_visibility: existingPrivacy.profile_visibility || 'public'
    };

    const profileDataToSave = {
      user_id: authUser.id,
      email: authUser.email,
      nickname: profileData.name,
      avatar_url: profileData.photo || null,
      majors: profileData.majors || [],
      skills: profileData.tags || [],
      grade: profileData.grade || null,
      bio: profileData.bio || null,
      contact_info: Object.keys(contactInfo).length ? contactInfo : null,
      privacy_settings
    };

    if (!supabase) {
      throw new Error('Supabase 尚未初始化，请稍候再试');
    }

    try {
      // 首先更新档案到 profiles 表
      const { data, error: upsertError } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .upsert(profileDataToSave, {
            onConflict: 'user_id'
          })
          .select()
          .single(),
        30000,
        '保存档案'
      ));

      if (upsertError) throw upsertError;

      // 然后更新用户元数据，确保认证状态同步
      const { error: updateUserError } = await supabase.auth.updateUser({
        data: {
          name: profileData.name,
          photo: profileData.photo
        }
      });

      if (updateUserError) {
        console.warn('更新用户元数据失败:', updateUserError);
        // 即使更新用户元数据失败，也继续返回档案数据
      }

      setProfile(data);
      return data;
    } catch (err) {
      console.error('保存档案失败:', err);
      throw err;
    }
  };

  // 删除档案
  const deleteProfile = async () => {
    if (!authUser) {
      throw new Error('请先登录');
    }

    if (!supabase) {
      throw new Error('Supabase 尚未初始化，请稍候再试');
    }

    try {
      const { error: deleteError } = await withRetry(() => withTimeout(
        supabase
          .from('profiles')
          .delete()
          .eq('user_id', authUser.id),
        30000,
        '删除档案'
      ));

      if (deleteError) throw deleteError;
      setProfile(null);
    } catch (err) {
      console.error('删除档案失败:', err);
      throw err;
    }
  };

  return {
    profile,
    loading,
    error,
    saveProfile,
    deleteProfile,
    refresh: loadProfile
  };
}


