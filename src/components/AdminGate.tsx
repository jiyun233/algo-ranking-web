import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';

import { authApi } from '../api';
import { setUnauthorizedHandler, toErrorMessage } from '../api/http';
import { AdminSessionContext } from '../hooks/useAdminSession';
import { AppLayout } from './AppLayout';
import { PageHeader } from './page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
      <div className="mx-auto flex max-w-md flex-col gap-6 pt-6">
        <PageHeader
          title="管理后台验证"
          description="请输入管理员密码，验证通过后才能进入管理后台。"
        />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4" />
              管理员登录
            </CardTitle>
            <CardDescription>登录状态会在 12 小时内保持有效。</CardDescription>
          </CardHeader>
          <CardContent>
            {state === 'checking' ? (
              <div className="text-muted-foreground flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" />
                正在校验登录状态…
              </div>
            ) : (
              <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
                {error ? (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                ) : null}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="admin-password">管理员密码</Label>
                  <Input
                    id="admin-password"
                    type="password"
                    autoFocus
                    autoComplete="current-password"
                    placeholder="请输入管理员密码"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={checking}>
                  {checking ? (
                    <>
                      <Loader2 className="animate-spin" />
                      验证中…
                    </>
                  ) : (
                    '进入管理后台'
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
