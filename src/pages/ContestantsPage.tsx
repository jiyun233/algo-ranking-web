import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Calculator, Loader2, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { contestantApi, rankingApi } from '../api';
import { toErrorMessage } from '../api/http';
import { ContestantScoreDialog } from '../components/ContestantScoreDialog';
import { Pagination } from '../components/Pagination';
import { PageHeader } from '../components/page-header';
import { useLiveData } from '../hooks/useLiveData';
import type { Contestant, ContestantInput, Paginated } from '../types';
import { initials } from '../utils/format';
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
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

const PAGE_SIZE = 8;

const EMPTY_FORM: ContestantInput = {
  name: '',
  cfHandle: '',
  atcoderHandle: '',
  nowcoderHandle: '',
};

export function ContestantsPage() {
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<Paginated<Contestant>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contestant | null>(null);
  const [form, setForm] = useState<ContestantInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<Contestant | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [scoreTarget, setScoreTarget] = useState<Contestant | null>(null);
  const [scores, setScores] = useState<Record<number, number>>({});

  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchSaving, setBatchSaving] = useState(false);

  const batchNames = batchText
    .split(/\r?\n|,|，/)
    .map((name) => name.trim())
    .filter(Boolean);
  const uniqueBatchNames = [...new Set(batchNames)];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(keyword.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const result = await contestantApi.list({ search, page, pageSize: PAGE_SIZE });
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
  }, [search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  /** 加载总榜分数，用于在选手列表展示与改分 */
  const loadScores = useCallback(async () => {
    try {
      const result = await rankingApi.overall();
      setScores(
        Object.fromEntries(result.items.map((entry) => [entry.contestantId, entry.solved])),
      );
    } catch {
      // 分数加载失败不影响选手名单管理
    }
  }, []);

  useEffect(() => {
    void loadScores();
  }, [loadScores]);

  useLiveData(() => {
    void load(true);
    void loadScores();
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (contestant: Contestant) => {
    setEditing(contestant);
    setForm({
      name: contestant.name,
      cfHandle: contestant.cfHandle ?? '',
      atcoderHandle: contestant.atcoderHandle ?? '',
      nowcoderHandle: contestant.nowcoderHandle ?? '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setFormError('姓名不能为空');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload: ContestantInput = {
        name: form.name.trim(),
        cfHandle: form.cfHandle?.trim() || null,
        atcoderHandle: form.atcoderHandle?.trim() || null,
        nowcoderHandle: form.nowcoderHandle?.trim() || null,
      };
      if (editing) {
        await contestantApi.update(editing.id, payload);
        toast.success(`选手「${payload.name}」已更新`);
      } else {
        await contestantApi.create(payload);
        toast.success(`选手「${payload.name}」已添加`);
        setPage(1);
      }
      setFormOpen(false);
      await load();
    } catch (error) {
      setFormError(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const openBatch = () => {
    setBatchText('');
    setBatchError(null);
    setBatchOpen(true);
  };

  const closeBatch = () => {
    if (batchSaving) return;
    setBatchOpen(false);
  };

  const handleBatchSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (uniqueBatchNames.length === 0) {
      setBatchError('请至少填写一名选手');
      return;
    }

    setBatchSaving(true);
    setBatchError(null);
    try {
      const result = await contestantApi.createMany(uniqueBatchNames);
      toast.success(`已批量添加 ${result.created} 名选手`);
      setBatchOpen(false);
      setPage(1);
      await load();
    } catch (error) {
      setBatchError(toErrorMessage(error));
    } finally {
      setBatchSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await contestantApi.remove(pendingDelete.id);
      toast.success(`选手「${pendingDelete.name}」已删除`);
      setPendingDelete(null);
      await load();
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="选手管理"
        description="维护参赛选手名单与当前分数。选手在不同比赛中可以使用不同别名，别名在比赛与成绩中单独填写；改分需填写标签与理由，并会写入分数变动记录。"
      >
        <Button type="button" variant="outline" onClick={openBatch}>
          <Upload />
          批量添加
        </Button>
        <Button type="button" onClick={openCreate}>
          <Plus />
          新增选手
        </Button>
      </PageHeader>

      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              type="search"
              placeholder="按选手姓名搜索"
              className="w-[240px] pl-8"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
          <span className="text-muted-foreground text-sm">共 {data.total} 名选手</span>
        </div>

        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">选手</TableHead>
                <TableHead>Codeforces</TableHead>
                <TableHead>AtCoder</TableHead>
                <TableHead>牛客</TableHead>
                <TableHead className="w-[100px] text-right">当前分数</TableHead>
                <TableHead className="pr-5 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-32 text-center">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin" />
                      正在加载选手数据…
                    </span>
                  </TableCell>
                </TableRow>
              ) : data.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground h-32 text-center">
                    暂无选手，点击右上角「新增选手」开始录入。
                  </TableCell>
                </TableRow>
              ) : (
                data.items.map((contestant) => (
                  <TableRow key={contestant.id}>
                    <TableCell className="pl-5">
                      <div className="flex items-center gap-2.5">
                        <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                          {initials(contestant.name)}
                        </span>
                        <div className="truncate font-medium">{contestant.name}</div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {contestant.cfHandle ?? '—'}
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {contestant.atcoderHandle ?? '—'}
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {contestant.nowcoderHandle ?? '—'}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {scores[contestant.id] ?? '—'}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setScoreTarget(contestant)}
                        >
                          <Calculator />
                          改分
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(contestant)}
                        >
                          <Pencil />
                          编辑
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setPendingDelete(contestant)}
                        >
                          <Trash2 />
                          删除
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="border-t px-5 py-3">
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onChange={setPage}
          />
        </div>
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? '编辑选手' : '新增选手'}</DialogTitle>
            <DialogDescription>
              {editing ? `正在编辑 ID #${editing.id}` : '填写选手姓名即可完成录入'}
            </DialogDescription>
          </DialogHeader>

          <form id="contestant-form" className="flex flex-col gap-4" onSubmit={handleSubmit}>
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor="contestant-name">姓名</Label>
              <Input
                id="contestant-name"
                value={form.name}
                maxLength={40}
                placeholder="请输入选手姓名"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                autoFocus
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="contestant-cf">Codeforces 账号</Label>
                <Input
                  id="contestant-cf"
                  value={form.cfHandle ?? ''}
                  maxLength={40}
                  placeholder="例如 tourist"
                  className="font-mono"
                  onChange={(event) => setForm({ ...form, cfHandle: event.target.value })}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="contestant-atcoder">AtCoder 账号</Label>
                <Input
                  id="contestant-atcoder"
                  value={form.atcoderHandle ?? ''}
                  maxLength={40}
                  placeholder="例如 rng_58"
                  className="font-mono"
                  onChange={(event) => setForm({ ...form, atcoderHandle: event.target.value })}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="contestant-nowcoder">牛客账号</Label>
                <Input
                  id="contestant-nowcoder"
                  value={form.nowcoderHandle ?? ''}
                  maxLength={40}
                  placeholder="用户名或数字 UID"
                  className="font-mono"
                  onChange={(event) => setForm({ ...form, nowcoderHandle: event.target.value })}
                />
              </div>
            </div>
            <p className="text-muted-foreground text-xs">
              填写对应平台账号后，导入该平台的比赛时会自动匹配选手并计算加分。牛客可填用户名或数字 UID。
            </p>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="contestant-form" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={batchOpen}
        onOpenChange={(open) => {
          if (!open) closeBatch();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>批量添加选手</DialogTitle>
            <DialogDescription>每行一个姓名，也支持用逗号分隔</DialogDescription>
          </DialogHeader>

          <form id="contestant-batch-form" className="flex flex-col gap-4" onSubmit={handleBatchSubmit}>
            {batchError ? (
              <Alert variant="destructive">
                <AlertDescription>{batchError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor="contestant-batch-names">选手名单</Label>
              <Textarea
                id="contestant-batch-names"
                rows={8}
                placeholder={'张三\n李四\n王五\n\n也可以写成：张三, 李四, 王五'}
                value={batchText}
                onChange={(event) => setBatchText(event.target.value)}
                autoFocus
              />
              <p className="text-muted-foreground text-xs">
                共识别 {batchNames.length} 个姓名，去重后 {uniqueBatchNames.length} 名。
              </p>
            </div>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeBatch} disabled={batchSaving}>
              取消
            </Button>
            <Button type="submit" form="contestant-batch-form" disabled={batchSaving}>
              {batchSaving ? '添加中…' : `添加 ${uniqueBatchNames.length} 名选手`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ContestantScoreDialog
        contestant={scoreTarget}
        onClose={() => setScoreTarget(null)}
        onChanged={() => {
          void load(true);
          void loadScores();
        }}
      />

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除选手</AlertDialogTitle>
            <AlertDialogDescription>
              {`确认删除选手「${pendingDelete?.name ?? ''}」吗？该选手的全部比赛成绩也会被一并删除，且无法恢复。`}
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
