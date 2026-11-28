import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAdminSession } from '../hooks/useAdminSession';

const ADMIN_NAV = [
  { to: '/admin', label: '概览', end: true },
  { to: '/admin/contestants', label: '选手管理', end: false },
  { to: '/admin/contests', label: '比赛管理', end: false },
  { to: '/admin/scores', label: '加分管理', end: false },
];

interface AppLayoutProps {
  children: ReactNode;
  mode?: 'public' | 'admin';
}

export function AppLayout({ children, mode = 'public' }: AppLayoutProps) {
  const session = useAdminSession();
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__inner">
          <div className="brand">
            <span className="brand__mark">AC</span>
            <div>
              <h1 className="brand__title">算法竞赛排行系统</h1>
              <p className="brand__subtitle">Algorithm Contest Leaderboard</p>
            </div>
          </div>
          {mode === 'admin' ? (
            <nav className="app-nav">
              {ADMIN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `app-nav__link${isActive ? ' app-nav__link--active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {session ? (
                <button
                  type="button"
                  className="app-nav__logout"
                  onClick={() => void session.logout()}
                >
                  退出登录
                </button>
              ) : null}
            </nav>
          ) : null}
        </div>
      </header>
      <main className="app-main">{children}</main>
      <footer className="app-footer">成绩数据存储于本地 SQLite · 排名实时计算</footer>
    </div>
  );
}