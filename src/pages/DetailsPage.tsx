import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Grid2X2, Loader2, Pencil, RefreshCw, Settings2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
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
import { useLiveData } from '../hooks/useLiveData';
import type { Contest, ContestDetail, ContestDetailCell, ContestDetailRow } from '../types';
import { BoardCheatingLegend, BoardMedalLegend, BoardPoints, BoardRank, BoardStatus } from '@/components/BoardResult';
import { placeContestStandings } from '../utils/board-places';
import { formatScore, rankTypeLabel } from '@/lib/utils';

const PLATFORM_LABEL: Record<Contest['platform'], string> = {
  manual: '手动录入',
  codeforces: 'Codeforces',
  atcoder: 'AtCoder',
  nowcoder: '牛客',
};

function formatClock(seconds: number | null): string {
  if (seconds === null) return '';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return [hours, minutes, rest].map((value) => String(value).padStart(2, '0')).join(':');
}

function ProblemCell({ cell }: { cell: ContestDetailCell }) {
  const { solved, attempts: failures, timeSeconds } = cell;
  const result = solved ? 'ac' : failures > 0 ? 'wa' : 'none';
  const description = solved
    ? `${failures === 0 ? '一次通过' : `已通过，之前失败 ${failures} 次`}${timeSeconds === null ? '，无用时记录' : `，用时 ${formatClock(timeSeconds)}`}`
    : failures > 0 ? `${failures} 次提交未通过` : '未提交';

  return (
    <div className="sb-result" data-result={result} title={description}>
      <span className="sr-only">{description}</span>
      <span aria-hidden="true" className="sb-result-body">
        {failures > 0 && <span className="sb-result-count">{solved ? '+' : '−'}{failures}</span>}
        {solved && <span className="sb-result-time">{timeSeconds === null ? 'AC' : `${Math.floor(timeSeconds / 60)}′`}</span>}
        {result === 'none' && '·'}
      </span>
    </div>
  );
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
  const [query, setQuery] = useSearchParams();
  const requestedId = Number(query.get('contest'));
  const contest = contests.find((item) => item.id === requestedId) ?? contests[0];
  const contestId = contest?.id ?? null;
  const detailRequest = useRef(0);
  const [detail, setDetail] = useState<ContestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelsInput, setLabelsInput] = useState('');
  const [editor, setEditor] = useState<RowEditorState | null>(null);
  const [enriching, setEnriching] = useState(false);

  const loadContests = useCallback(async (silent = false) => {
    try {
      const result = await contestApi.listAll();
      setContests(result.items);
      if (result.items.length === 0) {
        setDetail(null);
        setError(null);
        setLoading(false);
      }
    } catch (error) {
      if (!silent) {
        setError(toErrorMessage(error));
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadContests();
  }, [loadContests]);

  const loadDetail = useCallback(
    async (id: number, silent = false) => {
      const request = ++detailRequest.current;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const result = await contestApi.detail(id);
        if (request !== detailRequest.current) return;
        setDetail(result);
        setError(null);
      } catch (error) {
        if (request === detailRequest.current && !silent) setError(toErrorMessage(error));
      } finally {
        if (request === detailRequest.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (contestId === null) return;
    void loadDetail(contestId);
    return () => { detailRequest.current += 1; };
  }, [contestId, loadDetail]);

  useLiveData(() => {
    void loadContests(true);
    if (contestId !== null) void loadDetail(contestId, true);
  });

  const currentDetail = detail?.contest.id === contestId ? detail : null;
  const problems = currentDetail?.problems ?? [];
  const rows = useMemo(() => currentDetail ? placeContestStandings(currentDetail) : [], [currentDetail]);
  const rankType = contest ? rankTypeLabel(contest.rankType, contest.scoreBased) : null;
  const hasProblemDetails = rows.some((row) =>
    row.cells.some((cell) => cell.solved || cell.attempts > 0),
  );
  const uncountedCount = rows.filter((row) => !row.counted).length;

  // 题头统计：通过人数 / 提交人数（含未计分选手，与常规记分板一致）
  const problemStats = new Map(
    problems.map((problem) => [problem.label, { accepted: 0, submitted: 0 }]),
  );
  for (const row of rows) {
    for (const cell of row.cells) {
      const stat = problemStats.get(cell.label);
      if (!stat) continue;
      if (cell.solved) {
        stat.accepted += 1;
        stat.submitted += 1;
      } else if (cell.attempts > 0) {
        stat.submitted += 1;
      }
    }
  }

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

  const pendingProblems = contest?.platform === 'atcoder' && rows.length > 0 && !hasProblemDetails;

  return (
    <div className="scoreboard">
      <header className="sb-head">
        <div className="sb-heading">
          <h1 className="sb-title">{contest?.name ?? '比赛明细'}</h1>
          {contest ? (
            <div className="sb-meta">
              <span className="sb-type">{contest.typeName ?? '未分类'}</span>
              <span>{PLATFORM_LABEL[contest.platform]}{contest.externalId ? ` #${contest.externalId}` : ''}</span>
              {rankType ? <span>{rankType}</span> : null}
              {contest.scoreMultiplier !== 1 ? <span>加分倍率 ×{contest.scoreMultiplier}</span> : null}
            </div>
          ) : null}
        </div>
        <div className="sb-actions">
          {editable && currentDetail ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={openLabels}>
                <Settings2 />设置题目
              </Button>
              {contest?.platform === 'atcoder' ? (
                <Button type="button" variant="outline" size="sm" disabled={enriching} onClick={() => void enrichDetails()}>
                  {enriching ? <Loader2 className="animate-spin" /> : <RefreshCw />}补全逐题数据
                </Button>
              ) : null}
            </>
          ) : null}
          <Select
            value={contestId === null ? '' : String(contestId)}
            disabled={contests.length === 0}
            onValueChange={(value) => setQuery((previous) => {
              const next = new URLSearchParams(previous);
              next.set('contest', value);
              return next;
            })}
          >
            <SelectTrigger aria-label="选择比赛" title={contest?.name} className="sb-select">
              <SelectValue placeholder="选择比赛">{contest?.name}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {contests.map((item) => (
                <SelectItem key={item.id} value={String(item.id)} textValue={item.name}>
                  <span className="grid min-w-0 gap-0.5 text-left text-pretty">
                    <span>{item.name}</span>
                    {item.typeName && <span className="text-muted-foreground text-[length:var(--board-type-caption)]">{item.typeName}</span>}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      <section className="sb-panel" aria-labelledby="sb-table-title" aria-busy={loading}>
        <div className="sb-toolbar">
          <div className="sb-toolbar-title">
            <Grid2X2 aria-hidden="true" />
            <h2 id="sb-table-title">比赛记分板</h2>
            {currentDetail ? <span className="sb-tally">{rows.length} 人 <i>·</i> {problems.length} 题</span> : null}
          </div>
          {rows.length > 0 && problems.length > 0 && !pendingProblems ? (
            <div className="sb-legend" aria-label="题目状态图例">
              <span><i data-result="ac" aria-hidden="true">✓</i>通过</span>
              <span><i data-result="wa" aria-hidden="true">−</i>未通过</span>
              <span><i data-result="none" aria-hidden="true">·</i>未提交</span>
            </div>
          ) : null}
        </div>
        {error ? (
          <div className="sb-empty" role="alert">
            <strong>比赛明细加载失败</strong>
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void (contestId ? loadDetail(contestId) : loadContests())}>重试</Button>
          </div>
        ) : loading || (contest && !currentDetail) ? (
          <div className="sb-empty" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />正在加载比赛明细…
          </div>
        ) : !currentDetail || rows.length === 0 ? (
          <div className="sb-empty">
            <Grid2X2 aria-hidden="true" />
            <strong>{currentDetail ? '该比赛还没有参赛选手' : '暂无比赛'}</strong>
          </div>
        ) : (
          <>
            <div className="sb-scroll" tabIndex={0} role="region" aria-label="比赛记分板，可横向滚动">
              <table className="sb-table" style={{ '--sb-problems': problems.length, '--sb-edit-width': editable ? '44px' : '0px' } as CSSProperties}>
                <caption className="sr-only">{currentDetail.contest.name}选手比赛明细，按原始赛果排列，虚线数字表示不计分选手的原位置。</caption>
                <colgroup>
                  <col className="sb-rank-col" /><col /><col className="sb-solved-col" /><col className="sb-penalty-col" />
                  {problems.map((problem) => <col key={problem.label} className="sb-problem-col" />)}
                  <col className="sb-points-col" />
                  {editable ? <col className="sb-edit-col" /> : null}
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col" className="sb-rank">排名<small lang="en">Rank</small></th>
                    <th scope="col" className="sb-identity">选手<small lang="en">Contestant</small></th>
                    <th scope="col" className="sb-metric">{currentDetail.contest.scoreBased ? '总分' : '题数'}<small lang="en">{currentDetail.contest.scoreBased ? 'Score' : 'Solved'}</small></th>
                    <th scope="col" className="sb-metric">罚时<small lang="en">Penalty</small></th>
                    {problems.map((problem) => {
                      const { accepted = 0, submitted = 0 } = problemStats.get(problem.label) ?? {};
                      const statsLabel = pendingProblems ? '逐题数据待补全' : `${accepted} 人通过 / ${submitted} 人提交`;
                      return (
                        <th scope="col" key={problem.label} className="sb-problem-head" title={[problem.name, statsLabel].filter(Boolean).join(' · ')}>
                          <span className="sb-problem-label">{problem.label}</span>
                          <small aria-label={statsLabel}>{pendingProblems ? '—' : `${accepted}/${submitted}`}</small>
                        </th>
                      );
                    })}
                    <th scope="col" className="sb-metric sb-points">加分<small lang="en">Points</small></th>
                    {editable ? <th scope="col"><span className="sr-only">编辑</span></th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.resultId} data-counted={row.counted}>
                      <td className="sb-rank">
                        <BoardRank place={row.place} contestStatus={row.status} />
                      </td>
                      <th scope="row" className="sb-identity">
                        <div className="sb-name" title={row.name}>{row.name}</div>
                        <div className="sb-compact-stats">
                          <span>{currentDetail.contest.scoreBased ? '总分' : '题数'} <b>{currentDetail.contest.scoreBased ? formatScore(row.totalScore) : row.acCount}</b></span>
                          <span>罚时 <b>{row.penalty}</b></span>
                        </div>
                        {(!row.counted || row.status !== 'normal') && (
                          <div className="sb-identity-meta">
                            {!row.counted && <span>不计分</span>}
                            <BoardStatus status={row.status} reason={row.statusReason} />
                          </div>
                        )}
                      </th>
                      <td className="sb-metric sb-solved">{currentDetail.contest.scoreBased ? formatScore(row.totalScore) : row.acCount}</td>
                      <td className="sb-metric sb-penalty">{row.penalty}</td>
                      {row.cells.map((cell) => (
                        <td key={cell.label} className="sb-problem">
                          {pendingProblems ? <span className="sb-pending" title="逐题数据待补全">—</span> : <ProblemCell cell={cell} />}
                        </td>
                      ))}
                      <td className="sb-metric sb-points"><BoardPoints points={row.solved} contestStatus={row.status} /></td>
                      {editable ? (
                        <td className="sb-edit">
                          <Button type="button" variant="ghost" size="icon" aria-label={`编辑${row.name}的题目明细`} onClick={() => openEditor(row)} disabled={problems.length === 0}>
                            <Pencil aria-hidden="true" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="sb-notes">
              {pendingProblems ? <span>逐题数据待补全。</span> : problems.length === 0 ? <span>尚未设置题目，当前仅显示选手汇总。</span> : <span>题头为通过人数 / 提交人数；<b>′</b> 表示通过用时（分钟），<b>+n</b> 表示通过前失败了 n 次。一次通过只显示用时，无用时记录时显示 AC。</span>}
              <BoardMedalLegend />
              {uncountedCount > 0 && <span>{uncountedCount} 位选手不计分{rows.some((row) => !row.counted && row.status !== 'cheating') ? '，虚线数字为原位置' : ''}</span>}
              {rows.some((row) => row.status === 'cheating') && <BoardCheatingLegend />}
            </div>
          </>
        )}
      </section>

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
                <DialogTitle>
                  {editor ? `编辑「${editor.row.name}」的题目明细` : '编辑题目明细'}
                </DialogTitle>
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
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditor(null)}
                  disabled={saving}
                >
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
