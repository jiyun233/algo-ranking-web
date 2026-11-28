import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquarePlus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';

import { contestApi, contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import { PageHeader } from '../components/page-header';
import { ScoreAdjustmentsPanel } from '../components/ScoreAdjustmentsPanel';
import { useLiveData } from '../hooks/useLiveData';
import type {
  BulkResultItemInput,
  Contest,
  ContestResult,
  ContestType,
  ResultStatus,
  ResultStatusInput,
} from '../types';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { RESULT_STATUS_LABELS } from '../utils/format';
import { cn, formatScore, rankTypeLabel } from '@/lib/utils';

interface DraftRow {
  solved: string;
  alias: string;
}

const EMPTY_DRAFT: DraftRow = { solved: '', alias: '' };

const STATUS_OPTIONS: { value: ResultStatus; label: string }[] = [
  { value: 'normal', label: RESULT_STATUS_LABELS.normal },
  { value: 'cheating', label: RESULT_STATUS_LABELS.cheating },
  { value: 'violation', label: RESULT_STATUS_LABELS.violation },
  { value: 'absent', label: RESULT_STATUS_LABELS.absent },
  { value: 'withdrawn', label: RESULT_STATUS_LABELS.withdrawn },
  { value: 'other', label: RESULT_STATUS_LABELS.other },
];

const SCORE_TAG_PRESETS = ['作弊扣分', '违规调整', '补录', '修正'];
const CUSTOM_SCORE_TAG = '其他';

const PLATFORM_LABEL: Record<Contest['platform'], string> = {
  manual: '手动录入',
  codeforces: 'Codeforces',
  atcoder: 'AtCoder',
  nowcoder: '牛客',
};

interface ScoreMarkState {
  tag: string;
  customTag: string;
  reason: string;
}

interface ReasonDialogState {
  result: ContestResult;
  status: ResultStatus;
  counted: boolean;
  reason: string;
}

function buildDrafts(results: ContestResult[]): Record<number, DraftRow> {
  const drafts: Record<number, DraftRow> = {};
  for (const result of results) {
    drafts[result.id] = {
      solved: String(result.baseScore ?? result.solved),
      alias: result.alias ?? '',
    };
  }
  return drafts;
}

/** 编辑框里显示的分数：手动录入比赛是基础分，导入比赛是最终分 */
function editableScore(result: ContestResult): number {
  return result.baseScore ?? result.solved;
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
  const [tab, setTab] = useState<'scores' | 'adjustments'>('scores');
  const [contests, setContests] = useState<Contest[]>([]);
  const [contestTypes, setContestTypes] = useState<ContestType[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [results, setResults] = useState<ContestResult[]>([]);
  const [drafts, setDrafts] = useState<Record<number, DraftRow>>({});
  const [loadingContests, setLoadingContests] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusSavingId, setStatusSavingId] = useState<number | null>(null);
  const [keyword, setKeyword] = useState('');
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState<number | null>(null);
  const [scoreMark, setScoreMark] = useState<ScoreMarkState | null>(null);
  const [reasonDialog, setReasonDialog] = useState<ReasonDialogState | null>(null);
  const [multiplierDraft, setMultiplierDraft] = useState('1');
  const [savingMultiplier, setSavingMultiplier] = useState(false);
  const [liveKey, setLiveKey] = useState(0);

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

  const selectedContest = useMemo(
    () => contests.find((contest) => contest.id === selectedId) ?? null,
    [contests, selectedId],
  );

  const isDirty = useCallback(
    (result: ContestResult) => {
      const draft = drafts[result.id];
      if (!draft) return false;
      return (
        draft.solved.trim() !== String(editableScore(result)) ||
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
    setLiveKey((current) => current + 1);
    void loadContests(true);
    const state = liveStateRef.current;
    if (state.selectedId === null || state.dirty || state.saving) return;
    void loadResults(state.selectedId, true);
  });

  const visibleResults = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return sortedResults.filter((result) => {
      if (onlyEmpty && solvedValue(drafts[result.id], editableScore(result)) > 0) return false;
      if (!query) return true;
      return (
        result.displayName.toLowerCase().includes(query) ||
        result.contestantName.toLowerCase().includes(query)
      );
    });
  }, [sortedResults, drafts, keyword, onlyEmpty]);

  const summary = useMemo(() => {
    const multiplier = selectedContest?.scoreMultiplier ?? 1;
    const isManual = selectedContest?.platform === 'manual';
    let total = 0;
    let scored = 0;
    let invalid = 0;
    let uncounted = 0;
    for (const result of results) {
      if (!result.counted) uncounted += 1;
      const draft = drafts[result.id];
      if (!isSolvedValid(draft)) {
        invalid += 1;
        continue;
      }
      const base = solvedValue(draft, editableScore(result));
      // 手动录入比赛按基础分 × 倍率计入排行榜
      const value = isManual ? Math.round(base * multiplier) : base;
      total += value;
      if (value > 0) scored += 1;
    }
    return { total, scored, invalid, count: results.length, uncounted };
  }, [results, drafts, selectedContest]);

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

  useEffect(() => {
    setMultiplierDraft(String(selectedContest?.scoreMultiplier ?? 1));
  }, [selectedContest?.id, selectedContest?.scoreMultiplier]);

  /** 修改本场加分倍率并让后端按新倍率重排名次加分 */
  const saveMultiplier = async () => {
    if (!selectedContest) return;
    const value = Number(multiplierDraft);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      toast.error('加分倍率需要是 0 到 100 之间的数字');
      return;
    }
    setSavingMultiplier(true);
    try {
      const updated = await contestApi.updateScoreMultiplier(selectedContest.id, value);
      setContests((current) =>
        current.map((contest) => (contest.id === updated.id ? updated : contest)),
      );
      toast.success(`已将本场加分倍率设为 ${updated.scoreMultiplier}`);
      await refreshResults();
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSavingMultiplier(false);
    }
  };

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

  /** 刷新成绩但保留尚未保存的编辑内容 */
  const refreshResults = useCallback(async () => {
    if (selectedId === null) return;
    try {
      const response = await contestApi.results(selectedId);
      const pending: Record<number, DraftRow> = {};
      for (const result of results) {
        if (isDirty(result) && drafts[result.id]) pending[result.id] = drafts[result.id];
      }
      setResults(response.items);
      setDrafts({ ...buildDrafts(response.items), ...pending });
    } catch {
      // 状态已保存成功，刷新失败时保持当前数据即可
    }
  }, [selectedId, results, drafts, isDirty]);

  /** 即时保存选手状态与是否计分 */
  const saveStatus = useCallback(
    async (result: ContestResult, patch: Partial<ResultStatusInput>) => {
      if (selectedId === null) return;
      setStatusSavingId(result.id);
      try {
        const updated = await contestApi.updateResultStatus(selectedId, result.id, {
          status: patch.status ?? result.status,
          statusReason: patch.statusReason !== undefined ? patch.statusReason : result.statusReason,
          counted: patch.counted ?? result.counted,
        });
        setResults((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        toast.success(`已更新「${result.contestantName}」的参赛状态`);
        // 标记不计入后后端会重排本场加分，这里同步刷新分数
        await refreshResults();
      } catch (error) {
        toast.error(toErrorMessage(error));
      } finally {
        setStatusSavingId(null);
      }
    },
    [selectedId, refreshResults],
  );

  const openReasonDialog = (result: ContestResult, status?: ResultStatus) => {
    setReasonDialog({
      result,
      status: status ?? result.status,
      counted: result.counted,
      reason: result.statusReason ?? '',
    });
  };

  const confirmReasonDialog = async () => {
    if (!reasonDialog) return;
    const reason = reasonDialog.reason.trim();
    if (reasonDialog.status === 'other' && !reason) {
      toast.error('状态选择「其他」时请填写说明');
      return;
    }
    await saveStatus(reasonDialog.result, {
      status: reasonDialog.status,
      statusReason: reason || null,
      counted: reasonDialog.counted,
    });
    setReasonDialog(null);
  };

  const handleStatusChange = (result: ContestResult, value: ResultStatus) => {
    if (value === 'other') {
      openReasonDialog(result, 'other');
      return;
    }
    void saveStatus(result, { status: value });
  };

  const commitSave = async (mark: { tag: string; reason: string } | null) => {
    if (selectedId === null) return;

    const items: BulkResultItemInput[] = dirtyResults.map((result) => {
      const solved = solvedValue(drafts[result.id], editableScore(result));
      const scoreChanged = solved !== editableScore(result);
      return {
        resultId: result.id,
        solved,
        alias: aliasValue(drafts[result.id]),
        ...(scoreChanged && mark ? { scoreTag: mark.tag, scoreReason: mark.reason } : {}),
      };
    });

    setSaving(true);
    try {
      const response = await contestApi.bulkUpdateResults(selectedId, items);
      setResults(response.items);
      setDrafts(buildDrafts(response.items));
      setScoreMark(null);
      toast.success(`已保存 ${items.length} 位选手的成绩`);
      void loadContests(true);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    if (selectedId === null) return;
    if (summary.invalid > 0) {
      toast.error(`有 ${summary.invalid} 位选手的加分不是 0-10000 的整数，请修正后再保存`);
      return;
    }
    if (dirtyResults.length === 0) {
      toast.info('没有需要保存的修改');
      return;
    }

    const scoreChanged = dirtyResults.some(
      (result) => solvedValue(drafts[result.id], editableScore(result)) !== editableScore(result),
    );
    if (scoreChanged) {
      // 改分必须有标签与理由，先弹窗收集
      setScoreMark({ tag: SCORE_TAG_PRESETS[0], customTag: '', reason: '' });
      return;
    }

    void commitSave(null);
  };

  const confirmScoreMark = () => {
    if (!scoreMark) return;
    const tag = scoreMark.tag === CUSTOM_SCORE_TAG ? scoreMark.customTag.trim() : scoreMark.tag;
    if (!tag) {
      toast.error('请填写或选择改分标签');
      return;
    }
    const reason = scoreMark.reason.trim();
    if (!reason) {
      toast.error('请填写改分理由');
      return;
    }
    void commitSave({ tag, reason });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="加分管理"
        description="选择一场比赛后集中录入全部选手的加分与状态：修改分数必须注明标签与理由，标记为「不计分」的场次不会计入总榜，并在榜单中减淡显示。"
      >
        <Button variant="outline" onClick={() => void loadContests()} disabled={loadingContests}>
          {loadingContests ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {loadingContests ? '刷新中…' : '刷新比赛'}
        </Button>
      </PageHeader>

      <Tabs value={tab} onValueChange={(value) => setTab(value as 'scores' | 'adjustments')}>
        <TabsList>
          <TabsTrigger value="scores">比赛加分</TabsTrigger>
          <TabsTrigger value="adjustments">积分调整</TabsTrigger>
        </TabsList>

        <TabsContent value="scores">
          <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
            <Card className="gap-3 py-5 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto">
              <CardHeader className="px-5">
                <CardTitle className="flex items-baseline justify-between gap-2 text-base">
                  选择比赛
                  <span className="text-muted-foreground text-xs font-normal">
                    共 {contests.length} 场
                  </span>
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
                          {selectedContest.platform !== 'manual' ? (
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {PLATFORM_LABEL[selectedContest.platform]} #
                              {selectedContest.externalId}
                            </Badge>
                          ) : null}
                          {rankTypeLabel(
                            selectedContest.rankType,
                            selectedContest.scoreBased,
                          ) ? (
                            <Badge variant="outline" className="text-[11px]">
                              {rankTypeLabel(selectedContest.rankType, selectedContest.scoreBased)}
                            </Badge>
                          ) : null}
                          <span className="text-muted-foreground text-xs">
                            共 {summary.count} 位选手
                          </span>
                          {summary.uncounted > 0 ? (
                            <Badge variant="outline" className="text-[11px]">
                              {summary.uncounted} 人不计分
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: '已录入', value: `${summary.scored}/${summary.count}` },
                          { label: '合计加分', value: summary.total },
                          {
                            label: '平均',
                            value: summary.count
                              ? (summary.total / summary.count).toFixed(1)
                              : '0.0',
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
                        <div className="bg-muted/50 flex items-center gap-1.5 rounded-md border px-3 py-1.5">
                          <span className="text-muted-foreground text-[11px]">本场倍率</span>
                          <Input
                            className="h-7 w-16 px-1.5 text-right text-sm tabular-nums"
                            value={multiplierDraft}
                            inputMode="decimal"
                            aria-label="本场加分倍率"
                            onChange={(event) => setMultiplierDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void saveMultiplier();
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={
                              savingMultiplier ||
                              multiplierDraft.trim() ===
                                String(selectedContest.scoreMultiplier)
                            }
                            onClick={() => void saveMultiplier()}
                          >
                            {savingMultiplier ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              '保存'
                            )}
                          </Button>
                        </div>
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
                        onClick={handleSave}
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
                          <TableHead className="w-[160px]">本场别名</TableHead>
                          <TableHead className="w-[80px] text-right">
                            {selectedContest.scoreBased ? '总分' : '过题'}
                          </TableHead>
                          <TableHead className="w-[70px] text-right">罚时</TableHead>
                          <TableHead className="w-[150px]">状态</TableHead>
                          <TableHead className="w-[64px] text-center">计入</TableHead>
                          <TableHead className="w-[110px] pr-5 text-right">加分</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loadingResults ? (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="text-muted-foreground h-32 text-center"
                            >
                              <span className="inline-flex items-center gap-2">
                                <Loader2 className="size-4 animate-spin" />
                                正在加载成绩…
                              </span>
                            </TableCell>
                          </TableRow>
                        ) : visibleResults.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={8}
                              className="text-muted-foreground h-32 text-center"
                            >
                              {results.length === 0
                                ? '该比赛还没有参赛选手，请到「比赛管理」使用「参赛选手」按钮添加。'
                                : '没有符合条件的选手。'}
                            </TableCell>
                          </TableRow>
                        ) : (
                          visibleResults.map((result, index) => {
                            const draft = drafts[result.id] ?? EMPTY_DRAFT;
                            const dirty = dirtyIds.has(result.id);
                            const baseValue = solvedValue(draft, editableScore(result));
                            const showFinal =
                              selectedContest.platform === 'manual' &&
                              selectedContest.scoreMultiplier !== 1 &&
                              isSolvedValid(draft);
                            return (
                              <TableRow
                                key={result.id}
                                className={cn(
                                  dirty && 'bg-amber-50/70 dark:bg-amber-500/10',
                                  !result.counted && 'opacity-60',
                                )}
                              >
                                <TableCell className="text-muted-foreground pl-5 tabular-nums">
                                  {index + 1}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium">{result.contestantName}</span>
                                    {result.source === 'import' ? (
                                      <Badge variant="outline" className="text-[10px]">
                                        {PLATFORM_LABEL[selectedContest.platform]}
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
                                  {result.source === 'import'
                                    ? selectedContest.scoreBased
                                      ? formatScore(result.totalScore)
                                      : result.acCount
                                    : '—'}
                                </TableCell>
                                <TableCell className="text-muted-foreground text-right tabular-nums">
                                  {result.source === 'import' ? result.penalty : '—'}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1">
                                    <Select
                                      value={result.status}
                                      disabled={statusSavingId === result.id}
                                      onValueChange={(value) =>
                                        handleStatusChange(result, value as ResultStatus)
                                      }
                                    >
                                      <SelectTrigger
                                        className={cn(
                                          'h-7 w-[88px] text-xs',
                                          result.status !== 'normal' &&
                                            'border-amber-500/60 text-amber-700 dark:text-amber-400',
                                        )}
                                      >
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {STATUS_OPTIONS.map((option) => (
                                          <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7"
                                      aria-label="填写状态备注"
                                      disabled={statusSavingId === result.id}
                                      onClick={() => openReasonDialog(result)}
                                    >
                                      {statusSavingId === result.id ? (
                                        <Loader2 className="size-3.5 animate-spin" />
                                      ) : (
                                        <MessageSquarePlus className="size-3.5" />
                                      )}
                                    </Button>
                                  </div>
                                  {result.statusReason ? (
                                    <div
                                      className="text-muted-foreground mt-1 max-w-[140px] truncate text-[11px]"
                                      title={result.statusReason}
                                    >
                                      {result.statusReason}
                                    </div>
                                  ) : null}
                                </TableCell>
                                <TableCell className="text-center">
                                  <Checkbox
                                    checked={result.counted}
                                    disabled={statusSavingId === result.id}
                                    onCheckedChange={(value) =>
                                      void saveStatus(result, { counted: value === true })
                                    }
                                  />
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
                                  {showFinal ? (
                                    <div className="text-muted-foreground mt-1 text-[11px] tabular-nums">
                                      ×{selectedContest.scoreMultiplier} ={' '}
                                      {Math.round(baseValue * selectedContest.scoreMultiplier)}
                                    </div>
                                  ) : null}
                                  {result.scoreTag ? (
                                    <div
                                      className="text-muted-foreground mt-1 truncate text-[11px]"
                                      title={result.scoreReason ?? undefined}
                                    >
                                      已标注：{result.scoreTag}
                                    </div>
                                  ) : null}
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  <p className="text-muted-foreground px-5 text-xs">
                    提示：在「加分」输入框按 Enter 或 ↓ 可跳到下一位选手，↑ 返回上一位；手动录入的比赛填写的是基础分，保存时按本场倍率折算；修改分数保存时会要求填写改分标签与理由；标记为「不计分」后会自动按剩余计分选手重排本场加分（带改分标签的人工分值保持不变），该场不计入总榜并在榜单中减淡显示。
                  </p>
                </>
              )}
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="adjustments">
          <ScoreAdjustmentsPanel refreshKey={liveKey} />
        </TabsContent>
      </Tabs>

      {/* 改分标签与理由 */}
      <Dialog
        open={scoreMark !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setScoreMark(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>填写改分标签与理由</DialogTitle>
            <DialogDescription>
              本次有分数变动，请选择标签并说明原因（例如作弊扣分），保存后会记录在成绩上。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">标签</span>
              <Select
                value={scoreMark?.tag ?? SCORE_TAG_PRESETS[0]}
                onValueChange={(value) =>
                  setScoreMark((current) => (current ? { ...current, tag: value } : current))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCORE_TAG_PRESETS.map((tag) => (
                    <SelectItem key={tag} value={tag}>
                      {tag}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_SCORE_TAG}>{CUSTOM_SCORE_TAG}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {scoreMark?.tag === CUSTOM_SCORE_TAG ? (
              <div className="grid gap-1.5">
                <Label htmlFor="custom-score-tag">自定义标签</Label>
                <Input
                  id="custom-score-tag"
                  placeholder="例如：补录漏记的分数"
                  value={scoreMark?.customTag ?? ''}
                  onChange={(event) =>
                    setScoreMark((current) =>
                      current ? { ...current, customTag: event.target.value } : current,
                    )
                  }
                />
              </div>
            ) : null}
            <div className="grid gap-1.5">
              <Label htmlFor="score-reason">理由</Label>
              <Textarea
                id="score-reason"
                placeholder="例如：赛后判定该选手作弊，取消本场成绩"
                value={scoreMark?.reason ?? ''}
                onChange={(event) =>
                  setScoreMark((current) =>
                    current ? { ...current, reason: event.target.value } : current,
                  )
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setScoreMark(null)}
              disabled={saving}
            >
              取消
            </Button>
            <Button type="button" onClick={confirmScoreMark} disabled={saving}>
              {saving ? '保存中…' : '确认并保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 状态与备注 */}
      <Dialog
        open={reasonDialog !== null}
        onOpenChange={(open) => {
          if (!open && statusSavingId === null) setReasonDialog(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reasonDialog ? `「${reasonDialog.result.contestantName}」的状态与备注` : '状态与备注'}
            </DialogTitle>
            <DialogDescription>
              可以标记作弊、违规、缺席等状态，并决定该场是否计入积分。选择「其他」时必须填写说明。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">状态</span>
              <Select
                value={reasonDialog?.status ?? 'normal'}
                onValueChange={(value) =>
                  setReasonDialog((current) =>
                    current ? { ...current, status: value as ResultStatus } : current,
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Label className="gap-2 text-sm font-normal">
              <Checkbox
                checked={reasonDialog?.counted ?? true}
                onCheckedChange={(value) =>
                  setReasonDialog((current) =>
                    current ? { ...current, counted: value === true } : current,
                  )
                }
              />
              计入积分（取消后该场不计分，榜单中减淡显示）
            </Label>
            <div className="grid gap-1.5">
              <Label htmlFor="status-reason">备注 / 理由</Label>
              <Textarea
                id="status-reason"
                placeholder="例如：C 题期间被判定抄袭他人代码"
                value={reasonDialog?.reason ?? ''}
                onChange={(event) =>
                  setReasonDialog((current) =>
                    current ? { ...current, reason: event.target.value } : current,
                  )
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReasonDialog(null)}
              disabled={statusSavingId !== null}
            >
              取消
            </Button>
            <Button
              type="button"
              onClick={() => void confirmReasonDialog()}
              disabled={statusSavingId !== null}
            >
              {statusSavingId !== null ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
