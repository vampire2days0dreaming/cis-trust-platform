import React from 'react';
import { Link } from 'react-router-dom';

function Explore() {
  return (
    <main className="container" style={{ padding: '40px 16px', minHeight: '60vh' }}>
      <section className="quick-links vertical">
        <Link to="/new-project" className="quick card" style={{ textDecoration: 'none' }}>
          <div className="icon">🚀</div>
          <h3>项目发布</h3>
          <p>发布你即将开展的项目，设置需要的专业与技能</p>
        </Link>
        <Link to="/my-profile" className="quick card" style={{ textDecoration: 'none' }}>
          <div className="icon">🧑‍🎓</div>
          <h3>个人人才档案</h3>
          <p>注册信息自动填充，可随时修改；专业以标签管理</p>
        </Link>
        <Link to="/projects" className="quick card" style={{ textDecoration: 'none' }}>
          <div className="icon">🛒</div>
          <h3>项目集市</h3>
          <p>浏览与搜索项目，支持直接搜索专业与标签</p>
        </Link>
        <Link to="/profiles" className="quick card" style={{ textDecoration: 'none' }}>
          <div className="icon">💼</div>
          <h3>人才市场</h3>
          <p>发现跨专业人才，按专业与技能筛选</p>
        </Link>
      </section>
    </main>
  );
}

export default Explore;




