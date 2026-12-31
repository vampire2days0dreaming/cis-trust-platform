import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMyProfile } from '../../hooks/useMyProfile';

function Header({ authUser, onLoginClick, onRegisterClick, onLogout }) {
  const location = useLocation();
  const { profile: myProfile } = useMyProfile();

  const isActive = (path) => location.pathname === path;

  // 登录/注册页：只保留管理入口，其他入口隐藏
  const isAuthPage = location.pathname.startsWith('/auth');
  // 核心功能页：项目发布 / 项目集市 / 人才市场 / 我的档案
  const isCorePage = ['/new-project', '/projects', '/profiles', '/my-profile'].includes(location.pathname);
  // 首页：落地页，不显示项目相关导航
  const isHomePage = location.pathname === '/';

  return (
    <header className="app-header">
      <div className="brand">
        <div className="logo">CIS</div>
        <div className="brand-text">
          <h1>创想社 Creative Ideas</h1>
          <p>大学生跨专业合作 · 发布项目 · 智能匹配</p>
        </div>
      </div>
      <div className="header-actions">
        {!isAuthPage && !isHomePage && (
          <>
            <Link to="/new-project" className={`tab ${isActive('/new-project') ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
              项目发布
            </Link>
            <Link to="/showcase" className={`tab ${isActive('/showcase') ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
              项目展示
            </Link>
            <Link to="/projects" className={`tab ${isActive('/projects') ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
              项目集市
            </Link>
            <Link to="/ongoing" className={`tab ${isActive('/ongoing') ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
              正在做的项目
            </Link>
            <Link to="/profiles" className={`tab ${isActive('/profiles') ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
              人才市场
            </Link>
            <Link to="/my-profile" className={`tab ${isActive('/my-profile') ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
              我的档案
            </Link>
            <Link to="/appeal" className="link" style={{ color: 'var(--muted)', textDecoration: 'none' }}>
              📮 上诉通道
            </Link>
            <Link to="/notifications" className="link" style={{ color: 'var(--muted)', textDecoration: 'none' }}>
              📬 消息
            </Link>
          </>
        )}
        <Link to="/admin" className="ghost small" style={{ textDecoration: 'none' }}>管理入口</Link>
        {!isAuthPage && (
          authUser ? (
            <div className="user-menu" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ 
                width: '32px', 
                height: '32px', 
                borderRadius: '50%', 
                background: authUser.photo
                  ? `url(${authUser.photo})`
                  : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                color: 'white', 
                fontWeight: 'bold',
                fontSize: '14px',
                border: '2px solid var(--border)'
              }}>
                {!authUser.photo && (authUser.name ? authUser.name.charAt(0).toUpperCase() : (authUser?.email?.charAt(0).toUpperCase() || '用'))}
              </div>
              <span>{authUser.name || authUser?.email || '用户'}</span>
              <button onClick={onLogout} className="link">登出</button>
            </div>
          ) : (!isCorePage && (
            <>
              <Link to="/auth?mode=login" className="link" style={{ textDecoration: 'none' }}>登录</Link>
              <Link to="/auth?mode=register" className="primary small" style={{ textDecoration: 'none' }}>注册</Link>
            </>
          ))
        )}
      </div>
    </header>
  );
}

export default Header;
