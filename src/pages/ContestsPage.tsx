import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Plus, Search } from 'lucide-react';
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

import { contestApi, contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import { ContestTypesPanel } from '../components/ContestTypesPanel';
import { PageHeader } from '../components/page-header';
import { Pagination } from '../components/Pagination';
import { useLiveData } from '../hooks/useLiveData';
import type {
  Contest,
  ContestInput,
  ContestParticipantInput,
  ContestType,
  Paginated,
} from '../types';
import { ContestParticipantsDialog } from './ContestParticipantsDialog';

const PAGE_SIZE = 8;

function createDefaultForm(): ContestInput {
  return { name: '', typeId: null, participants: [] };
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
  const [form, setForm] = useState<ContestInput>(createDefaultForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preservedParticipants, setPreservedParticipants] = useState<ContestParticipantInput[]>([]);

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

  const openCreate = () => {
    setEditing(null);
    setPreservedParticipants([]);
    setForm(createDefaultForm());
    setFormError(null);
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
    setForm({ name: contest.name, typeId: contest.typeId, participants: [] });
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
      setFormError('比赛名称不能为空');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload: ContestInput = {
        name: form.name.trim(),
        typeId: form.typeId,
        participants: preservedParticipants,
      };
      if (editing) {
        await contestApi.update(editing.id, payload);
        toast.success(`比赛「${payload.name}」已更新`);
      } else {
        await contestApi.create(payload);
        toast.success(`比赛「${payload.name}」已创建，请为其添加参赛选手`);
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="比赛管理"
        description={
          tab === 'types'
            ? '维护比赛分类，例如牛客、C、A 等。切换至「比赛列表」可创建比赛。'
            : '创建与维护比赛，并通过「参赛选手」为每场比赛选择选手与别名。成绩录入请在「加分管理」中进行。'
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
                    <TableHead className="text-right">参赛人数</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-muted-foreground h-32 text-center">
                        <Loader2 className="mr-2 inline size-4 animate-spin" />
                        正在加载比赛数据…
                      </TableCell>
                    </TableRow>
                  ) : data.items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-muted-foreground h-32 text-center">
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
                        <TableCell className="text-right tabular-nums">
                          {contest.participantCount}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑比赛' : '新增比赛'}</DialogTitle>
            <DialogDescription>
              {editing ? `正在编辑 ID #${editing.id}` : '填写比赛名称并选择类型，保存后可添加参赛选手'}
            </DialogDescription>
          </DialogHeader>

          <form id="contest-form" className="grid gap-4" onSubmit={handleSubmit}>
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="contest-name">比赛名称</Label>
                <Input
                  id="contest-name"
                  value={form.name}
                  maxLength={80}
                  placeholder="例如 秋季算法热身赛"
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
            </div>

            <p className="text-muted-foreground text-sm">
              参赛选手与别名不在此处设置，保存后请使用该场比赛的「参赛选手」按钮管理。
            </p>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="contest-form" disabled={saving}>
              {saving ? '保存中…' : '保存'}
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
              className="bg-destructive text-white hover:bg-destructive/90"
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
