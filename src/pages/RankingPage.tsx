import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

import { changeLogApi, contestApi, rankingApi } from '../api';
import { toErrorMessage } from '../api/http';
import { PageHeader } from '../components/page-header';
import { useLiveData } from '../hooks/useLiveData';
import type {
  Contest,
  ContestantContestEntry,
  RankingEntry,
  ScoreChangeKind,
  ScoreChangeLog,
} from '../types';
import { formatDateTime, initials, resultStatusText } from '../utils/format';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

type Selection = 'overall' | number;
type TypeFilter = 'all' | number | 'none';
type LogKindFilter = 'all' | ScoreChangeKind;

const LOG_KIND_LABELS: Record<ScoreChangeKind, string> = {
  contest: '比赛改分',
  adjustment: '积分调整',
  total: '设置总分',
};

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
      if (!silent) {
        setLoading(true);
        setExpandedId(null);
        setDetails({});
        setDetailError(null);
      }
      setError(null);
      try {
        if (target === 'overall') {
          const data = await rankingApi.overall(type === 'all' ? undefined : { typeId: type });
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

  const emptyHint =
    mode === 'overall'
      ? activeTypeLabel
        ? `「${activeTypeLabel}」类型下暂无录分记录，请先录入成绩。`
        : '暂无选手，请先在「选手管理」中添加选手。'
      : '该比赛暂无参赛选手，请先在「比赛管理」中选择参赛选手。';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="排行榜"
        description="按分数从高到低排序，有分数且排名前十的选手上榜，未上榜选手同样列出。不计入积分的场次在该场榜单与明细中减淡显示。"
      >
        <Badge variant="secondary">
          {mode === 'overall' ? (activeTypeLabel ? '类型总榜' : '总榜') : '单场榜'}
        </Badge>
      </PageHeader>

      <Card className="gap-4 py-5">
        <CardContent className="px-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">类型</span>
              <Select
                value={typeFilter === 'all' ? 'all' : typeFilter === 'none' ? 'none' : String(typeFilter)}
                onValueChange={(value) =>
                  handleTypeChange(
                    value === 'all' ? 'all' : value === 'none' ? 'none' : Number(value),
                  )
                }
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="选择类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部类型</SelectItem>
                  {typeOptions.map((option) => (
                    <SelectItem key={option.value} value={String(option.value)}>
                      {option.label}
                    </SelectItem>
                  ))}
                  {hasUntypedContest ? <SelectItem value="none">未分类</SelectItem> : null}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">比赛</span>
              <Select
                value={selection === 'overall' ? 'overall' : String(selection)}
                disabled={typeFilter === 'all'}
                onValueChange={(value) => {
                  setSelection(value === 'overall' ? 'overall' : Number(value));
                  setKeyword('');
                }}
              >
                <SelectTrigger className="w-[240px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="overall">
                    {typeFilter === 'all' ? '请先选择比赛类型' : `总排行榜（${activeTypeLabel}）`}
                  </SelectItem>
                  {filteredGroups.map(([groupName, items]) => (
                    <SelectGroup key={groupName}>
                      <SelectLabel>{groupName}</SelectLabel>
                      {items.map((contest) => (
                        <SelectItem key={contest.id} value={String(contest.id)}>
                          {contest.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">筛选</span>
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
                <Input
                  type="search"
                  placeholder="搜索选手姓名"
                  className="w-[200px] pl-8"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                />
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="ml-auto"
              onClick={() => void loadRanking(selection, typeFilter)}
              disabled={loading}
            >
              {loading ? <Loader2 className="animate-spin" /> : null}
              {loading ? '刷新中…' : '刷新数据'}
            </Button>
          </div>

          {error ? (
            <Alert variant="destructive" className="mt-4">
              <AlertDescription className="flex items-center justify-between gap-3">
                <span>{error}</span>
                <Button variant="ghost" size="sm" onClick={() => setError(null)}>
                  关闭
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {activeContest ? (
            <div className="bg-muted/40 mt-4 flex flex-col gap-1 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-2">
                {activeContest.typeName ? (
                  <Badge variant="secondary">{activeContest.typeName}</Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground">
                    未分类
                  </Badge>
                )}
                <span className="text-sm font-semibold">{activeContest.name}</span>
              </div>
              <span className="text-muted-foreground text-xs">
                参赛 {activeContest.participantCount} 人
              </span>
            </div>
          ) : activeTypeLabel ? (
            <div className="bg-muted/40 mt-4 flex flex-col gap-1 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-2">
                {typeFilter === 'none' ? (
                  <Badge variant="outline" className="text-muted-foreground">
                    未分类
                  </Badge>
                ) : (
                  <Badge variant="secondary">{activeTypeLabel}</Badge>
                )}
                <span className="text-sm font-semibold">类型总榜</span>
              </div>
              <span className="text-muted-foreground text-xs">
                共 {typeFilteredContests.length} 场比赛
              </span>
            </div>
          ) : null}
        </CardContent>

        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[90px] pl-5">排名</TableHead>
                <TableHead>选手</TableHead>
                {mode === 'contest' ? (
                  <TableHead className="text-right">过题</TableHead>
                ) : null}
                {mode === 'contest' ? (
                  <TableHead className="text-right">罚时</TableHead>
                ) : null}
                <TableHead className="text-right">
                  {mode === 'overall' ? '总分（含调整）' : '加了多少分'}
                </TableHead>
                <TableHead className="w-[56px] pr-5 text-right">明细</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={mode === 'contest' ? 6 : 4}
                    className="text-muted-foreground h-32 text-center"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin" />
                      正在加载排名数据…
                    </span>
                  </TableCell>
                </TableRow>
              ) : filteredEntries.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={mode === 'contest' ? 6 : 4}
                    className="text-muted-foreground h-32 text-center"
                  >
                    {emptyHint}
                  </TableCell>
                </TableRow>
              ) : (
                filteredEntries.map((entry) => {
                  const expanded = expandedId === entry.contestantId;
                  const items = details[entry.contestantId];
                  const rank = entry.rank;
                  const ranked = rank !== null;
                  return (
                    <Fragment key={entry.contestantId}>
                      <TableRow className={cn(!entry.counted && 'opacity-50')}>
                        <TableCell className="pl-5">
                          {!entry.counted ? (
                            <Badge variant="outline" className="text-muted-foreground">
                              不计分
                            </Badge>
                          ) : ranked ? (
                            <Badge
                              variant={rank <= 3 ? 'default' : 'secondary'}
                              className="min-w-9 justify-center tabular-nums"
                            >
                              {rank}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">
                              未上榜
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                              {initials(entry.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-medium">{entry.name}</span>
                                {entry.status !== 'normal' ? (
                                  <Badge
                                    variant="outline"
                                    className="border-amber-500/60 text-[10px] text-amber-700 dark:text-amber-400"
                                    title={entry.statusReason ?? undefined}
                                  >
                                    {resultStatusText(entry.status, entry.statusReason)}
                                  </Badge>
                                ) : null}
                              </div>
                              {entry.name !== entry.originName ? (
                                <div className="text-muted-foreground text-xs">
                                  原名 {entry.originName}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </TableCell>
                        {mode === 'contest' ? (
                          <TableCell className="text-muted-foreground text-right tabular-nums">
                            {entry.acCount}
                          </TableCell>
                        ) : null}
                        {mode === 'contest' ? (
                          <TableCell className="text-muted-foreground text-right tabular-nums">
                            {entry.penalty}
                          </TableCell>
                        ) : null}
                        <TableCell className="text-right font-semibold tabular-nums">
                          {entry.solved}
                          {entry.adjustment !== 0 ? (
                            <div className="text-muted-foreground text-[11px] font-normal">
                              含调整 {entry.adjustment > 0 ? `+${entry.adjustment}` : entry.adjustment}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-expanded={expanded}
                            aria-label={`展开 ${entry.name} 的参赛明细`}
                            onClick={() => void toggleExpand(entry.contestantId)}
                          >
                            <ChevronRight
                              className={cn('transition-transform', expanded && 'rotate-90')}
                            />
                          </Button>
                        </TableCell>
                      </TableRow>

                      {expanded ? (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell
                            colSpan={mode === 'contest' ? 6 : 4}
                            className="px-5 py-4"
                          >
                            {detailError ? (
                              <Alert variant="destructive">
                                <AlertDescription className="flex items-center justify-between gap-3">
                                  <span>{detailError}</span>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDetailError(null)}
                                  >
                                    关闭
                                  </Button>
                                </AlertDescription>
                              </Alert>
                            ) : detailLoadingId === entry.contestantId ? (
                              <span className="text-muted-foreground inline-flex items-center gap-2 text-sm">
                                <Loader2 className="size-4 animate-spin" />
                                正在加载参赛明细…
                              </span>
                            ) : items && items.length > 0 ? (
                              <ul className="flex flex-col gap-2">
                                {items.map((item) => (
                                  <li
                                    key={item.contestId}
                                    className={cn(
                                      'bg-background flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2',
                                      !item.counted && 'opacity-50',
                                    )}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      {item.typeName ? (
                                        <Badge variant="secondary" className="shrink-0">
                                          {item.typeName}
                                        </Badge>
                                      ) : (
                                        <Badge
                                          variant="outline"
                                          className="text-muted-foreground shrink-0"
                                        >
                                          未分类
                                        </Badge>
                                      )}
                                      <span className="truncate text-sm font-medium">
                                        {item.contestName}
                                      </span>
                                      {item.status !== 'normal' ? (
                                        <Badge
                                          variant="outline"
                                          className="border-amber-500/60 text-[10px] text-amber-700 dark:text-amber-400"
                                          title={item.statusReason ?? undefined}
                                        >
                                          {resultStatusText(item.status, item.statusReason)}
                                        </Badge>
                                      ) : null}
                                      {!item.counted ? (
                                        <Badge variant="outline" className="text-[10px]">
                                          不计分
                                        </Badge>
                                      ) : null}
                                    </span>
                                    <span className="flex items-center gap-3">
                                      {item.alias && item.alias !== item.contestantName ? (
                                        <span className="text-muted-foreground text-xs">
                                          本场名称 {item.alias}
                                        </span>
                                      ) : null}
                                      <span className="text-sm font-semibold tabular-nums">
                                        加 {item.solved} 分
                                      </span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-muted-foreground text-sm">
                                该选手尚未参加任何比赛。
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Card className="gap-4 py-5">
        <CardContent className="flex flex-wrap items-end justify-between gap-3 px-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">分数变动记录</h2>
            <p className="text-muted-foreground text-xs">
              比赛改分、积分调整与直接设置总分的操作都会留痕，可按选手、比赛或标签查询。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                type="search"
                placeholder="搜索选手 / 比赛 / 标签"
                className="h-8 w-[200px] pl-8"
                value={logKeyword}
                onChange={(event) => setLogKeyword(event.target.value)}
              />
            </div>
            <Select
              value={logKind}
              onValueChange={(value) => setLogKind(value as LogKindFilter)}
            >
              <SelectTrigger className="h-8 w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                <SelectItem value="contest">比赛改分</SelectItem>
                <SelectItem value="adjustment">积分调整</SelectItem>
                <SelectItem value="total">设置总分</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              disabled={logLoading}
              onClick={() => void loadLogs()}
            >
              {logLoading ? <Loader2 className="animate-spin" /> : null}
              刷新
            </Button>
          </div>
        </CardContent>

        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[150px] pl-5">时间</TableHead>
                <TableHead className="w-[140px]">选手</TableHead>
                <TableHead className="w-[100px]">类型</TableHead>
                <TableHead className="w-[200px]">变动</TableHead>
                <TableHead className="w-[110px]">标签</TableHead>
                <TableHead className="pr-5">理由</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logLoading && logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin" />
                      正在加载变动记录…
                    </span>
                  </TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">
                    暂无分数变动记录。
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => {
                  const target =
                    log.kind === 'contest' ? (log.contestName ?? '该场比赛') : '总分';
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-muted-foreground pl-5 text-xs tabular-nums">
                        {formatDateTime(log.createdAt)}
                      </TableCell>
                      <TableCell className="font-medium">{log.contestantName}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[11px]">
                          {LOG_KIND_LABELS[log.kind]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-muted-foreground">{target}</span>
                          <span className="tabular-nums">
                            {log.oldPoints} → {log.newPoints}
                          </span>
                          <span
                            className={cn(
                              'font-semibold tabular-nums',
                              log.delta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400',
                            )}
                          >
                            {log.delta > 0 ? `+${log.delta}` : log.delta}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {log.tag ? (
                          <Badge variant="outline" className="text-[11px]">
                            {log.tag}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground pr-5 text-xs">
                        {log.reason ?? '—'}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
