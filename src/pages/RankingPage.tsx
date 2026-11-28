import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { contestApi, rankingApi } from '../api';
import { toErrorMessage } from '../api/http';
import { Alert } from '../components/Alert';
import { useLiveData } from '../hooks/useLiveData';
import type { Contest, ContestantContestEntry, RankingEntry } from '../types';
import { initials } from '../utils/format';

type Selection = 'overall' | number;
type TypeFilter = 'all' | number | 'none';

export function RankingPage() {
  const [contests, setContests] = useState<Contest[]>([]);
  const [selection, setSelection] = useState<Selection>('overall');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [entries, setEntries] = useState<RankingEntry[]>([]);
  const [activeContest, setActiveContest] = useState<Contest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [details, setDetails] = useState<Record<number, ContestantContestEntry[]>>({});
  const [detailLoadingId, setDetailLoadingId] = useState<number | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    contestApi
      .listAll()
      .then((data) => setContests(data.items))
      .catch((err: unknown) => setError(toErrorMessage(err)));
  }, []);

  const loadRanking = useCallback(
    async (target: Selection, type: TypeFilter = 'all', silent = false) => {
      if (!silent) {
        setLoading(true);
        setExpandedId(null);
        setDetails({});
        setDetailError(null);
      }
      setError(null);
      try {
        if (target === 'overall') {
          const data = await rankingApi.overall(
            type === 'all' ? undefined : { typeId: type },
          );
          setEntries(data.items);
          setActiveContest(null);
        } else {
          const data = await rankingApi.byContest(target);
          setEntries(data.items);
          setActiveContest(data.contest);
        }
      } catch (err) {
        if (silent) return;
        setEntries([]);
        setError(toErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const refreshContests = useCallback(async () => {
    try {
      const data = await contestApi.listAll();
      setContests(data.items);
    } catch {
      return;
    }
  }, []);

  useLiveData(() => {
    void refreshContests();
    void loadRanking(selection, typeFilter, true);
  });

  useEffect(() => {
    void loadRanking(selection, typeFilter);
  }, [selection, typeFilter, loadRanking]);

  const mode = selection === 'overall' ? 'overall' : 'contest';

  const typeOptions = useMemo(() => {
    const options: { value: TypeFilter; label: string }[] = [];
    const seen = new Set<number>();
    for (const contest of contests) {
      if (contest.typeId === null) continue;
      if (seen.has(contest.typeId)) continue;
      seen.add(contest.typeId);
      options.push({ value: contest.typeId, label: contest.typeName ?? `#${contest.typeId}` });
    }
    return options;
  }, [contests]);

  const hasUntypedContest = useMemo(
    () => contests.some((contest) => contest.typeId === null),
    [contests],
  );

  const typeFilteredContests = useMemo(() => {
    if (typeFilter === 'all') return contests;
    if (typeFilter === 'none') return contests.filter((contest) => contest.typeId === null);
    return contests.filter((contest) => contest.typeId === typeFilter);
  }, [contests, typeFilter]);

  const filteredGroups = useMemo(() => {
    const groups = new Map<string, Contest[]>();
    for (const contest of typeFilteredContests) {
      const key = contest.typeName ?? '未分类';
      const bucket = groups.get(key);
      if (bucket) {
        bucket.push(contest);
      } else {
        groups.set(key, [contest]);
      }
    }
    return [...groups.entries()];
  }, [typeFilteredContests]);

  const activeTypeLabel = useMemo(() => {
    if (typeFilter === 'all') return null;
    if (typeFilter === 'none') return '未分类';
    return typeOptions.find((option) => option.value === typeFilter)?.label ?? `#${typeFilter}`;
  }, [typeFilter, typeOptions]);

  const handleTypeChange = (value: TypeFilter) => {
    setTypeFilter(value);
    setKeyword('');
    if (value === 'all') {
      setSelection('overall');
      return;
    }
    if (selection === 'overall') return;
    const contest = contests.find((item) => item.id === selection);
    const matches =
      value === 'none' ? contest?.typeId === null : contest?.typeId === value;
    if (!matches) setSelection('overall');
  };

  const filteredEntries = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) return entries;
    return entries.filter((entry) => entry.name.toLowerCase().includes(normalized));
  }, [entries, keyword]);

  const toggleExpand = async (contestantId: number) => {
    if (expandedId === contestantId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(contestantId);
    setDetailError(null);
    if (details[contestantId]) return;
    setDetailLoadingId(contestantId);
    try {
      const data = await rankingApi.contestantContests(contestantId);
      setDetails((prev) => ({ ...prev, [contestantId]: data.items }));
    } catch (err) {
      setDetailError(toErrorMessage(err));
    } finally {
      setDetailLoadingId(null);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2 className="page-title">排行榜</h2>
          <p className="page-description">
            按分数从高到低排序，有分数且排名前十的选手上榜，未上榜选手同样列出。
          </p>
        </div>
        <div className="page-header__actions">
          <span className="pill">
            {mode === 'overall' ? (activeTypeLabel ? '类型总榜' : '总榜') : '单场榜'}
          </span>
        </div>
      </header>

      <section className="panel">
        <div className="toolbar">
          <div className="toolbar__group">
            <label className="field field--inline">
              <span className="field__label">类型</span>
              <select
                className="input"
                value={typeFilter === 'all' ? 'all' : typeFilter === 'none' ? 'none' : String(typeFilter)}
                onChange={(event) => {
                  const value = event.target.value;
                  handleTypeChange(value === 'all' ? 'all' : value === 'none' ? 'none' : Number(value));
                }}
              >
                <option value="all">全部类型</option>
                {typeOptions.map((option) => (
                  <option key={option.value} value={String(option.value)}>
                    {option.label}
                  </option>
                ))}
                {hasUntypedContest ? <option value="none">未分类</option> : null}
              </select>
            </label>
            <label className="field field--inline">
              <span className="field__label">比赛</span>
              <select
                className="input"
                value={selection === 'overall' ? 'overall' : String(selection)}
                disabled={typeFilter === 'all'}
                onChange={(event) => {
                  const value = event.target.value;
                  setSelection(value === 'overall' ? 'overall' : Number(value));
                  setKeyword('');
                }}
              >
                {typeFilter === 'all' ? (
                  <option value="overall">请先选择比赛类型</option>
                ) : (
                  <>
                    <option value="overall">总排行榜（{activeTypeLabel}）</option>
                    {filteredGroups.map(([typeName, items]) => (
                      <optgroup key={typeName} label={typeName}>
                        {items.map((contest) => (
                          <option key={contest.id} value={contest.id}>
                            {contest.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </>
                )}
              </select>
            </label>
            <label className="field field--inline">
              <span className="field__label">筛选</span>
              <input
                className="input"
                type="search"
                placeholder="搜索选手姓名"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </label>
          </div>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => void loadRanking(selection, typeFilter)}
            disabled={loading}
          >
            {loading ? '刷新中…' : '刷新数据'}
          </button>
        </div>

        {error ? (
          <Alert tone="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}

        {activeContest ? (
          <div className="contest-banner">
            <div className="contest-banner__main">
              {activeContest.typeName ? (
                <span className="type-badge">{activeContest.typeName}</span>
              ) : (
                <span className="type-badge type-badge--empty">未分类</span>
              )}
              <span className="contest-banner__title">{activeContest.name}</span>
            </div>
            <div className="contest-banner__meta">参赛 {activeContest.participantCount} 人</div>
          </div>
        ) : activeTypeLabel ? (
          <div className="contest-banner">
            <div className="contest-banner__main">
              {typeFilter === 'none' ? (
                <span className="type-badge type-badge--empty">未分类</span>
              ) : (
                <span className="type-badge">{activeTypeLabel}</span>
              )}
              <span className="contest-banner__title">类型总榜</span>
            </div>
            <div className="contest-banner__meta">共 {typeFilteredContests.length} 场比赛</div>
          </div>
        ) : null}

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-rank">排名</th>
                <th>选手</th>
                <th className="col-num">加了多少分</th>
                <th className="col-toggle" aria-label="参赛明细" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="table-state">
                    正在加载排名数据…
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="table-state">
                    {mode === 'overall'
                      ? activeTypeLabel
                        ? `「${activeTypeLabel}」类型下暂无录分记录，请先录入成绩。`
                        : '暂无选手，请先在「选手管理」中添加选手。'
                      : '该比赛暂无参赛选手，请先在「比赛管理」中选择参赛选手。'}
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const expanded = expandedId === entry.contestantId;
                  const items = details[entry.contestantId];
                  const rank = entry.rank;
                  const ranked = rank !== null;
                  return (
                    <Fragment key={entry.contestantId}>
                      <tr className={ranked && rank <= 3 ? 'row--top' : undefined}>
                        <td>
                          <span
                            className={
                              ranked
                                ? `rank-badge${rank <= 3 ? ` rank-badge--${rank}` : ''}`
                                : 'rank-badge rank-badge--none'
                            }
                          >
                            {ranked ? rank : '未上榜'}
                          </span>
                        </td>
                        <td>
                          <div className="contestant-cell">
                            <span className="avatar">{initials(entry.name)}</span>
                            <div>
                              <div className="contestant-cell__name">{entry.name}</div>
                              {entry.name !== entry.originName ? (
                                <div className="contestant-cell__meta">
                                  原名 {entry.originName}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="col-num col-strong">{entry.solved}</td>
                        <td className="col-toggle">
                          <button
                            type="button"
                            className={`row-toggle${expanded ? ' row-toggle--open' : ''}`}
                            aria-expanded={expanded}
                            aria-label={`展开 ${entry.name} 的参赛明细`}
                            onClick={() => void toggleExpand(entry.contestantId)}
                          >
                            <span className="row-toggle__icon" aria-hidden="true">
                              ▸
                            </span>
                          </button>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="row-detail">
                          <td colSpan={4}>
                            {detailError ? (
                              <Alert tone="error" onClose={() => setDetailError(null)}>
                                {detailError}
                              </Alert>
                            ) : detailLoadingId === entry.contestantId ? (
                              <div className="detail-state">正在加载参赛明细…</div>
                            ) : items && items.length > 0 ? (
                              <ul className="detail-list">
                                {items.map((item) => (
                                  <li key={item.contestId} className="detail-list__item">
                                    <span className="detail-list__name">
                                      {item.typeName ? (
                                        <span className="type-badge type-badge--sm">{item.typeName}</span>
                                      ) : (
                                        <span className="type-badge type-badge--sm type-badge--empty">
                                          未分类
                                        </span>
                                      )}
                                      <span className="detail-list__contest">{item.contestName}</span>
                                    </span>
                                    <span className="detail-list__side">
                                      {item.alias && item.alias !== item.contestantName ? (
                                        <span className="detail-list__person">
                                          本场名称 {item.alias}
                                        </span>
                                      ) : null}
                                      <span className="detail-list__score">加 {item.solved} 分</span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <div className="detail-state">该选手尚未参加任何比赛。</div>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}