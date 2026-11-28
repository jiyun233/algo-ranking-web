import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil, RefreshCw, Settings2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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

import { contestApi } from '../api';
import { toErrorMessage } from '../api/http';
import { PageHeader } from '../components/page-header';
import { useLiveData } from '../hooks/useLiveData';
import type { Contest, ContestDetail, ContestDetailCell, ContestDetailRow } from '../types';
import { resultStatusText } from '../utils/format';
import { cn, formatScore, rankTypeLabel } from '@/lib/utils';

const PLATFORM_LABEL: Record<Contest['platform'], string> = {
  manual: '手动录入',
  codeforces: 'Codeforces',
  atcoder: 'AtCoder',
  nowcoder: '牛客',
};

function formatMinutes(seconds: number | null): string {
  if (seconds === null) return '';
  return String(Math.floor(seconds / 60));
}

function ProblemCell({ cell }: { cell: ContestDetailCell }) {
  if (cell.solved) {
    return (
      <div className="rounded bg-emerald-500/15 px-1.5 py-1 text-center text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
        {formatMinutes(cell.timeSeconds)}
        {cell.attempts > 0 ? (
          <span className="ml-0.5 text-[10px] opacity-70">+{cell.attempts}</span>
        ) : null}
      </div>
    );
  }
  if (cell.attempts > 0) {
    return (
      <div className="rounded bg-rose-500/10 px-1.5 py-1 text-center text-xs text-rose-600 tabular-nums dark:text-rose-300">
        −{cell.attempts}
      </div>
    );
  }
  return <div className="text-muted-foreground/30 text-center text-xs">·</div>;
}

interface RowEditorState {
  row: ContestDetailRow;
  items: { label: string; solved: boolean; minutes: string; attempts: string }[];
}

interface DetailsPageProps {
  /** 仅管理后台开启编辑能力，公开页面只读 */
  editable?: boolean;
}

export function DetailsPage({ editable = false }: DetailsPageProps) {
  const [contests, setContests] = useState<Contest[]>([]);
  const [contestId, setContestId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ContestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelsInput, setLabelsInput] = useState('');
  const [editor, setEditor] = useState<RowEditorState | null>(null);
  const [enriching, setEnriching] = useState(false);

  const loadContests = useCallback(async () => {
    try {
      const result = await contestApi.listAll();
      setContests(result.items);
      setContestId((current) => current ?? result.items[0]?.id ?? null);
    } catch (error) {
      toast.error(toErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    void loadContests();
  }, [loadContests]);

  const loadDetail = useCallback(
    async (id: number, silent = false) => {
      if (!silent) setLoading(true);
      try {
        setDetail(await contestApi.detail(id));
      } catch (error) {
        if (!silent) toast.error(toErrorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (contestId === null) return;
    void loadDetail(contestId);
  }, [contestId, loadDetail]);

  useLiveData(() => {
    void loadContests();
    if (contestId !== null) void loadDetail(contestId, true);
  });

  const problems = detail?.problems ?? [];
  const rows = detail?.rows ?? [];
  const hasProblemDetails = rows.some((row) =>
    row.cells.some((cell) => cell.solved || cell.attempts > 0),
  );

  const enrichDetails = async () => {
    if (contestId === null) return;
    setEnriching(true);
    try {
      const result = await contestApi.enrich(contestId);
      toast.success(
        result.started ? '已开始后台补全逐题数据，完成后会自动刷新' : '补全任务正在进行中，请稍候',
      );
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setEnriching(false);
    }
  };

  const openLabels = () => {
    const current = problems.map((problem) => problem.label).join(',');
    setLabelsInput(current || 'A,B,C,D,E,F,G,H');
    setLabelsOpen(true);
  };

  const saveLabels = async () => {
    if (contestId === null) return;
    const labels = labelsInput
      .split(/[,，\s]+/)
      .map((label) => label.trim())
      .filter(Boolean);
    if (labels.length === 0) {
      toast.error('请填写题目标识，例如 A,B,C,D');
      return;
    }
    setSaving(true);
    try {
      setDetail(await contestApi.saveProblems(contestId, labels));
      toast.success(`已保存 ${labels.length} 道题目`);
      setLabelsOpen(false);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (row: ContestDetailRow) => {
    setEditor({
      row,
      items: row.cells.map((cell) => ({
        label: cell.label,
        solved: cell.solved,
        minutes: cell.timeSeconds === null ? '' : String(Math.floor(cell.timeSeconds / 60)),
        attempts: String(cell.attempts),
      })),
    });
  };

  const saveEditor = async () => {
    if (!editor || contestId === null) return;
    setSaving(true);
    try {
      setDetail(
        await contestApi.saveProblemResult(
          contestId,
          editor.row.resultId,
          editor.items.map((item) => ({
            label: item.label,
            solved: item.solved,
            attempts: Number(item.attempts) || 0,
            timeSeconds: item.solved && item.minutes !== '' ? Number(item.minutes) * 60 : null,
          })),
        ),
      );
      toast.success(`已保存「${editor.row.name}」的题目明细`);
      setEditor(null);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="比赛明细"
        description="按比赛查看每位参赛选手的逐题通过情况：绿色表示通过（数字为用时分钟，+n 为失败次数），红色表示未通过（数字为失败次数）。"
      >
        <div className="flex items-center gap-2">
          {editable && detail ? (
            <>
              <Button type="button" variant="outline" onClick={openLabels}>
                <Settings2 />
                设置题目
              </Button>
              {detail.contest.platform === 'atcoder' ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={enriching}
                  onClick={() => void enrichDetails()}
                >
                  {enriching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  补全逐题数据
                </Button>
              ) : null}
            </>
          ) : null}
          <Select
            value={contestId === null ? '' : String(contestId)}
            onValueChange={(value) => setContestId(Number(value))}
          >
            <SelectTrigger className="w-[320px]">
              <SelectValue placeholder="选择比赛" />
            </SelectTrigger>
            <SelectContent>
              {contests.map((contest) => (
                <SelectItem key={contest.id} value={String(contest.id)}>
                  {contest.name}
                  {contest.typeName ? ` · ${contest.typeName}` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PageHeader>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2">
          {detail ? (
            <>
              {detail.contest.typeName ? (
                <Badge variant="secondary">{detail.contest.typeName}</Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  未分类
                </Badge>
              )}
              {detail.contest.platform !== 'manual' ? (
                <Badge variant="outline" className="font-mono text-[11px]">
                  {PLATFORM_LABEL[detail.contest.platform]} #{detail.contest.externalId}
                </Badge>
              ) : null}
              {rankTypeLabel(detail.contest.rankType, detail.contest.scoreBased) ? (
                <Badge variant="outline" className="text-[11px]">
                  {rankTypeLabel(detail.contest.rankType, detail.contest.scoreBased)}
                </Badge>
              ) : null}
              {detail.contest.scoreMultiplier !== 1 ? (
                <Badge variant="outline" className="text-[11px]">
                  加分倍率 ×{detail.contest.scoreMultiplier}
                </Badge>
              ) : null}
              <span className="text-muted-foreground text-xs">
                共 {rows.length} 位参赛选手 · {problems.length} 道题目
              </span>
              {detail.contest.platform === 'atcoder' && rows.length > 0 && !hasProblemDetails ? (
                <span className="text-muted-foreground text-xs">
                  · 逐题数据待补全{editable ? '，可点右上角「补全逐题数据」' : ''}
                </span>
              ) : null}
            </>
          ) : null}
        </CardContent>

        <CardContent>
          {loading ? (
            <div className="text-muted-foreground flex h-40 items-center justify-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" />
              正在加载比赛明细…
            </div>
          ) : !detail ? (
            <div className="text-muted-foreground flex h-40 items-center justify-center text-sm">
              请选择一场比赛
            </div>
          ) : rows.length === 0 ? (
            <div className="text-muted-foreground flex h-40 items-center justify-center text-sm">
              该比赛还没有参赛选手
            </div>
          ) : problems.length === 0 ? (
            <div className="text-muted-foreground flex h-40 flex-col items-center justify-center gap-2 text-sm">
              <span>该比赛还没有题目明细</span>
              {editable ? (
                <Button type="button" variant="outline" size="sm" onClick={openLabels}>
                  <Settings2 />
                  设置题目
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="bg-background sticky left-0 z-10 min-w-[140px]">
                      选手
                    </TableHead>
                    {problems.map((problem) => (
                      <TableHead
                        key={problem.label}
                        className="min-w-[64px] text-center"
                        title={problem.name ?? undefined}
                      >
                        <span className="font-mono">{problem.label}</span>
                      </TableHead>
                    ))}
                    <TableHead className="text-right">
                      {detail.contest.scoreBased ? '总分' : '过题'}
                    </TableHead>
                    <TableHead className="text-right">罚时</TableHead>
                    <TableHead className="text-right">加分</TableHead>
                    {editable ? <TableHead className="w-[60px]" /> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow
                      key={row.resultId}
                      className={cn(!row.counted && 'opacity-50')}
                      title={row.statusReason ?? undefined}
                    >
                      <TableCell className="bg-background sticky left-0 z-10">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{row.name}</span>
                          {row.externalRank !== null ? (
                            <span className="text-muted-foreground text-[11px]">
                              #{row.externalRank}
                            </span>
                          ) : null}
                          {row.status !== 'normal' ? (
                            <Badge
                              variant="outline"
                              className="border-amber-500/60 text-[10px] text-amber-700 dark:text-amber-400"
                            >
                              {resultStatusText(row.status, row.statusReason)}
                            </Badge>
                          ) : null}
                          {!row.counted ? (
                            <Badge variant="outline" className="text-[10px]">
                              不计分
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      {row.cells.map((cell) => (
                        <TableCell key={cell.label} className="p-1">
                          <ProblemCell cell={cell} />
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-medium tabular-nums">
                        {detail.contest.scoreBased ? formatScore(row.totalScore) : row.acCount}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-right tabular-nums">
                        {row.penalty}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {row.solved}
                      </TableCell>
                      {editable ? (
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="编辑题目明细"
                            onClick={() => openEditor(row)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {editable ? (
        <>
          <Dialog open={labelsOpen} onOpenChange={setLabelsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>设置题目</DialogTitle>
            <DialogDescription>
              按顺序填写题目标识，用逗号分隔，例如 A,B,C,D,E,F。已存在的逐题数据会保留同一标识的记录。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="problem-labels">题目标识</Label>
            <Input
              id="problem-labels"
              value={labelsInput}
              onChange={(event) => setLabelsInput(event.target.value)}
              placeholder="A,B,C,D,E,F"
              className="font-mono"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLabelsOpen(false)}>
              取消
            </Button>
            <Button type="button" onClick={() => void saveLabels()} disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open && !saving) setEditor(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editor ? `编辑「${editor.row.name}」的题目明细` : '编辑题目明细'}</DialogTitle>
            <DialogDescription>
              用时按「比赛开始后的分钟数」填写；未通过的题目只填失败次数即可。
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[50vh] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">题目</TableHead>
                  <TableHead className="w-[90px] text-center">通过</TableHead>
                  <TableHead className="w-[140px]">用时（分钟）</TableHead>
                  <TableHead className="w-[120px]">失败次数</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(editor?.items ?? []).map((item) => (
                  <TableRow key={item.label}>
                    <TableCell className="font-mono">{item.label}</TableCell>
                    <TableCell className="text-center">
                      <Checkbox
                        checked={item.solved}
                        onCheckedChange={(checked) =>
                          setEditor((current) =>
                            current
                              ? {
                                  ...current,
                                  items: current.items.map((entry) =>
                                    entry.label === item.label
                                      ? { ...entry, solved: checked === true }
                                      : entry,
                                  ),
                                }
                              : current,
                          )
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        value={item.minutes}
                        inputMode="numeric"
                        placeholder="例如 23"
                        disabled={!item.solved}
                        onChange={(event) =>
                          setEditor((current) =>
                            current
                              ? {
                                  ...current,
                                  items: current.items.map((entry) =>
                                    entry.label === item.label
                                      ? { ...entry, minutes: event.target.value }
                                      : entry,
                                  ),
                                }
                              : current,
                          )
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        value={item.attempts}
                        inputMode="numeric"
                        placeholder="0"
                        onChange={(event) =>
                          setEditor((current) =>
                            current
                              ? {
                                  ...current,
                                  items: current.items.map((entry) =>
                                    entry.label === item.label
                                      ? { ...entry, attempts: event.target.value }
                                      : entry,
                                  ),
                                }
                              : current,
                          )
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={saving}>
              取消
            </Button>
            <Button type="button" onClick={() => void saveEditor()} disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      ) : null}
    </div>
  );
}
