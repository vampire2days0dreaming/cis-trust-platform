import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSupabase } from '../hooks/useSupabase';

// 模拟「无密码」：后台用固定演示密码认证（实际无密码登录应走 OTP/魔法链接）
const DEMO_PASSWORD = 'Test123456';
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
const genCode = () => String(Math.floor(100000 + Math.random() * 900000));

function Auth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { supabase, authUser, authLoading } = useSupabase();
  const [mode, setMode] = useState(searchParams.get('mode') || 'login');
  const [step, setStep] = useState('form'); // 'form' | 'code'

  // 登录
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false); // 管理员/测试账号密码登录兜底
  const [password, setPassword] = useState('');

  // 注册
  const [registerEmail, setRegisterEmail] = useState(''); // 教育邮箱（登录账号）
  const [eduEmail, setEduEmail] = useState('');           // 备用邮箱
  const [phone, setPhone] = useState('');
  const [university, setUniversity] = useState('');
  const [grade, setGrade] = useState('');
  const [major, setMajor] = useState('');

  // 模拟验证码
  const [code, setCode] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [sentTo, setSentTo] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam) setMode(modeParam);
    setError('');
  }, [searchParams]);

  // 发送（模拟）验证码
  const sendCode = (targetEmail) => {
    setError('');
    setCode(genCode());
    setInputCode('');
    setSentTo(targetEmail);
    setStep('code');
  };

  // 登录表单：发送验证码（先校验邮箱）
  const handleLoginSendCode = (e) => {
    e.preventDefault();
    setError('');
    if (!validEmail(email)) { setError('请输入正确的邮箱'); return; }
    sendCode(email.trim());
  };

  // 登录：验证码校验后登录
  const handleCodeLogin = async (e) => {
    e.preventDefault();
    setError('');
    if (!code || inputCode.trim() !== code) { setError('验证码错误，请重新输入'); return; }
    if (!supabase) { setError('系统初始化中，请稍候'); return; }
    setLoading(true);
    try {
      const { data, error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: DEMO_PASSWORD
      });
      if (loginError || !data?.user) { setError('登录失败：' + (loginError?.message || '请检查邮箱')); return; }
      navigate('/explore');
    } catch (err) {
      setError('登录失败：' + (err?.message || err));
    } finally {
      setLoading(false);
    }
  };

  // 登录：密码兜底（管理员/测试账号）
  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError('');
    if (!supabase) { setError('系统初始化中，请稍候'); return; }
    setLoading(true);
    try {
      const { data, error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (loginError || !data?.user) { setError('登录失败，请检查邮箱和密码'); return; }
      navigate('/explore');
    } catch (err) {
      setError('登录失败：' + (err?.message || err));
    } finally {
      setLoading(false);
    }
  };

  // 注册表单：发送验证码（先校验必填项）
  const handleRegisterSendCode = (e) => {
    e.preventDefault();
    setError('');
    if (!validEmail(registerEmail)) { setError('请输入正确的教育邮箱'); return; }
    if (eduEmail && !validEmail(eduEmail)) { setError('备用邮箱格式不正确'); return; }
    if (!phone || !university || !grade || !major) { setError('请填写所有必填项'); return; }
    sendCode(registerEmail.trim());
  };

  // 注册：验证码校验后注册
  const handleCodeRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (!code || inputCode.trim() !== code) { setError('验证码错误，请重新输入'); return; }
    if (!supabase) { setError('系统初始化中，请稍候'); return; }
    setLoading(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: registerEmail.trim(),
        password: DEMO_PASSWORD,
        options: {
          data: { edu_email: eduEmail.trim() || null, phone, university, grade, major }
        }
      });
      if (signUpError) { setError('注册失败：' + signUpError.message); return; }

      if (data?.user) {
        await supabase.from('profiles').upsert({
          user_id: data.user.id,
          email: registerEmail.trim(),
          nickname: registerEmail.trim().split('@')[0],
          phone,
          university,
          grade,
          majors: [major],
          edu_email: eduEmail.trim() || null,
          review_status: 'approved',
          is_student_verified: true,
          privacy_settings: { profile_visibility: 'public', show_real_name: false }
        }, { onConflict: 'user_id' });
      }
      navigate('/explore');
    } catch (err) {
      setError('注册失败：' + (err?.message || err));
    } finally {
      setLoading(false);
    }
  };

  // 登录态未确定：加载中
  if (authLoading) {
    return (
      <main className="container" style={{ maxWidth: '500px', margin: '60px auto', padding: '0 16px', minHeight: '60vh', display: 'flex', alignItems: 'center' }}>
        <div className="card" style={{ width: '100%', textAlign: 'center', padding: '40px' }}>
          <p style={{ color: 'var(--muted)' }}>正在验证登录状态…</p>
        </div>
      </main>
    );
  }

  // 已登录
  if (authUser) {
    return (
      <main className="container" style={{ maxWidth: '500px', margin: '60px auto', padding: '0 16px', minHeight: '60vh', display: 'flex', alignItems: 'center' }}>
        <div className="card" style={{ width: '100%', textAlign: 'center', padding: '40px' }}>
          <div style={{ fontSize: '48px', marginBottom: '12px' }}>✅</div>
          <p style={{ marginBottom: '20px' }}>你已登录为 {authUser.email || authUser.name}</p>
          <button className="primary" onClick={() => navigate('/explore')}>进入探索页</button>
        </div>
      </main>
    );
  }

  // 验证码输入步骤
  if (step === 'code') {
    return (
      <main className="container" style={{ maxWidth: '500px', margin: '60px auto', padding: '0 16px', minHeight: '60vh', display: 'flex', alignItems: 'center' }}>
        <div className="card form" style={{ width: '100%' }}>
          <h2 style={{ textAlign: 'center', marginBottom: '16px' }}>输入验证码</h2>
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', marginBottom: '20px' }}>
            验证码已发送到 <strong>{sentTo}</strong>
          </p>

          <div style={{ textAlign: 'center', marginBottom: '24px', padding: '16px', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>模拟验证码（实际会发送到邮箱）</div>
            <div style={{ fontSize: '2rem', fontWeight: '800', letterSpacing: '6px', color: 'var(--primary)', marginTop: '4px' }}>{code}</div>
          </div>

          {error && <div className="auth-error" style={{ marginBottom: '16px' }}>{error}</div>}

          <form onSubmit={mode === 'login' ? handleCodeLogin : handleCodeRegister}>
            <label>
              验证码<span style={{ color: 'var(--bad)' }}>*</span>
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="请输入 6 位验证码"
                maxLength={6}
                inputMode="numeric"
                autoFocus
                required
                disabled={loading}
              />
            </label>

            <div className="actions" style={{ marginTop: '24px' }}>
              <button type="submit" className="primary" disabled={loading} style={{ width: '100%' }}>
                {loading ? '验证中...' : (mode === 'login' ? '登录' : '完成注册')}
              </button>
            </div>
          </form>

          <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '13px', color: 'var(--muted)' }}>
            <button type="button" className="link" style={{ padding: 0, background: 'none', border: 'none' }} onClick={() => sendCode(sentTo)}>重新发送验证码</button>
            {' · '}
            <button type="button" className="link" style={{ padding: 0, background: 'none', border: 'none' }} onClick={() => { setStep('form'); setError(''); }}>返回修改</button>
          </div>
        </div>
      </main>
    );
  }

  // 登录 / 注册表单
  return (
    <main className="container" style={{ maxWidth: '500px', margin: '60px auto', padding: '0 16px', minHeight: '60vh', display: 'flex', alignItems: 'center' }}>
      <div className="card form" style={{ width: '100%' }}>
        <h2 style={{ textAlign: 'center', marginBottom: '8px' }}>
          {mode === 'login' ? '登录' : '注册账号'}
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: '14px', marginBottom: '24px' }}>
          无需密码，通过邮箱验证码登录
        </p>

        {error && (
          <div className="auth-error" style={{ marginBottom: '20px' }}>{error}</div>
        )}

        {mode === 'login' ? (
          <>
            <form onSubmit={showPassword ? handlePasswordLogin : handleLoginSendCode}>
              <label>
                教育邮箱
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu.cn"
                  required
                  disabled={loading}
                />
              </label>

              {showPassword && (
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
              )}

              <div className="actions" style={{ marginTop: '24px' }}>
                <button type="submit" className="primary" disabled={loading} style={{ width: '100%' }}>
                  {loading ? '处理中...' : (showPassword ? '密码登录' : '发送验证码')}
                </button>
              </div>
            </form>

            <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '13px', color: 'var(--muted)' }}>
              {showPassword ? (
                <button type="button" className="link" style={{ padding: 0, background: 'none', border: 'none' }} onClick={() => { setShowPassword(false); setPassword(''); setError(''); }}>
                  返回验证码登录
                </button>
              ) : (
                <button type="button" className="link" style={{ padding: 0, background: 'none', border: 'none', color: 'var(--muted)' }} onClick={() => { setShowPassword(true); setError(''); }}>
                  管理员 / 测试账号？用密码登录
                </button>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleRegisterSendCode}>
            <label>
              教育邮箱（登录账号）<span style={{ color: 'var(--bad)' }}>*</span>
              <input
                type="email"
                value={registerEmail}
                onChange={(e) => setRegisterEmail(e.target.value.trim())}
                placeholder="you@university.edu.cn"
                required
                disabled={loading}
              />
            </label>

            <label>
              备用邮箱（个人邮箱，双重验证）
              <input
                type="email"
                value={eduEmail}
                onChange={(e) => setEduEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={loading}
              />
              <small style={{ color: 'var(--text-secondary)' }}>用于双重验证，防止教育邮箱毕业后失效</small>
            </label>

            <label>
              手机号<span style={{ color: 'var(--bad)' }}>*</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="13800138000"
                required
                pattern="[0-9]{11}"
                disabled={loading}
              />
            </label>

            <label>
              大学<span style={{ color: 'var(--bad)' }}>*</span>
              <input
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="例如：清华大学"
                required
                disabled={loading}
              />
            </label>

            <label>
              年级<span style={{ color: 'var(--bad)' }}>*</span>
              <select value={grade} onChange={(e) => setGrade(e.target.value)} required disabled={loading}>
                <option value="">请选择</option>
                <option value="大一">大一</option>
                <option value="大二">大二</option>
                <option value="大三">大三</option>
                <option value="大四">大四</option>
                <option value="研究生">研究生</option>
                <option value="博士生">博士生</option>
              </select>
            </label>

            <label>
              专业<span style={{ color: 'var(--bad)' }}>*</span>
              <input
                type="text"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="例如：计算机科学与技术"
                required
                disabled={loading}
              />
            </label>

            <div className="actions" style={{ marginTop: '24px' }}>
              <button type="submit" className="primary" disabled={loading} style={{ width: '100%' }}>
                {loading ? '发送中...' : '发送验证码'}
              </button>
            </div>
          </form>
        )}

        <div style={{ textAlign: 'center', marginTop: '20px', color: 'var(--muted)', fontSize: '14px' }}>
          {mode === 'login' ? (
            <>还没有账户？{' '}
              <button type="button" className="link" style={{ padding: 0, background: 'none', border: 'none' }} onClick={() => { setMode('register'); setError(''); navigate('/auth?mode=register'); }}>
                立即注册
              </button>
            </>
          ) : (
            <>已有账户？{' '}
              <button type="button" className="link" style={{ padding: 0, background: 'none', border: 'none' }} onClick={() => { setMode('login'); setError(''); navigate('/auth?mode=login'); }}>
                立即登录
              </button>
            </>
          )}
        </div>

        <div style={{ textAlign: 'center', marginTop: '12px' }}>
          <button type="button" onClick={() => navigate('/')} className="ghost" style={{ fontSize: '14px' }}>
            返回首页
          </button>
        </div>
      </div>
    </main>
  );
}

export default Auth;
