import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Info, Loader2, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';

import { changeLogApi, contestApi, rankingApi } from '../api';
import { toErrorMessage } from '../api/http';
import { BoardCheatingLegend, BoardMedalLegend, BoardPoints, BoardRank, BoardStatus } from '../components/BoardResult';
import { placePointStandings } from '../utils/board-places';
import { ScoreChangeHistory } from '../components/ScoreChangeHistory';
import { useLiveData } from '../hooks/useLiveData';
import type { Contest, ContestantContestEntry, RankingEntry, ScoreChangeKind, ScoreChangeLog } from '../types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import '../styles/standings.css';

type Selection = 'overall' | number;
type TypeFilter = 'all' | number | 'none';
type LogKindFilter = 'all' | ScoreChangeKind;

function ContestHistory({ items }: { items: ContestantContestEntry[] }) {
  if (!items.length) return <p>该选手尚未参加任何比赛。</p>;
  return (
    <ul className="entry-contests" aria-label="个人参赛明细">
      {items.map((item) => (
        <li key={item.contestId} data-counted={item.counted}>
          <div className="entry-contest-copy">
            <div className="entry-contest-title">
              <Link to={`/details?contest=${item.contestId}`}>{item.contestName}</Link>
              <BoardStatus status={item.status} reason={item.statusReason} />
            </div>
            <div className="entry-meta">
              <span>{item.typeName ?? '未分类'}</span>
              {item.alias && item.alias !== item.contestantName && <span>本场名称：{item.alias}</span>}
              {!item.counted && <span>不计分</span>}
            </div>
          </div>
          <div className="entry-contest-points"><span>{item.counted ? '加分' : '记录分'}</span> <b><BoardPoints points={item.solved} contestStatus={item.status} /></b></div>
        </li>
      ))}
    </ul>
  );
}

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
  const [logs, setLogs] = useState<ScoreChangeLog[]>([]);
  const [logLoading, setLogLoading] = useState(true);
  const [logKeyword, setLogKeyword] = useState('');
  const [logKind, setLogKind] = useState<LogKindFilter>('all');

  const rankingRequest = useRef(0);
  const historyRequest = useRef(0);

  const loadLogs = useCallback(async (silent = false) => {
    if (!silent) setLogLoading(true);
    try {
      const data = await changeLogApi.list({
        search: logKeyword.trim() || undefined,
        kind: logKind === 'all' ? undefined : logKind,
        limit: 100,
      });
      setLogs(data.items);
    } catch (err) {
      if (!silent) toast.error(toErrorMessage(err));
    } finally {
      setLogLoading(false);
    }
  }, [logKeyword, logKind]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [loadLogs]);

  useEffect(() => {
    contestApi
      .listAll()
      .then((data) => setContests(data.items))
      .catch((err: unknown) => setError(toErrorMessage(err)));
  }, []);

  const loadRanking = useCallback(
    async (target: Selection, type: TypeFilter = 'all', silent = false) => {
      const request = ++rankingRequest.current;
      if (!silent) {
        historyRequest.current++;
        setLoading(true);
        setExpandedId(null);
        setDetails({});
        setDetailError(null);
      }
      setError(null);
      try {
        if (target === 'overall') {
          const data = await rankingApi.overall(type === 'all' ? undefined : { typeId: type });
          if (request !== rankingRequest.current) return;
          setEntries(data.items);
          setActiveContest(null);
        } else {
          const data = await rankingApi.byContest(target);
          if (request !== rankingRequest.current) return;
          setEntries(data.items);
          setActiveContest(data.contest);
        }
      } catch (err) {
        if (silent || request !== rankingRequest.current) return;
        setEntries([]);
        setError(toErrorMessage(err));
      } finally {
        if (request === rankingRequest.current) setLoading(false);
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
    void loadLogs(true);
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
    const matches = value === 'none' ? contest?.typeId === null : contest?.typeId === value;
    if (!matches) setSelection('overall');
  };

  const placedEntries = useMemo(() => placePointStandings(entries), [entries]);
  const filteredEntries = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) return placedEntries;
    return placedEntries.filter((entry) => [entry.name, entry.originName].some((name) => name.toLowerCase().includes(normalized)));
  }, [placedEntries, keyword]);

  const toggleExpand = async (contestantId: number) => {
    const request = ++historyRequest.current;
    if (expandedId === contestantId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(contestantId);
    setDetailError(null);
    if (details[contestantId]) {
      setDetailLoadingId(null);
      return;
    }
    setDetailLoadingId(contestantId);
    try {
      const data = await rankingApi.contestantContests(contestantId);
      if (request === historyRequest.current) setDetails((prev) => ({ ...prev, [contestantId]: data.items }));
    } catch (err) {
      if (request === historyRequest.current) setDetailError(toErrorMessage(err));
    } finally {
      if (request === historyRequest.current) setDetailLoadingId(null);
    }
  };

  const isOverall = mode === 'overall';
  const pickedContest = isOverall ? null : (activeContest?.id === selection ? activeContest : contests.find((item) => item.id === selection));
  const scope = isOverall ? (activeTypeLabel ? '类型总榜' : '总榜') : '单场榜';
  const title = isOverall ? (activeTypeLabel ? `${activeTypeLabel} · 积分榜` : '积分排行榜') : (pickedContest?.name ?? '单场积分榜');
  const hasQuery = Boolean(keyword.trim());
  const uncounted = entries.filter((entry) => !entry.counted).length;

  return (
    <div className="standings-page">
      <header className="standings-heading">
        <div>
          <h1>{title}</h1>
          <div className="standings-meta">
            <span className="board-scope">{scope}</span>
            {!isOverall && pickedContest?.typeName && <span>{pickedContest.typeName}</span>}
            {isOverall && <span><b>{typeFilteredContests.length}</b> 场比赛</span>}
            {!loading && !error && <span><b>{entries.length}</b> 位选手</span>}
          </div>
        </div>
        <div className="standings-actions">
          {!isOverall && (
            <Button asChild variant="outline" className="board-action">
              <Link to={`/details?contest=${selection}`}>逐题榜 <ArrowUpRight size={14} aria-hidden="true" /></Link>
            </Button>
          )}
          <Button type="button" variant="outline" className="board-action" onClick={() => void loadRanking(selection, typeFilter)} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} aria-hidden="true" />刷新
          </Button>
        </div>
      </header>

      <section className="board-panel standings-panel" aria-label={title}>
        <div className="standings-filters">
          <div className="board-filter">
            <label htmlFor="standings-type">比赛类型</label>
            <Select value={String(typeFilter)} onValueChange={(value) => handleTypeChange(value === 'all' || value === 'none' ? value : Number(value))}>
              <SelectTrigger id="standings-type" className="board-field"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                {typeOptions.map((option) => <SelectItem key={option.value} value={String(option.value)}>{option.label}</SelectItem>)}
                {hasUntypedContest && <SelectItem value="none">未分类</SelectItem>}
              </SelectContent>
            </Select>
          </div>
          <div className="board-filter">
            <label htmlFor="standings-contest">榜单范围</label>
            <Select value={String(selection)} disabled={typeFilter === 'all'} onValueChange={(value) => { setSelection(value === 'overall' ? 'overall' : Number(value)); setKeyword(''); }}>
              <SelectTrigger id="standings-contest" className="board-field"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="overall">{typeFilter === 'all' ? '总榜 · 先选类型' : '该类型总榜'}</SelectItem>
                {filteredGroups.map(([group, items]) => (
                  <SelectGroup key={group}><SelectLabel>{group}</SelectLabel>
                    {items.map((contest) => <SelectItem key={contest.id} value={String(contest.id)}>{contest.name}</SelectItem>)}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="board-filter standings-search">
            <label htmlFor="standings-name">选手检索</label>
            <div className="board-search"><Search size={15} aria-hidden="true" />
              <Input id="standings-name" type="search" placeholder="搜索选手姓名" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
            </div>
          </div>
        </div>
        {error && <Alert variant="destructive" className="standings-error"><AlertDescription>{error}</AlertDescription></Alert>}

        <table className="standings-table" aria-busy={loading}>
          <caption className="sr-only">{title}，{isOverall ? '按积分从高到低排序' : '按比赛原始成绩排列，不计分选手保留原位'}</caption>
          <colgroup><col className="col-place" /><col /><col className="col-stat" /><col className="col-stat" /><col className="col-points" /><col className="col-expand" /></colgroup>
          <thead><tr>
            <th scope="col" className="place">排名<small lang="en">Rank</small></th>
            <th scope="col">选手<small lang="en">Contestant</small></th>
            <th scope="col" className="stat number">过题<small lang="en">Solved</small></th>
            <th scope="col" className="stat number">罚时<small lang="en">Penalty</small></th>
            <th scope="col" className="number points-head" aria-sort={isOverall ? 'descending' : undefined}>{isOverall ? '总积分' : '本场加分'}<small lang="en">Points</small></th>
            <th scope="col" className="expand-cell"><span className="sr-only">参赛明细</span></th>
          </tr></thead>
          <tbody>
            {loading || filteredEntries.length === 0 ? (
              <tr><td colSpan={6} className="board-empty" role="status">
                {loading ? <span><Loader2 className="animate-spin" size={17} />正在加载排名数据…</span> : error ? '暂时无法显示排名。' : hasQuery ? (
                  <span>没有找到匹配的选手。<button type="button" className="board-text-link" onClick={() => setKeyword('')}>清除搜索</button></span>
                ) : isOverall ? '当前榜单暂无选手。' : '该比赛暂无参赛选手。'}
              </td></tr>
            ) : filteredEntries.map((entry) => {
              const contestStatus = isOverall ? undefined : entry.status;
              const expanded = expandedId === entry.contestantId;
              const items = details[entry.contestantId];
              const panelId = `contestant-history-${entry.contestantId}`;
              return (
                <Fragment key={entry.contestantId}>
                  <tr className="standing-row" data-counted={entry.counted} data-expanded={expanded}>
                    <td className="place"><BoardRank place={entry.place} contestStatus={contestStatus} /></td>
                    <td className="standing-person">
                      <div className="standing-identity"><strong>{entry.name}</strong></div>
                      <div className="entry-meta">
                        <BoardStatus status={entry.status} reason={entry.statusReason} />
                        {!entry.counted && <span>不计分</span>}
                        {entry.name !== entry.originName && <span>原名 {entry.originName}</span>}
                        <span className="standing-mobile-stats">{entry.acCount} 题 · 罚时 {entry.penalty}</span>
                      </div>
                    </td>
                    <td className="stat number standing-solved">{entry.acCount}</td>
                    <td className="stat number standing-penalty">{entry.penalty}</td>
                    <td className="number standing-points"><b><BoardPoints points={entry.solved} contestStatus={contestStatus} /></b>
                      {isOverall && entry.adjustment !== 0 && <small>含调整 {entry.adjustment > 0 ? '+' : ''}{entry.adjustment}</small>}
                    </td>
                    <td className="expand-cell"><Button type="button" size="icon" variant="ghost" className="board-icon-button" aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}
                      aria-label={`${expanded ? '收起' : '展开'} ${entry.name} 的参赛明细`} onClick={() => void toggleExpand(entry.contestantId)}><ChevronRight size={16} /></Button></td>
                  </tr>
                  {expanded && <tr className="entry-detail-row" id={panelId}><td colSpan={6}>
                    <div className="entry-detail"><h2>参赛明细</h2>
                      {detailError ? <Alert variant="destructive"><AlertDescription>{detailError}</AlertDescription></Alert>
                        : detailLoadingId === entry.contestantId ? <p role="status">正在加载参赛明细…</p>
                        : <ContestHistory items={items ?? []} />}
                    </div>
                  </td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        <div className="standings-foot">
          <span><Info size={14} aria-hidden="true" />{isOverall ? '按总积分排名，含手动调整，同分并列。' : '按原始赛果排列，积分相同者并列；虚线数字为不计分选手的原位置。'}</span>
          {entries.length > 0 && !loading && !error && <BoardMedalLegend />}
          {!isOverall && !loading && !error && entries.some((entry) => entry.status === 'cheating') && <BoardCheatingLegend />}
          {!loading && !error && (hasQuery ? <span role="status">显示 {filteredEntries.length} / {entries.length} 位选手</span> : uncounted > 0 ? <span>{uncounted} 位选手不计分</span> : null)}
        </div>
      </section>

      <ScoreChangeHistory logs={logs} loading={logLoading} query={logKeyword} kind={logKind} onQuery={setLogKeyword} onKind={setLogKind} onRefresh={() => void loadLogs()} />
    </div>
  );
}
