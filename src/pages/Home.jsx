import React from 'react';
import { Link } from 'react-router-dom';

function Home() {
  return (
    <main className="container" style={{ minHeight: '60vh', padding: '40px 16px' }}>
      <section className="hero card" style={{ 
        textAlign: 'center', 
        padding: '48px 24px',
        background: 'linear-gradient(180deg, rgba(18,22,40,.7) 0%, rgba(15,19,34,.7) 100%)',
        border: '1px solid #242a44',
        borderRadius: '14px',
        boxShadow: '0 20px 60px rgba(0,0,0,.45)'
      }}>
        <h2 className="brand-title" style={{ 
          margin: '0 0 20px',
          fontSize: '96px',
          fontWeight: '900',
          lineHeight: '1.1',
          letterSpacing: '16px',
          position: 'relative',
          display: 'inline-block',
          fontFamily: 'Inter, system-ui, sans-serif'
        }}>
          <span style={{
            position: 'absolute',
            top: 0,
            left: 0,
            color: '#ff0080',
            transform: 'translate(-6px, -4px)',
            zIndex: 1,
            textShadow: '0 0 32px rgba(255, 0, 128, 0.6)',
            filter: 'blur(0.8px)',
            opacity: 0.9
          }}>创想社</span>
          <span style={{
            position: 'absolute',
            top: 0,
            left: 0,
            color: '#00ff80',
            transform: 'translate(6px, -4px)',
            zIndex: 2,
            textShadow: '0 0 32px rgba(0, 255, 128, 0.6)',
            filter: 'blur(0.8px)',
            opacity: 0.9
          }}>创想社</span>
          <span style={{
            position: 'absolute',
            top: 0,
            left: 0,
            color: '#00ffff',
            transform: 'translate(5px, 4px)',
            zIndex: 3,
            textShadow: '0 0 32px rgba(0, 255, 255, 0.6)',
            filter: 'blur(0.8px)',
            opacity: 0.9
          }}>创想社</span>
          <span style={{
            position: 'relative',
            color: '#ffffff',
            zIndex: 4,
            textShadow: '0 0 24px rgba(255, 255, 255, 0.5)',
            filter: 'drop-shadow(0 0 30px rgba(255, 255, 255, 0.7))'
          }}>创想社</span>
        </h2>
        <p className="tagline" style={{ 
          margin: '0 0 16px',
          color: '#c8d1ff',
          fontWeight: '700',
          letterSpacing: '0.5px',
          fontSize: '18px'
        }}>
          聚焦信任 · 构建可信的数字协作环境
        </p>
        <p className="intro" style={{ 
          color: '#9aa0ac',
          margin: '0 0 24px',
          fontSize: '16px',
          lineHeight: '1.6'
        }}>
          跨校跨专业大学生协作平台，通过项目全流程管理、信任量化体系、合规协作工具与智能匹配，
          帮助大学生建立可信的数字协作环境，连接科研与竞赛机会。
        </p>
        <p style={{ margin: '24px 0 0' }}>
          <Link 
            to="/auth?mode=login" 
            className="primary tab cta-large"
            style={{
              display: 'inline-block',
              marginTop: '10px',
              fontSize: '18px',
              padding: '14px 20px',
              borderRadius: '12px',
              textDecoration: 'none',
              background: 'linear-gradient(135deg, #7aa2ff 0%, #b07cff 100%)',
              color: '#0a0d18',
              fontWeight: '800',
              boxShadow: '0 14px 34px rgba(122,162,255,.35)'
            }}
          >
            开始我的创想生活
          </Link>
        </p>
      </section>
    </main>
  );
}

export default Home;
