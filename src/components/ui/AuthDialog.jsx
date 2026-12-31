import React, { useState } from 'react';

function AuthDialog({ isOpen, mode, onClose, onSubmit, error }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await onSubmit(mode, email, password);
    setLoading(false);
    if (mode === 'login') {
      setEmail('');
      setPassword('');
    }
  };

  const handleClose = () => {
    setEmail('');
    setPassword('');
    onClose();
  };

  return (
    <dialog open={isOpen} className="auth-dialog">
      <form onSubmit={handleSubmit} className="card form">
        <h3>{mode === 'login' ? '登录' : '注册'}</h3>
        {error && <div className="auth-error">{error}</div>}
        <label>
          邮箱
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            disabled={loading}
          />
        </label>
        <label>
          密码
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="请输入密码"
            required
            disabled={loading}
          />
        </label>
        <div className="actions">
          <button type="submit" className="primary" disabled={loading}>
            {loading ? (mode === 'login' ? '登录中...' : '注册中...') : (mode === 'login' ? '登录' : '注册')}
          </button>
          <button type="button" onClick={handleClose} className="ghost" disabled={loading}>
            取消
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default AuthDialog;
