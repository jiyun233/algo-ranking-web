import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LogOut, Monitor, Moon, Sun, Trophy } from 'lucide-react';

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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-3">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-lg shadow-sm">
              <Trophy className="size-4" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm leading-tight font-semibold">算法竞赛排行系统</span>
              <span className="text-muted-foreground text-[10px] tracking-[0.18em] uppercase">
                Algorithm Contest Leaderboard
              </span>
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-1">
            {mode === 'admin' ? (
              <nav className="flex flex-wrap items-center gap-1">
                {ADMIN_NAV.map((item) => {
                  const active = item.end ? pathname === item.to : pathname.startsWith(item.to);
                  return (
                    <Button
                      key={item.to}
                      asChild
                      size="sm"
                      variant={active ? 'secondary' : 'ghost'}
                      className={cn(!active && 'text-muted-foreground')}
                    >
                      <NavLink to={item.to} end={item.end}>
                        {item.label}
                      </NavLink>
                    </Button>
                  );
                })}
              </nav>
            ) : (
              <nav className="flex flex-wrap items-center gap-1">
                {PUBLIC_NAV.map((item) => {
                  const active = item.end ? pathname === item.to : pathname.startsWith(item.to);
                  return (
                    <Button
                      key={item.to}
                      asChild
                      size="sm"
                      variant={active ? 'secondary' : 'ghost'}
                      className={cn(!active && 'text-muted-foreground')}
                    >
                      <NavLink to={item.to} end={item.end}>
                        {item.label}
                      </NavLink>
                    </Button>
                  );
                })}
              </nav>
            )}

            <ThemeToggle />

            {session ? (
              <>
                <Separator orientation="vertical" className="mx-1 h-5" />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  onClick={() => void session.logout()}
                >
                  <LogOut />
                  退出登录
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>

      <footer className="text-muted-foreground border-t px-6 py-5 text-center text-xs">
        成绩数据存储于本地 SQLite · 排名实时计算
      </footer>
    </div>
  );
}
