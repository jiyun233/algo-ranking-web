import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';

import { contestApi, contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import { PageHeader } from '../components/page-header';
import { useLiveData } from '../hooks/useLiveData';
import type { BulkResultItemInput, Contest, ContestResult, ContestType } from '../types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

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
  return Number.isInteger(value) && value >= 0 && value <= 10000;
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
      toast.error(toErrorMessage(error));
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
      toast.error(toErrorMessage(error));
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

  const sortedResults = useMemo(
    () => [...results].sort((a, b) => a.displayName.localeCompare(b.displayName, 'zh-CN')),
    [results],
  );

  const isDirty = useCallback(
    (result: ContestResult) => {
      const draft = drafts[result.id];
      if (!draft) return false;
      return (
        draft.solved.trim() !== String(result.solved) || draft.alias.trim() !== (result.alias ?? '')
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
      toast.error(`有 ${summary.invalid} 位选手的加分不是 0-10000 的整数，请修正后再保存`);
      return;
    }
    if (dirtyResults.length === 0) {
      toast.info('没有需要保存的修改');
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
      toast.success(`已保存 ${items.length} 位选手的成绩`);
      void loadContests(true);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="加分管理"
        description="选择一场比赛后集中录入全部选手的加分。左侧列表显示每场比赛的录入进度，右侧支持直接修改别名与分数，一次保存全部改动。"
      >
        <Button variant="outline" onClick={() => void loadContests()} disabled={loadingContests}>
          {loadingContests ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {loadingContests ? '刷新中…' : '刷新比赛'}
        </Button>
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="gap-3 py-5 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto">
          <CardHeader className="px-5">
            <CardTitle className="flex items-baseline justify-between gap-2 text-base">
              选择比赛
              <span className="text-muted-foreground text-xs font-normal">共 {contests.length} 场</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-3">
            {loadingContests ? (
              <p className="text-muted-foreground flex items-center gap-2 px-2 text-sm">
                <Loader2 className="size-4 animate-spin" />
                正在加载比赛…
              </p>
            ) : contests.length === 0 ? (
              <p className="text-muted-foreground px-2 text-sm">
                还没有比赛，请先到「比赛管理」创建比赛，并使用「参赛选手」按钮添加选手。
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {groups.map(([typeName, list]) => (
                  <div key={typeName} className="flex flex-col gap-1.5">
                    <div className="text-muted-foreground flex items-center gap-2 px-2 text-[11px] font-semibold tracking-wide">
                      {typeName}
                      <span className="bg-muted text-muted-foreground rounded-full border px-1.5 text-[10px]">
                        {list.length}
                      </span>
                    </div>
                    {list.map((contest) => {
                      const percent =
                        contest.participantCount === 0
                          ? 0
                          : Math.round((contest.scoredCount / contest.participantCount) * 100);
                      const done =
                        contest.participantCount > 0 &&
                        contest.scoredCount === contest.participantCount;
                      const active = contest.id === selectedId;
                      return (
                        <Button
                          key={contest.id}
                          type="button"
                          variant={active ? 'secondary' : 'ghost'}
                          className={cn(
                            'h-auto w-full flex-col items-stretch gap-1.5 px-3 py-2 text-left',
                            active && 'border-primary/30 border',
                          )}
                          onClick={() => handleSelect(contest.id)}
                        >
                          <span className="flex w-full items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium">{contest.name}</span>
                            <span
                              className={cn(
                                'text-muted-foreground shrink-0 text-[11px] font-semibold tabular-nums',
                                done && 'text-emerald-600 dark:text-emerald-400',
                              )}
                            >
                              {contest.scoredCount}/{contest.participantCount}
                            </span>
                          </span>
                          <span className="bg-muted block h-1 w-full overflow-hidden rounded-full">
                            <span
                              className="bg-primary block h-full rounded-full transition-[width]"
                              style={{ width: `${percent}%` }}
                            />
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-4 py-5">
          {selectedContest === null ? (
            <CardContent className="px-5">
              <p className="text-muted-foreground py-16 text-center text-sm">
                请先在左侧选择一场比赛。
              </p>
            </CardContent>
          ) : (
            <>
              <CardHeader className="gap-3 px-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2">
                    <CardTitle className="text-base">{selectedContest.name}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedContest.typeName ? (
                        <Badge variant="secondary">{selectedContest.typeName}</Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          未分类
                        </Badge>
                      )}
                      {selectedContest.platform === 'codeforces' ? (
                        <Badge variant="outline" className="font-mono text-[11px]">
                          Codeforces #{selectedContest.externalId}
                        </Badge>
                      ) : null}
                      <span className="text-muted-foreground text-xs">
                        共 {summary.count} 位选手
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: '已录入', value: `${summary.scored}/${summary.count}` },
                      { label: '合计加分', value: summary.total },
                      {
                        label: '平均',
                        value: summary.count ? (summary.total / summary.count).toFixed(1) : '0.0',
                      },
                    ].map((chip) => (
                      <div
                        key={chip.label}
                        className="bg-muted/50 flex items-baseline gap-2 rounded-md border px-3 py-1.5"
                      >
                        <span className="text-muted-foreground text-[11px]">{chip.label}</span>
                        <span className="text-sm font-semibold tabular-nums">{chip.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="flex flex-wrap items-center justify-between gap-3 px-5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
                    <Input
                      type="search"
                      placeholder="搜索选手或别名"
                      className="h-8 w-[200px] pl-8"
                      value={keyword}
                      onChange={(event) => setKeyword(event.target.value)}
                    />
                  </div>
                  <Label className="gap-2 text-sm font-normal">
                    <Checkbox
                      checked={onlyEmpty}
                      onCheckedChange={(value) => setOnlyEmpty(value === true)}
                    />
                    只看未录入
                  </Label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDrafts(buildDrafts(results))}
                    disabled={saving || dirtyResults.length === 0}
                  >
                    撤销修改
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving || dirtyResults.length === 0}
                  >
                    {saving ? <Loader2 className="animate-spin" /> : null}
                    {saving
                      ? '保存中…'
                      : dirtyResults.length > 0
                        ? `保存 ${dirtyResults.length} 条修改`
                        : '已是最新'}
                  </Button>
                </div>
              </CardContent>

              <div className="overflow-x-auto border-t">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[52px] pl-5">#</TableHead>
                      <TableHead>选手</TableHead>
                      <TableHead className="w-[180px]">本场别名</TableHead>
                      <TableHead className="w-[80px] text-right">过题</TableHead>
                      <TableHead className="w-[90px] text-right">罚时</TableHead>
                      <TableHead className="w-[110px] pr-5 text-right">加分</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingResults ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-muted-foreground h-32 text-center">
                          <span className="inline-flex items-center gap-2">
                            <Loader2 className="size-4 animate-spin" />
                            正在加载成绩…
                          </span>
                        </TableCell>
                      </TableRow>
                    ) : visibleResults.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-muted-foreground h-32 text-center">
                          {results.length === 0
                            ? '该比赛还没有参赛选手，请到「比赛管理」使用「参赛选手」按钮添加。'
                            : '没有符合条件的选手。'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleResults.map((result, index) => {
                        const draft = drafts[result.id] ?? EMPTY_DRAFT;
                        const dirty = dirtyIds.has(result.id);
                        return (
                          <TableRow
                            key={result.id}
                            className={cn(dirty && 'bg-amber-50/70 dark:bg-amber-500/10')}
                          >
                            <TableCell className="text-muted-foreground pl-5 tabular-nums">
                              {index + 1}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{result.contestantName}</span>
                                {result.source === 'import' ? (
                                  <Badge variant="outline" className="text-[10px]">
                                    Codeforces
                                  </Badge>
                                ) : null}
                              </div>
                              {result.alias ? (
                                <div className="text-muted-foreground text-xs">
                                  排行榜显示「{result.alias}」
                                </div>
                              ) : null}
                            </TableCell>
                            <TableCell>
                              <Input
                                className="h-8"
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
                            </TableCell>
                            <TableCell className="text-muted-foreground text-right tabular-nums">
                              {result.source === 'import' ? result.acCount : '—'}
                            </TableCell>
                            <TableCell className="text-muted-foreground text-right tabular-nums">
                              {result.source === 'import' ? result.penalty : '—'}
                            </TableCell>
                            <TableCell className="pr-5 text-right">
                              <Input
                                ref={(element) => {
                                  if (element) {
                                    solvedRefs.current.set(result.id, element);
                                  } else {
                                    solvedRefs.current.delete(result.id);
                                  }
                                }}
                                className="ml-auto h-8 w-20 text-right tabular-nums"
                                value={draft.solved}
                                inputMode="numeric"
                                aria-invalid={!isSolvedValid(draft)}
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
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              <p className="text-muted-foreground px-5 text-xs">
                提示：在「加分」输入框按 Enter 或 ↓ 可跳到下一位选手，↑ 返回上一位；别名留空时排行榜显示选手原名。
              </p>
            </>
          )}
        </Card>
      </div>

      <AlertDialog
        open={pendingSwitch !== null}
        onOpenChange={(open) => {
          if (!open) setPendingSwitch(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放弃未保存的修改？</AlertDialogTitle>
            <AlertDialogDescription>
              当前比赛还有未保存的成绩修改，切换比赛会丢失这些改动。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingSwitch !== null) {
                  setSelectedId(pendingSwitch);
                  setKeyword('');
                  setOnlyEmpty(false);
                }
                setPendingSwitch(null);
              }}
            >
              放弃并切换
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
