import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import configuredSupabase from '../config/supabase-config';
import { withTimeout } from '../utils/withTimeout';

// 全局唯一的 Supabase 客户端 + 认证状态（只 getSession 一次，避免多实例错峰导致闪现）
const SupabaseContext = createContext(null);

export function SupabaseProvider({ children }) {
  const [supabase, setSupabase] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  // loading：Supabase 客户端是否就绪（同步、很快）
  const [loading, setLoading] = useState(true);
  // authLoading：登录态是否已确定（getSession() 返回后才为 false）
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let authSubscription = null;

    const client = configuredSupabase || (typeof window !== 'undefined' ? window.supabaseClient : null);
    if (!client) {
      setLoading(false);
      setAuthLoading(false);
      return;
    }
    setSupabase(client);
    // 客户端同步可用：立即让页面渲染（loading=false），但 authLoading 仍为 true
    setLoading(false);

    const applySession = (session) => {
      if (!session) {
        setAuthUser(null);
        return;
      }
      setAuthUser({
        id: session.user.id,
        email: session.user.email,
        name: session.user.user_metadata?.name || session.user.email?.split('@')[0] || '用户',
        photo: session.user.user_metadata?.photo
      });
    };

    // 后台异步获取初始会话；getSession 加 8 秒超时，超时按未登录处理，authLoading 无论如何都置 false
    const init = async () => {
      try {
        const { data: { session }, error } = await withTimeout(
          client.auth.getSession(),
          8000,
          '获取登录态'
        );
        if (cancelled) return;
        if (error) {
          console.error('获取会话错误:', error);
          return;
        }
        applySession(session);
      } catch (err) {
        // 超时或网络异常：按未登录处理（authUser 保持 null）
        if (!cancelled) console.warn('获取会话超时/失败，按未登录处理:', err?.message || err);
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    };
    init();

    // 无密码注册：首次魔法链接登录后，若存在 pending 注册信息则自动建档
    const ensurePendingProfile = async (user) => {
      if (!user) return;
      try {
        const raw = localStorage.getItem('cis.pendingRegister');
        if (!raw) return;
        const pending = JSON.parse(raw);
        if (pending.email !== user.email) return;
        localStorage.removeItem('cis.pendingRegister');
        await client.from('profiles').upsert({
          user_id: user.id,
          email: user.email,
          nickname: user.user_metadata?.name || user.email?.split('@')[0] || '用户',
          phone: pending.phone || null,
          university: pending.university || null,
          grade: pending.grade || null,
          majors: pending.major ? [pending.major] : [],
          edu_email: pending.eduEmail || null,
          review_status: 'approved',
          is_student_verified: true,
          privacy_settings: { profile_visibility: 'public', show_real_name: false }
        }, { onConflict: 'user_id' });
      } catch (err) {
        console.warn('自动创建档案失败:', err);
      }
    };

    // 监听认证状态变化
    try {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
          applySession(session);
          ensurePendingProfile(session.user);
        } else if (event === 'SIGNED_OUT') {
          setAuthUser(null);
        }
      });
      authSubscription = data?.subscription;
    } catch (err) {
      console.error('监听认证状态失败:', err);
    }

    return () => {
      cancelled = true;
      authSubscription?.unsubscribe();
    };
  }, []);

  const updateAuthUser = useCallback(async (userData) => {
    if (!userData || !supabase) {
      setAuthUser(null);
      return;
    }

    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          name: userData.name,
          photo: userData.photo
        }
      });

      if (error) {
        console.error('更新用户元数据失败:', error);
        throw error;
      }

      setAuthUser({
        id: userData.id,
        email: userData.email,
        name: userData.name || userData.email?.split('@')[0] || '用户',
        photo: userData.photo
      });
    } catch (err) {
      console.error('更新认证状态失败:', err);
      throw err;
    }
  }, [supabase]);

  const value = useMemo(
    () => ({ supabase, authUser, loading, authLoading, updateAuthUser }),
    [supabase, authUser, loading, authLoading, updateAuthUser]
  );

  return <SupabaseContext.Provider value={value}>{children}</SupabaseContext.Provider>;
}

export function useSupabase() {
  const ctx = useContext(SupabaseContext);
  if (!ctx) throw new Error('useSupabase 必须在 <SupabaseProvider> 内使用');
  return ctx;
}

export default SupabaseContext;
