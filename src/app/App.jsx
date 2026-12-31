import React, { useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import AuthDialog from '../components/ui/AuthDialog';

// 路由级代码分割：按需加载页面，减小首屏体积
// （尤其是 react-markdown 只被 OngoingProjects 用到，不再全局打包）
const Home = lazy(() => import('../pages/Home'));
const Explore = lazy(() => import('../pages/Explore'));
const Projects = lazy(() => import('../pages/Projects'));
const Profiles = lazy(() => import('../pages/Profiles'));
const NewProject = lazy(() => import('../pages/NewProject'));
const MyProfile = lazy(() => import('../pages/MyProfile'));
const Appeal = lazy(() => import('../pages/Appeal'));
const Notifications = lazy(() => import('../pages/Notifications'));
const Chat = lazy(() => import('../pages/Chat'));
const Auth = lazy(() => import('../pages/Auth'));
const Admin = lazy(() => import('../pages/Admin'));
const OngoingProjects = lazy(() => import('../pages/OngoingProjects'));
const ProjectDetails = lazy(() => import('../pages/ProjectDetails'));
const ProjectsMarket = lazy(() => import('../pages/ProjectsMarket'));
const ProjectShowcase = lazy(() => import('../pages/ProjectShowcase'));
const ProfileDetail = lazy(() => import('../pages/ProfileDetail'));

// 路由懒加载时的占位
function PageLoading() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh', color: '#eef1f8' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '16px' }}>加载中...</div>
      </div>
    </div>
  );
}

// 路由守卫：登录态未确定时显示加载，未登录时跳转登录页
function RequireAuth({ children }) {
  const { authUser, authLoading } = useSupabase();
  if (authLoading) return <PageLoading />;
  if (!authUser) return <Navigate to="/auth?mode=login" replace />;
  return children;
}

// 主应用组件
function App() {
  const { supabase, authUser, loading, authLoading, updateAuthUser } = useSupabase();
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');

  const handleLoginClick = () => {
    setAuthMode('login');
    setAuthError('');
    setAuthDialogOpen(true);
  };

  const handleRegisterClick = () => {
    setAuthMode('register');
    setAuthError('');
    setAuthDialogOpen(true);
  };

  const handleAuthSubmit = async (mode, email, password) => {
    setAuthError('');

    try {
      if (mode === 'login') {
        // 首先尝试使用 Supabase 登录
        if (supabase) {
          console.log('尝试使用 Supabase 登录:', email);
          const { data, error: loginError } = await supabase.auth.signInWithPassword({
            email,
            password
          });

          if (!loginError && data?.user) {
            // Supabase 登录成功
            console.log('Supabase 登录成功:', data.user);
            setAuthDialogOpen(false);
            window.location.href = '/explore';
            return;
          }
          console.warn('Supabase 登录失败:', loginError?.message);
          setAuthError('登录失败，请检查邮箱和密码');
          return;
        }
      } else {
        if (!supabase) {
          setAuthError('Supabase 客户端未初始化');
          return;
        }

        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              name: email.split('@')[0]
            }
          }
        });

        if (error) {
          setAuthError('注册失败: ' + error.message);
        } else {
          alert('注册成功！请检查邮箱验证链接（如果启用了邮箱验证）');
          setAuthMode('login');
          setAuthError('');
        }
      }
    } catch (error) {
      console.error('认证错误:', error);
      setAuthError('操作失败: ' + error.message);
    }
  };

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  if (loading || authLoading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        color: '#eef1f8',
        background: 'linear-gradient(180deg, #090a12 0%, #0b0c14 100%)',
        fontFamily: 'system-ui, sans-serif'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '18px', marginBottom: '10px' }}>加载中...</div>
          <div style={{ fontSize: '14px', color: '#9aa0ac' }}>{authLoading ? '正在验证登录状态' : '正在初始化应用'}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="app" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header
        authUser={authUser}
        onLoginClick={handleLoginClick}
        onRegisterClick={handleRegisterClick}
        onLogout={handleLogout}
      />
      <div style={{ flex: 1 }}>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/profiles" element={<Profiles />} />
            <Route path="/new-project" element={<RequireAuth><NewProject /></RequireAuth>} />
            <Route path="/my-profile" element={<RequireAuth><MyProfile /></RequireAuth>} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
            <Route path="/appeal" element={<RequireAuth><Appeal /></RequireAuth>} />
            <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
            <Route path="/chat" element={<RequireAuth><Chat /></RequireAuth>} />
            <Route path="/ongoing" element={<RequireAuth><OngoingProjects /></RequireAuth>} />
            <Route path="/project/:id" element={<ProjectDetails />} />
            <Route path="/market" element={<ProjectsMarket />} />
            <Route path="/showcase" element={<ProjectShowcase />} />
            <Route path="/profile/:id" element={<ProfileDetail />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
      <Footer />
      <AuthDialog
        isOpen={authDialogOpen}
        mode={authMode}
        onClose={() => {
          setAuthDialogOpen(false);
          setAuthError('');
        }}
        onSubmit={handleAuthSubmit}
        error={authError}
      />
    </div>
  );
}

// 应用包装器，用于提供路由上下文
function AppWrapper() {
  return (
    <Router>
      <App />
    </Router>
  );
}

export default AppWrapper;
