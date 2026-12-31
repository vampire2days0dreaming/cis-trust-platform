import React, { useState } from 'react';
import { useSupabase } from '../../hooks/useSupabase';
import { migrateAllData } from '../../utils/migrateData';

// 数据迁移组件：将 localStorage 数据同步到 Supabase
function DataMigration() {
  const { supabase, authUser } = useSupabase();
  const [migrating, setMigrating] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  const handleMigrate = async () => {
    if (!supabase || !authUser) {
      setError('请先登录');
      return;
    }

    if (!window.confirm('确定要将 localStorage 中的数据迁移到 Supabase 数据库吗？')) {
      return;
    }

    setMigrating(true);
    setError(null);
    setResults(null);

    try {
      const migrationResults = await migrateAllData(supabase, authUser);
      setResults(migrationResults);
      alert('数据迁移完成！请刷新页面查看结果。');
    } catch (err) {
      console.error('迁移失败:', err);
      setError(err.message || '迁移失败');
    } finally {
      setMigrating(false);
    }
  };

  if (!authUser) {
    return null; // 未登录时不显示
  }

  return (
    <div className="card" style={{ marginBottom: '20px', background: 'rgba(122, 162, 255, 0.1)' }}>
      <h3>数据迁移工具</h3>
      <p style={{ color: 'var(--muted)', fontSize: '14px', marginBottom: '16px' }}>
        将浏览器本地存储（localStorage）中的数据同步到 Supabase 数据库。
        迁移后，数据将存储在云端，可以在任何设备访问。
      </p>
      
      {error && (
        <div className="auth-error" style={{ marginBottom: '12px' }}>
          {error}
        </div>
      )}

      {results && (
        <div style={{ marginBottom: '12px', padding: '12px', background: 'rgba(59, 214, 113, 0.1)', borderRadius: '8px' }}>
          <h4>迁移结果：</h4>
          <div style={{ fontSize: '14px', lineHeight: '1.8' }}>
            <div><strong>项目：</strong>成功 {results.projects.success}，失败 {results.projects.failed}，跳过 {results.projects.skipped}</div>
            <div><strong>档案：</strong>成功 {results.profiles.success}，失败 {results.profiles.failed}，跳过 {results.profiles.skipped}</div>
          </div>
        </div>
      )}

      <button
        onClick={handleMigrate}
        disabled={migrating}
        className="primary"
        style={{ width: '100%' }}
      >
        {migrating ? '迁移中...' : '开始迁移数据'}
      </button>
    </div>
  );
}

export default DataMigration;
