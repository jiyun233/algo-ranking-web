import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';

import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Card, CardContent, CardFooter } from '@/components/ui/card';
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

import { integrationApi, contestApi, contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import { ContestTypesPanel } from '../components/ContestTypesPanel';
import { PageHeader } from '../components/page-header';
import { Pagination } from '../components/Pagination';
import { useLiveData } from '../hooks/useLiveData';
import { formatScore, rankTypeLabel } from '../lib/utils';
import type {
  Contest,
  ContestInput,
  ContestParticipantInput,
  ContestPlatform,
  ContestType,
  ImportMatchEntry,
  ImportReport,
  Paginated,
} from '../types';
import { formatDateTime } from '../utils/format';
import { ContestParticipantsDialog } from './ContestParticipantsDialog';

const PAGE_SIZE = 8;

interface ContestFormState {
  name: string;
  typeId: number | null;
  platform: ContestPlatform;
  externalId: string;
  scoreMultiplier: string;
}

function createDefaultForm(): ContestFormState {
  return { name: '', typeId: null, platform: 'manual', externalId: '', scoreMultiplier: '1' };
}

const PLATFORM_LABEL: Record<ContestPlatform, string> = {
  manual: '手动录入',
  codeforces: 'Codeforces',
  atcoder: 'AtCoder',
  nowcoder: '牛客',
};

const REASON_LABEL: Record<ImportMatchEntry['reason'], string> = {
  ok: '已匹配',
  unranked: '榜单外计分',
  not_found: '未参赛',
  no_submission: '无有效提交',
  invalid_handle: '账号不存在',
};

function listNames(entries: ImportMatchEntry[]): string {
  const shown = entries
    .slice(0, 5)
    .map((entry) => `${entry.name}（${entry.handle}）`)
    .join('、');
  return entries.length > 5 ? `${shown} 等 ${entries.length} 人` : shown;
}

/** 导入后按原因分别提示，避免只笼统说「未出现」 */
function notifyImportIssues(report: ImportReport): void {
  const invalid = report.entries.filter((entry) => entry.reason === 'invalid_handle');
  const absent = report.entries.filter((entry) => entry.reason === 'not_found');
  const meaningless = report.entries.filter((entry) => entry.reason === 'no_submission');

  if (invalid.length > 0) {
    toast.error(`以下平台账号不存在，请核对拼写：${listNames(invalid)}`);
  }
  if (absent.length > 0) {
    toast.warning(`以下选手没有参加这场比赛：${listNames(absent)}`);
  }
  if (meaningless.length > 0) {
    toast.warning(`以下选手只有无效提交，未计入加分：${listNames(meaningless)}`);
  }
}

function ImportPreview({ report }: { report: ImportReport }) {
  const problems = report.entries.filter(
    (entry) => entry.reason !== 'ok' && entry.reason !== 'unranked',
  );
  const matched = report.entries.filter(
    (entry) => entry.reason === 'ok' || entry.reason === 'unranked',
  );
  const rows = [...problems, ...matched];

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-xs">
        <span className="font-medium">{report.contestName}</span>
        {rankTypeLabel(report.rankType, report.scoreBased) ? (
          <Badge variant="outline" className="text-[11px]">
            {rankTypeLabel(report.rankType, report.scoreBased)}
          </Badge>
        ) : null}
        <span className="text-muted-foreground">
          {report.officialCount === null
            ? `匹配 ${report.matchedCount} 人 · 计入加分 ${report.scoredCount} 人`
            : `正式参赛 ${report.officialCount} 人 · 匹配 ${report.matchedCount} 人 · 计入加分 ${report.scoredCount} 人`}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          还没有选手填写对应平台账号，请先到「选手管理」补充。
        </p>
      ) : (
        <div className="max-h-64 overflow-y-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-3">选手</TableHead>
                <TableHead>平台账号</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">
                  {report.scoreBased ? '总分' : '过题'}
                </TableHead>
                <TableHead className="pr-3 text-right">排名</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((entry) => (
                <TableRow key={entry.contestantId}>
                  <TableCell className="pl-3">{entry.name}</TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {entry.handle || '—'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        entry.reason === 'ok'
                          ? 'default'
                          : entry.reason === 'unranked'
                            ? 'secondary'
                            : 'outline'
                      }
                      className={
                        entry.reason === 'ok' || entry.reason === 'unranked'
                          ? undefined
                          : 'text-muted-foreground'
                      }
                    >
                      {REASON_LABEL[entry.reason]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {entry.valid
                      ? report.scoreBased
                        ? formatScore(entry.score)
                        : entry.acCount
                      : '—'}
                  </TableCell>
                  <TableCell className="pr-3 text-right tabular-nums">
                    {entry.rank ?? '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <p className="text-muted-foreground text-xs">
        加分按官方排名计算：有效参赛 n 人时，第 1 名得 n × 倍率分，同排名同分并跳号；若某选手排名超出接口返回范围，会按其提交记录（
        {report.scoreBased ? '总分' : '过题数、罚时'}）排在其他选手之后计分。
      </p>
    </div>
  );
}

export function ContestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'contests' ? 'contests' : 'types';

  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<number | null>(null);
  const [data, setData] = useState<Paginated<Contest>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contest | null>(null);
  const [form, setForm] = useState<ContestFormState>(createDefaultForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preservedParticipants, setPreservedParticipants] = useState<ContestParticipantInput[]>([]);

  const [preview, setPreview] = useState<ImportReport | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [syncingId, setSyncingId] = useState<number | null>(null);

  const [pendingDelete, setPendingDelete] = useState<Contest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [participantsContest, setParticipantsContest] = useState<Contest | null>(null);
  const [contestTypes, setContestTypes] = useState<ContestType[]>([]);

  const loadTypes = useCallback(async () => {
    try {
      const response = await contestTypeApi.list();
      setContestTypes(response.items);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    void loadTypes();
  }, [loadTypes]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(keyword.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const result = await contestApi.list({
          search,
          typeId: typeFilter ?? undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        setData(result);
        if (result.items.length === 0 && result.total > 0 && page > 1) {
          setPage((current) => Math.max(1, current - 1));
        }
      } catch (error) {
        if (silent) return;
        toast.error(toErrorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [search, typeFilter, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useLiveData(() => {
    void load(true);
    void loadTypes();
  });

  const resetPreview = () => {
    setPreview(null);
    setPreviewError(null);
    setPreviewLoading(false);
  };

  const openCreate = () => {
    setEditing(null);
    setPreservedParticipants([]);
    setForm(createDefaultForm());
    setFormError(null);
    resetPreview();
    setFormOpen(true);
  };

  const openEdit = (contest: Contest) => {
    setEditing(contest);
    setPreservedParticipants(
      contest.participants.map((participant) => ({
        contestantId: participant.contestantId,
        alias: participant.alias ?? null,
      })),
    );
    setForm({
      name: contest.name,
      typeId: contest.typeId,
      platform: contest.platform,
      externalId: contest.externalId ?? '',
      scoreMultiplier: String(contest.scoreMultiplier ?? 1),
    });
    setFormError(null);
    resetPreview();
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const handlePreview = async () => {
    const externalId = form.externalId.trim();
    if (!externalId) {
      setPreviewError('请填写比赛 ID');
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const platform = form.platform === 'manual' ? 'codeforces' : form.platform;
      setPreview(await integrationApi.preview(platform, externalId));
    } catch (error) {
      setPreview(null);
      setPreviewError(toErrorMessage(error));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const isImport = !editing && form.platform !== 'manual';
    if (!isImport && !form.name.trim()) {
      setFormError('比赛名称不能为空');
      return;
    }
    if (isImport && !form.externalId.trim()) {
      setFormError(
        form.platform === 'atcoder'
          ? '请填写 AtCoder 比赛 ID（例如 abc300）'
          : form.platform === 'nowcoder'
            ? '请填写牛客比赛 ID（数字，例如 143482）'
            : '请填写 Codeforces 比赛 ID',
      );
      return;
    }

    const multiplier = Number(form.scoreMultiplier);
    if (!Number.isFinite(multiplier) || multiplier < 0 || multiplier > 100) {
      setFormError('加分倍率需要是 0 到 100 之间的数字');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload: ContestInput = {
        name: form.name.trim() || undefined,
        typeId: form.typeId,
        platform: editing ? editing.platform : form.platform,
        externalId: editing ? editing.externalId : form.externalId.trim() || null,
        scoreMultiplier: multiplier,
        participants: isImport ? [] : preservedParticipants,
      };

      if (editing) {
        await contestApi.update(editing.id, payload);
        toast.success(`比赛「${form.name.trim() || editing.name}」已更新`);
      } else {
        const result = await contestApi.create(payload);
        if (result.report) {
          toast.success(
            `已导入「${result.contest.name}」：${result.report.scoredCount} 位选手计入加分`,
          );
          notifyImportIssues(result.report);
        } else {
          toast.success(`比赛「${result.contest.name}」已创建，请为其添加参赛选手`);
        }
      }
      setFormOpen(false);
      await loadTypes();
      if (page !== 1) {
        setPage(1);
      } else {
        await load();
      }
    } catch (error) {
      setFormError(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async (contest: Contest) => {
    setSyncingId(contest.id);
    try {
      const report = await contestApi.sync(contest.id);
      toast.success(`「${contest.name}」已同步：${report.scoredCount} 位选手计入加分`);
      notifyImportIssues(report);
      await load(true);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await contestApi.remove(pendingDelete.id);
      toast.success(`比赛「${pendingDelete.name}」已删除`);
      setPendingDelete(null);
      await load();
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  const isImportMode = !editing && form.platform !== 'manual';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="比赛管理"
        description={
          tab === 'types'
            ? '维护比赛分类，例如牛客、C、A、Codeforces 等。切换至「比赛列表」可创建比赛。'
            : '创建与维护比赛。Codeforces / AtCoder / 牛客比赛可直接填写比赛 ID 导入并自动计算加分（支持设置本场加分倍率），也可手动录入成绩。'
        }
      >
        {tab === 'contests' ? (
          <Button type="button" onClick={() => openCreate()}>
            <Plus />
            新增比赛
          </Button>
        ) : null}
      </PageHeader>

      <Tabs
        value={tab}
        onValueChange={(value) => setSearchParams(value === 'types' ? {} : { tab: 'contests' })}
      >
        <TabsList>
          <TabsTrigger value="types">比赛类型</TabsTrigger>
          <TabsTrigger value="contests">比赛列表</TabsTrigger>
        </TabsList>

        <TabsContent value="types">
          <ContestTypesPanel
            onChanged={() => void loadTypes()}
            onViewContests={(typeId) => {
              setTypeFilter(typeId);
              setKeyword('');
              setSearch('');
              setPage(1);
              setSearchParams({ tab: 'contests' });
            }}
          />
        </TabsContent>

        <TabsContent value="contests">
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                  <Input
                    type="search"
                    className="w-64 pl-9"
                    placeholder="按比赛名称搜索"
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                  />
                </div>
                <Select
                  value={typeFilter === null ? 'all' : String(typeFilter)}
                  onValueChange={(value) => {
                    setTypeFilter(value === 'all' ? null : Number(value));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="全部类型" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部类型</SelectItem>
                    {contestTypes.map((type) => (
                      <SelectItem key={type.id} value={String(type.id)}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <span className="text-muted-foreground text-sm">共 {data.total} 场比赛</span>
            </CardContent>

            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>类型</TableHead>
                    <TableHead>比赛</TableHead>
                    <TableHead>来源</TableHead>
                    <TableHead className="text-right">参赛人数</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground h-32 text-center">
                        <Loader2 className="mr-2 inline size-4 animate-spin" />
                        正在加载比赛数据…
                      </TableCell>
                    </TableRow>
                  ) : data.items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-muted-foreground h-32 text-center">
                        暂无比赛，点击右上角「新增比赛」开始创建。
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.items.map((contest) => (
                      <TableRow key={contest.id}>
                        <TableCell>
                          <Badge variant={contest.typeName ? 'secondary' : 'outline'}>
                            {contest.typeName ?? '未分类'}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{contest.name}</TableCell>
                        <TableCell>
                          {contest.platform !== 'manual' ? (
                            <div className="flex flex-col gap-1">
                              <Badge variant="outline" className="w-fit font-mono text-[11px]">
                                {PLATFORM_LABEL[contest.platform]} #{contest.externalId}
                              </Badge>
                              {rankTypeLabel(contest.rankType, contest.scoreBased) ? (
                                <Badge variant="outline" className="w-fit text-[11px]">
                                  {rankTypeLabel(contest.rankType, contest.scoreBased)}
                                </Badge>
                              ) : null}
                              <span className="text-muted-foreground text-[11px]">
                                同步于 {formatDateTime(contest.lastSyncedAt)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">手动录入</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {contest.participantCount}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {contest.platform !== 'manual' ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={syncingId === contest.id}
                                onClick={() => void handleSync(contest)}
                              >
                                {syncingId === contest.id ? (
                                  <Loader2 className="animate-spin" />
                                ) : (
                                  <RefreshCw />
                                )}
                                同步
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setParticipantsContest(contest)}
                            >
                              参赛选手
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(contest)}
                            >
                              编辑
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setPendingDelete(contest)}
                            >
                              删除
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>

            <CardFooter>
              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                onChange={setPage}
              />
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
      >
        <DialogContent className={isImportMode ? 'sm:max-w-3xl' : 'sm:max-w-lg'}>
          <DialogHeader>
            <DialogTitle>{editing ? '编辑比赛' : '新增比赛'}</DialogTitle>
            <DialogDescription>
              {editing
                ? `正在编辑 ID #${editing.id}`
                : '可以选择手动录入，或填写 Codeforces / AtCoder / 牛客比赛 ID 自动导入成绩'}
            </DialogDescription>
          </DialogHeader>

          <form id="contest-form" className="grid gap-4" onSubmit={handleSubmit}>
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}

            {!editing ? (
              <div className="grid gap-2">
                <Label htmlFor="contest-platform">比赛来源</Label>
                <Select
                  value={form.platform}
                  onValueChange={(value) => {
                    setForm({ ...form, platform: value as ContestPlatform });
                    resetPreview();
                  }}
                >
                  <SelectTrigger id="contest-platform" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">手动录入</SelectItem>
                    <SelectItem value="codeforces">Codeforces 导入</SelectItem>
                    <SelectItem value="atcoder">AtCoder 导入</SelectItem>
                    <SelectItem value="nowcoder">牛客导入</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="contest-name">
                  比赛名称{isImportMode ? <span className="text-muted-foreground">（可留空）</span> : null}
                </Label>
                <Input
                  id="contest-name"
                  value={form.name}
                  maxLength={80}
                  placeholder={isImportMode ? '留空则使用平台比赛名称' : '例如 秋季算法热身赛'}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  autoFocus
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="contest-type">比赛类型</Label>
                <Select
                  value={form.typeId === null ? 'none' : String(form.typeId)}
                  onValueChange={(value) =>
                    setForm({ ...form, typeId: value === 'none' ? null : Number(value) })
                  }
                >
                  <SelectTrigger id="contest-type" className="w-full">
                    <SelectValue placeholder="未分类" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">未分类</SelectItem>
                    {contestTypes.map((type) => (
                      <SelectItem key={type.id} value={String(type.id)}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="contest-multiplier">本场加分倍率</Label>
                <Input
                  id="contest-multiplier"
                  value={form.scoreMultiplier}
                  inputMode="decimal"
                  placeholder="1"
                  className="font-mono"
                  onChange={(event) => setForm({ ...form, scoreMultiplier: event.target.value })}
                />
                <p className="text-muted-foreground text-xs">
                  最终分 = 基础分 × 倍率（取整）。导入比赛的基础分为「计分人数 - 名次序号」，手动录入比赛的基础分为填写的分数；例如倍率 2、5 人参赛时依次为 10、8、6、4、2 分。
                </p>
              </div>
            </div>

            {isImportMode ? (
              <div className="grid gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="contest-external-id">
                    {form.platform === 'atcoder'
                      ? 'AtCoder 比赛 ID'
                      : form.platform === 'nowcoder'
                        ? '牛客比赛 ID'
                        : 'Codeforces 比赛 ID'}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="contest-external-id"
                      value={form.externalId}
                      inputMode={form.platform === 'atcoder' ? 'text' : 'numeric'}
                      placeholder={
                        form.platform === 'atcoder'
                          ? '例如 abc300'
                          : form.platform === 'nowcoder'
                            ? '例如 143482'
                            : '例如 1900'
                      }
                      className="font-mono"
                      onChange={(event) => {
                        setForm({ ...form, externalId: event.target.value });
                        resetPreview();
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={previewLoading}
                      onClick={() => void handlePreview()}
                    >
                      {previewLoading ? <Loader2 className="animate-spin" /> : null}
                      {previewLoading ? '检查中…' : '预览匹配'}
                    </Button>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {form.platform === 'atcoder'
                      ? 'AtCoder 比赛 ID 形如 abc300；名次来自官方成绩页，逐题通过情况会在导入后于后台补全。'
                      : form.platform === 'nowcoder'
                        ? '牛客比赛 ID 是比赛页网址中的数字（如 143482）；名次与逐题数据均来自官方榜单。'
                        : '填写比赛 ID（如 1900）后点击「预览匹配」，确认选手匹配情况再保存。'}
                  </p>
                </div>

                {previewError ? (
                  <Alert variant="destructive">
                    <AlertDescription>{previewError}</AlertDescription>
                  </Alert>
                ) : null}

                {preview ? <ImportPreview report={preview} /> : null}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                参赛选手与别名不在此处设置，保存后请使用该场比赛的「参赛选手」按钮管理。
              </p>
            )}
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="contest-form" disabled={saving}>
              {saving ? (isImportMode ? '导入中…' : '保存中…') : isImportMode ? '导入比赛' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {participantsContest ? (
        <ContestParticipantsDialog
          contest={participantsContest}
          onClose={() => setParticipantsContest(null)}
          onChanged={() => void load()}
        />
      ) : null}

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除比赛</AlertDialogTitle>
            <AlertDialogDescription>
              {`确认删除比赛「${pendingDelete?.name ?? ''}」吗？该比赛下的所有成绩记录也会被删除，且无法恢复。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {deleting ? '处理中…' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
