import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { statsApi } from '../api';
import { toErrorMessage } from '../api/http';
import { Alert } from '../components/Alert';
import { useLiveData } from '../hooks/useLiveData';
import type { DashboardStats } from '../types';
import { formatDate } from '../utils/format';

const STAT_ITEMS: { key: keyof Omit<DashboardStats, 'recentContests'>; label: string; hint: string }[] =
  [
    { key: 'contestants', label: '选手总数', hint: '已录入的选手' },
    { key: 'contests', label: '比赛总数', hint: '已创建的比赛' },
    { key: 'contestTypes', label: '比赛类型', hint: '牛客 / C / A 等分类' },
    { key: 'results', label: '成绩记录', hint: '比赛与选手的参赛记录' },
  ];

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setStats(await statsApi.get());
      setError(null);
    } catch (err) {
      if (silent) return;
      setError(toErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveData(() => {
    void load(true);
  });

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2 className="page-title">管理概览</h2>
          <p className="page-description">
            集中查看选手、比赛与成绩的整体情况，并从快捷入口进入各管理模块。
          </p>
        </div>
        <div className="page-header__actions">
          <button type="button" className="button button--ghost" onClick={() => void load()} disabled={loading}>
            {loading ? '刷新中…' : '刷新数据'}
          </button>
        </div>
      </header>

      {error ? (
        <Alert tone="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <section className="stat-grid">
        {STAT_ITEMS.map((item) => (
          <div key={item.key} className="stat-card">
            <span className="stat-card__label">{item.label}</span>
            <span className="stat-card__value">{loading || !stats ? '—' : stats[item.key]}</span>
            <span className="stat-card__hint">{item.hint}</span>
          </div>
        ))}
      </section>

      <section className="panel">
        <div className="toolbar">
          <div>
            <h3 className="section-title">快捷操作</h3>
            <p className="form-hint">按顺序完成「加选手 → 建类型 → 建比赛 → 录成绩」的完整流程。</p>
          </div>
        </div>
        <div className="quick-actions">
          <Link className="quick-action" to="/admin/contestants">
            <span className="quick-action__step">1</span>
            <span className="quick-action__body">
              <span className="quick-action__title">录入选手</span>
              <span className="quick-action__desc">支持单个或批量添加选手</span>
            </span>
          </Link>
          <Link className="quick-action" to="/admin/contests">
            <span className="quick-action__step">2</span>
            <span className="quick-action__body">
              <span className="quick-action__title">管理比赛类型</span>
              <span className="quick-action__desc">维护牛客、C、A 等分类</span>
            </span>
          </Link>
          <Link className="quick-action" to="/admin/contests?tab=contests">
            <span className="quick-action__step">3</span>
            <span className="quick-action__body">
              <span className="quick-action__title">创建比赛</span>
              <span className="quick-action__desc">选择类型，并为比赛添加参赛选手</span>
            </span>
          </Link>
          <Link className="quick-action" to="/admin/scores">
            <span className="quick-action__step">4</span>
            <span className="quick-action__body">
              <span className="quick-action__title">录入成绩</span>
              <span className="quick-action__desc">按比赛批量填写选手加分</span>
            </span>
          </Link>
        </div>
      </section>

      <section className="panel">
        <div className="toolbar">
          <div>
            <h3 className="section-title">最近比赛</h3>
            <p className="form-hint">最新创建的 5 场比赛。</p>
          </div>
          <Link className="button button--soft button--sm" to="/admin/contests">
            前往比赛管理
          </Link>
        </div>

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>类型</th>
                <th>比赛</th>
                <th className="col-num">参赛人数</th>
                <th className="col-num">创建时间</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="table-state">
                    正在加载数据…
                  </td>
                </tr>
              ) : !stats || stats.recentContests.length === 0 ? (
                <tr>
                  <td colSpan={4} className="table-state">
                    还没有比赛，前往「比赛管理」创建第一场比赛。
                  </td>
                </tr>
              ) : (
                stats.recentContests.map((contest) => (
                  <tr key={contest.id}>
                    <td>
                      {contest.typeName ? (
                        <span className="type-badge">{contest.typeName}</span>
                      ) : (
                        <span className="type-badge type-badge--empty">未分类</span>
                      )}
                    </td>
                    <td className="col-strong">{contest.name}</td>
                    <td className="col-num">{contest.participantCount}</td>
                    <td className="col-num">{formatDate(contest.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}