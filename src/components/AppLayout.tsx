import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogOut, Monitor, Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { useTheme, type Theme } from '@/components/theme-provider';
import { useAdminSession } from '@/hooks/useAdminSession';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { to: '/admin', label: '概览', end: true },
  { to: '/admin/contestants', label: '选手管理', end: false },
  { to: '/admin/contests', label: '比赛管理', end: false },
  { to: '/admin/scores', label: '加分管理', end: false },
  { to: '/admin/details', label: '比赛明细', end: false },
];

const PUBLIC_NAV = [
  { to: '/', label: '排行榜', end: true },
  { to: '/details', label: '比赛明细', end: false },
];

interface AppLayoutProps {
  children: ReactNode;
  mode?: 'public' | 'admin';
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="切换主题">
          <Sun className="size-4 dark:hidden" />
          <Moon className="hidden size-4 dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>主题</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          <DropdownMenuRadioItem value="light">
            <Sun />
            浅色
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon />
            深色
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor />
            跟随系统
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppLayout({ children, mode = 'public' }: AppLayoutProps) {
  const session = useAdminSession();
  const { pathname } = useLocation();

  const isPublic = mode === 'public';
  const nav = isPublic ? PUBLIC_NAV : ADMIN_NAV;

  return (
    <div className={cn('flex min-h-screen flex-col', isPublic && 'public-shell')}>
      <header className="public-header">
        <div className={isPublic ? 'public-bar' : 'mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-3'}>
          <Link to="/" className="public-brand">
            <svg className="public-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path d="M2 17h7v12H2z" fill="#d99820" />
              <path d="M12 9h7v20h-7z" fill="currentColor" />
              <path d="M22 3h7v26h-7z" fill="#3974c2" />
            </svg>
            <span className="flex flex-col">
              <span className="public-brand-name">算法竞赛排行系统</span>
              <span className="public-brand-sub">Algorithm Contest Leaderboard</span>
            </span>
          </Link>

          <div className={isPublic ? 'public-tools' : 'flex flex-wrap items-center gap-1'}>
            <nav aria-label={isPublic ? '榜单导航' : '管理导航'} className={isPublic ? 'public-nav' : 'flex flex-wrap items-center gap-1'}>
              {nav.map((item) => {
                if (isPublic) return <NavLink key={item.to} to={item.to} end={item.end}>{item.label}</NavLink>;
                const active = item.end ? pathname === item.to : pathname.startsWith(item.to);
                return (
                  <Button key={item.to} asChild size="sm" variant={active ? 'secondary' : 'ghost'} className={cn(!active && 'text-muted-foreground')}>
                    <NavLink to={item.to} end={item.end}>{item.label}</NavLink>
                  </Button>
                );
              })}
            </nav>
            <div className={isPublic ? 'public-utilities' : 'flex items-center gap-1'}>
              <ThemeToggle />
              {session ? (
                <>
                  <Separator orientation="vertical" className="mx-1 h-5" />
                  <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" aria-label="退出登录" onClick={() => void session.logout()}>
                    <LogOut /><span className={isPublic ? 'hidden sm:inline' : undefined}>退出登录</span>
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main className={isPublic ? 'public-main' : 'mx-auto w-full max-w-6xl flex-1 px-6 py-8'}>{children}</main>
      <footer className="public-footer">
        {isPublic ? '算法竞赛排行系统 · 公开榜单' : '成绩数据存储于本地 SQLite · 排名实时计算'}
      </footer>
    </div>
  );
}
