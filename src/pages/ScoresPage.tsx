import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { contestApi, contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import { Alert } from '../components/Alert';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useLiveData } from '../hooks/useLiveData';
import type { BulkResultItemInput, Contest, ContestResult, ContestType } from '../types';

type Notice = { tone: 'success' | 'error' | 'info'; text: string };

interface DraftRow {
  solved: string;
  alias: string;
}

const EMPTY_DRAFT: DraftRow = { solved: '', alias: '' };

function buildDrafts(results: ContestResult[]): Record<number, DraftRow> {
  const drafts: Record<number, DraftRow> = {};
  for (const result of results) {
    drafts[result.id] = { solved: String(result.solved), alias: result.alias ?? '' };
  }
  return drafts;
}

function isSolvedValid(draft: DraftRow | undefined): boolean {
  const raw = draft?.solved.trim() ?? '';
  if (raw === '') return true;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 && value <= 100;
}

function solvedValue(draft: DraftRow | undefined, fallback: number): number {
  const raw = draft?.solved.trim() ?? '';
  if (raw === '') return 0;
  const value = Number(raw);
  return Number.isInteger(value) ? value : fallback;
}

function aliasValue(draft: DraftRow | undefined): string | null {
  const trimmed = draft?.alias.trim() ?? '';
  return trimmed ? trimmed : null;
}

export function ScoresPage() {
  const [contests, setContests] = useState<Contest[]>([]);
  const [contestTypes, setContestTypes] = useState<ContestType[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [results, setResults] = useState<ContestResult[]>([]);
  const [drafts, setDrafts] = useState<Record<number, DraftRow>>({});
  const [loadingContests, setLoadingContests] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [keyword, setKeyword] = useState('');
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState<number | null>(null);

  const solvedRefs = useRef(new Map<number, HTMLInputElement>());

  const loadContests = useCallback(async (silent = false) => {
    if (!silent) setLoadingContests(true);
    try {
      const [contestResponse, typeResponse] = await Promise.all([
        contestApi.listAll(),
        contestTypeApi.list(),
      ]);
      setContests(contestResponse.items);
      setContestTypes(typeResponse.items);
    } catch (error) {
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      if (!silent) setLoadingContests(false);
    }
  }, []);

  const loadResults = useCallback(async (contestId: number, silent = false) => {
    if (!silent) setLoadingResults(true);
    try {
      const response = await contestApi.results(contestId);
      setResults(response.items);
      setDrafts(buildDrafts(response.items));
    } catch (error) {
      if (silent) return;
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setLoadingResults(false);
    }
  }, []);

  useEffect(() => {
    void loadContests();
  }, [loadContests]);

  useEffect(() => {
    if (selectedId === null && contests.length > 0) {
      setSelectedId(contests[0].id);
    }
  }, [contests, selectedId]);

  useEffect(() => {
    if (selectedId === null) {
      setResults([]);
      setDrafts({});
      return;
    }
    void loadResults(selectedId);
  }, [selectedId, loadResults]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const sortedResults = useMemo(
    () => [...results].sort((a, b) => a.displayName.localeCompare(b.displayName, 'zh-CN')),
    [results],
  );

  const isDirty = useCallback(
    (result: ContestResult) => {
      const draft = drafts[result.id];
      if (!draft) return false;
      return (
        draft.solved.trim() !== String(result.solved) ||
        draft.alias.trim() !== (result.alias ?? '')
      );
    },
    [drafts],
  );

  const dirtyResults = useMemo(
    () => sortedResults.filter((result) => isDirty(result)),
    [sortedResults, isDirty],
  );

  const dirtyIds = useMemo(() => new Set(dirtyResults.map((item) => item.id)), [dirtyResults]);

  const liveStateRef = useRef({ selectedId, dirty: false, saving: false });
  useEffect(() => {
    liveStateRef.current = { selectedId, dirty: dirtyResults.length > 0, saving };
  }, [selectedId, dirtyResults, saving]);

  useLiveData(() => {
    void loadContests(true);
    const state = liveStateRef.current;
    if (state.selectedId === null || state.dirty || state.saving) return;
    void loadResults(state.selectedId, true);
  });

  const visibleResults = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return sortedResults.filter((result) => {
      if (onlyEmpty && solvedValue(drafts[result.id], result.solved) > 0) return false;
      if (!query) return true;
      return (
        result.displayName.toLowerCase().includes(query) ||
        result.contestantName.toLowerCase().includes(query)
      );
    });
  }, [sortedResults, drafts, keyword, onlyEmpty]);

  const summary = useMemo(() => {
    let total = 0;
    let scored = 0;
    let invalid = 0;
    for (const result of results) {
      const draft = drafts[result.id];
      if (!isSolvedValid(draft)) {
        invalid += 1;
        continue;
      }
      const value = solvedValue(draft, result.solved);
      total += value;
      if (value > 0) scored += 1;
    }
    return { total, scored, invalid, count: results.length };
  }, [results, drafts]);

  const groups = useMemo(() => {
    const map = new Map<string, Contest[]>();
    for (const type of contestTypes) map.set(type.name, []);
    for (const contest of contests) {
      const key = contest.typeName ?? '未分类';
      const list = map.get(key);
      if (list) {
        list.push(contest);
      } else {
        map.set(key, [contest]);
      }
    }
    return [...map.entries()].filter(([, list]) => list.length > 0);
  }, [contests, contestTypes]);

  const selectedContest = useMemo(
    () => contests.find((contest) => contest.id === selectedId) ?? null,
    [contests, selectedId],
  );

  const updateDraft = (resultId: number, patch: Partial<DraftRow>) => {
    setDrafts((current) => ({
      ...current,
      [resultId]: { ...(current[resultId] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const moveFocus = (resultId: number, direction: 1 | -1) => {
    const index = visibleResults.findIndex((item) => item.id === resultId);
    if (index === -1) return;
    const next = visibleResults[index + direction];
    if (!next) return;
    const input = solvedRefs.current.get(next.id);
    if (input) {
      input.focus();
      input.select();
    }
  };

  const handleSelect = (contestId: number) => {
    if (contestId === selectedId) return;
    if (dirtyResults.length > 0) {
      setPendingSwitch(contestId);
      return;
    }
    setSelectedId(contestId);
    setKeyword('');
    setOnlyEmpty(false);
  };

  const handleSave = async () => {
    if (selectedId === null) return;
    if (summary.invalid > 0) {
      setNotice({
        tone: 'error',
        text: `有 ${summary.invalid} 位选手的加分不是 0-100 的整数，请修正后再保存`,
      });
      return;
    }
    if (dirtyResults.length === 0) {
      setNotice({ tone: 'info', text: '没有需要保存的修改' });
      return;
    }

    const items: BulkResultItemInput[] = dirtyResults.map((result) => ({
      resultId: result.id,
      solved: solvedValue(drafts[result.id], result.solved),
      alias: aliasValue(drafts[result.id]),
    }));

    setSaving(true);
    try {
      const response = await contestApi.bulkUpdateResults(selectedId, items);
      setResults(response.items);
      setDrafts(buildDrafts(response.items));
      setNotice({ tone: 'success', text: `已保存 ${items.length} 位选手的成绩` });
      void loadContests(true);
    } catch (error) {
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2 className="page-title">加分管理</h2>
          <p className="page-description">
            选择一场比赛后集中录入全部选手的加分。左侧列表显示每场比赛的录入进度，
            右侧支持直接修改别名与分数，一次保存全部改动。
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="button button--ghost"
            onClick={() => void loadContests()}
            disabled={loadingContests}
          >
            {loadingContests ? '刷新中…' : '刷新比赛'}
          </button>
        </div>
      </header>

      {notice ? (
        <Alert tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}

      <div className="score-layout">
        <aside className="panel score-sidebar">
          <div className="score-sidebar__head">
            <h3 className="section-title">选择比赛</h3>
            <span className="toolbar__hint">共 {contests.length} 场</span>
          </div>

          {loadingContests ? (
            <p className="form-hint">正在加载比赛…</p>
          ) : contests.length === 0 ? (
            <p className="form-hint">
              还没有比赛，请先到「比赛管理」创建比赛，并使用「参赛选手」按钮添加选手。
            </p>
          ) : (
            <div className="score-groups">
              {groups.map(([typeName, list]) => (
                <div key={typeName} className="score-group">
                  <span className="score-group__title">
                    {typeName}
                    <span className="score-group__count">{list.length}</span>
                  </span>
                  {list.map((contest) => {
                    const percent =
                      contest.participantCount === 0
                        ? 0
                        : Math.round((contest.scoredCount / contest.participantCount) * 100);
                    const done =
                      contest.participantCount > 0 &&
                      contest.scoredCount === contest.participantCount;
                    return (
                      <button
                        key={contest.id}
                        type="button"
                        className={`score-contest${
                          contest.id === selectedId ? ' score-contest--active' : ''
                        }`}
                        onClick={() => handleSelect(contest.id)}
                      >
                        <span className="score-contest__row">
                          <span className="score-contest__name">{contest.name}</span>
                          <span
                            className={`score-contest__progress-text${
                              done ? ' score-contest__progress-text--done' : ''
                            }`}
                          >
                            {contest.scoredCount}/{contest.participantCount}
                          </span>
                        </span>
                        <span className="score-progress">
                          <span className="score-progress__bar" style={{ width: `${percent}%` }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </aside>

        <section className="panel score-panel">
          {selectedContest === null ? (
            <p className="table-state">请先在左侧选择一场比赛。</p>
          ) : (
            <>
              <div className="score-panel__head">
                <div>
                  <h3 className="section-title">{selectedContest.name}</h3>
                  <div className="score-panel__tags">
                    {selectedContest.typeName ? (
                      <span className="type-badge">{selectedContest.typeName}</span>
                    ) : (
                      <span className="type-badge type-badge--empty">未分类</span>
                    )}
                    <span className="cell-muted">共 {summary.count} 位选手</span>
                  </div>
                </div>
                <div className="score-summary">
                  <span className="summary-chip">
                    <span className="summary-chip__label">已录入</span>
                    <span className="summary-chip__value">
                      {summary.scored}/{summary.count}
                    </span>
                  </span>
                  <span className="summary-chip">
                    <span className="summary-chip__label">合计加分</span>
                    <span className="summary-chip__value">{summary.total}</span>
                  </span>
                  <span className="summary-chip">
                    <span className="summary-chip__label">平均</span>
                    <span className="summary-chip__value">
                      {summary.count ? (summary.total / summary.count).toFixed(1) : '0.0'}
                    </span>
                  </span>
                </div>
              </div>

              <div className="toolbar">
                <div className="toolbar__group">
                  <div className="score-search">
                    <input
                      className="input input--sm"
                      type="search"
                      placeholder="搜索选手或别名"
                      value={keyword}
                      onChange={(event) => setKeyword(event.target.value)}
                    />
                  </div>
                  <label className="field field--inline">
                    <input
                      type="checkbox"
                      checked={onlyEmpty}
                      onChange={(event) => setOnlyEmpty(event.target.checked)}
                    />
                    <span className="field__label">只看未录入</span>
                  </label>
                </div>
                <div className="toolbar__group">
                  <button
                    type="button"
                    className="button button--ghost button--sm"
                    onClick={() => setDrafts(buildDrafts(results))}
                    disabled={saving || dirtyResults.length === 0}
                  >
                    撤销修改
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() => void handleSave()}
                    disabled={saving || dirtyResults.length === 0}
                  >
                    {saving
                      ? '保存中…'
                      : dirtyResults.length > 0
                        ? `保存 ${dirtyResults.length} 条修改`
                        : '已是最新'}
                  </button>
                </div>
              </div>

              <div className="table-wrapper score-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="col-index">#</th>
                      <th>选手</th>
                      <th className="col-alias">本场别名</th>
                      <th className="col-num">加分</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingResults ? (
                      <tr>
                        <td colSpan={4} className="table-state">
                          正在加载成绩…
                        </td>
                      </tr>
                    ) : visibleResults.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="table-state">
                          {results.length === 0
                            ? '该比赛还没有参赛选手，请到「比赛管理」使用「参赛选手」按钮添加。'
                            : '没有符合条件的选手。'}
                        </td>
                      </tr>
                    ) : (
                      visibleResults.map((result, index) => {
                        const draft = drafts[result.id] ?? EMPTY_DRAFT;
                        const dirty = dirtyIds.has(result.id);
                        return (
                          <tr key={result.id} className={dirty ? 'row--dirty' : undefined}>
                            <td className="col-index cell-muted">{index + 1}</td>
                            <td>
                              <span className="col-strong">{result.contestantName}</span>
                              {result.alias ? (
                                <span className="cell-muted score-display">
                                  排行榜显示「{result.alias}」
                                </span>
                              ) : null}
                            </td>
                            <td>
                              <input
                                className="input input--sm"
                                value={draft.alias}
                                placeholder={result.contestantName}
                                onChange={(event) =>
                                  updateDraft(result.id, { alias: event.target.value })
                                }
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    solvedRefs.current.get(result.id)?.focus();
                                  }
                                }}
                              />
                            </td>
                            <td className="col-num">
                              <input
                                ref={(element) => {
                                  if (element) {
                                    solvedRefs.current.set(result.id, element);
                                  } else {
                                    solvedRefs.current.delete(result.id);
                                  }
                                }}
                                className={`input input--compact${
                                  isSolvedValid(draft) ? '' : ' input--invalid'
                                }`}
                                value={draft.solved}
                                inputMode="numeric"
                                onChange={(event) =>
                                  updateDraft(result.id, { solved: event.target.value })
                                }
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' || event.key === 'ArrowDown') {
                                    event.preventDefault();
                                    moveFocus(result.id, 1);
                                  } else if (event.key === 'ArrowUp') {
                                    event.preventDefault();
                                    moveFocus(result.id, -1);
                                  }
                                }}
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <p className="form-hint">
                提示：在「加分」输入框按 Enter 或 ↓ 可跳到下一位选手，↑ 返回上一位；别名留空时排行榜显示选手原名。
              </p>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={pendingSwitch !== null}
        title="放弃未保存的修改？"
        message="当前比赛还有未保存的成绩修改，切换比赛会丢失这些改动。"
        confirmText="放弃并切换"
        onCancel={() => setPendingSwitch(null)}
        onConfirm={() => {
          if (pendingSwitch !== null) {
            setSelectedId(pendingSwitch);
            setKeyword('');
            setOnlyEmpty(false);
          }
          setPendingSwitch(null);
        }}
      />
    </div>
  );
}