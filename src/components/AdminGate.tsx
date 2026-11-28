import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { authApi } from '../api';
import { setUnauthorizedHandler, toErrorMessage } from '../api/http';
import { AdminSessionContext } from '../hooks/useAdminSession';
import { Alert } from './Alert';
import { AppLayout } from './AppLayout';

type GateState = 'checking' | 'locked' | 'unlocked';

interface AdminGateProps {
  children: ReactNode;
}

export function AdminGate({ children }: AdminGateProps) {
  const [state, setState] = useState<GateState>('checking');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then(() => {
        if (!cancelled) setState('unlocked');
      })
      .catch(() => {
        if (!cancelled) setState('locked');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setState('locked'));
    return () => setUnauthorizedHandler(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // 退出失败也回到登录界面
    }
    setPassword('');
    setError(null);
    setState('locked');
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password.trim()) {
      setError('请输入管理员密码');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      await authApi.login(password);
      setPassword('');
      setState('unlocked');
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  if (state === 'unlocked') {
    return (
      <AdminSessionContext.Provider value={{ logout }}>{children}</AdminSessionContext.Provider>
    );
  }

  return (
    <AppLayout mode="public">
      <div className="page gate">
        <header className="page-header">
          <div>
            <h2 className="page-title">管理后台验证</h2>
            <p className="page-description">请输入管理员密码，验证通过后才能进入管理后台。</p>
          </div>
        </header>
        <section className="panel gate__panel">
          {state === 'checking' ? (
            <p className="form-hint">正在校验登录状态…</p>
          ) : (
            <>
              {error ? (
                <Alert tone="error" onClose={() => setError(null)}>
                  {error}
                </Alert>
              ) : null}
              <form className="form-grid" onSubmit={handleSubmit}>
                <label className="field">
                  <span className="field__label">管理员密码</span>
                  <input
                    className="input"
                    type="password"
                    autoFocus
                    autoComplete="current-password"
                    placeholder="请输入管理员密码"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <button type="submit" className="button button--primary" disabled={checking}>
                  {checking ? '验证中…' : '进入管理后台'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </AppLayout>
  );
}