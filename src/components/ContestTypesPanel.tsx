import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, Plus } from 'lucide-react';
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
import { Card, CardContent } from '@/components/ui/card';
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

import { contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import type { ContestType } from '../types';

interface ContestTypesPanelProps {
  onChanged?: () => void;
  onViewContests?: (typeId: number) => void;
}

export function ContestTypesPanel({ onChanged, onViewContests }: ContestTypesPanelProps) {
  const [types, setTypes] = useState<ContestType[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContestType | null>(null);
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<ContestType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await contestTypeApi.list();
      setTypes(response.items);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (type: ContestType) => {
    setEditing(type);
    setName(type.name);
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) {
      setFormError('类型名称不能为空');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await contestTypeApi.update(editing.id, { name });
        toast.success(`比赛类型「${name}」已更新`);
      } else {
        await contestTypeApi.create({ name });
        toast.success(`比赛类型「${name}」已创建`);
      }
      setFormOpen(false);
      await load();
      onChanged?.();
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
      await contestTypeApi.remove(pendingDelete.id);
      toast.success(`比赛类型「${pendingDelete.name}」已删除`);
      setPendingDelete(null);
      await load();
      onChanged?.();
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground text-sm">
            删除类型不会删除比赛，相关比赛会变为「未分类」。
          </p>
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground text-sm">共 {types.length} 种类型</span>
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus />
              新增类型
            </Button>
          </div>
        </CardContent>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>类型名称</TableHead>
                <TableHead className="text-right">关联比赛</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-muted-foreground h-32 text-center">
                    <Loader2 className="mr-2 inline size-4 animate-spin" />
                    正在加载比赛类型…
                  </TableCell>
                </TableRow>
              ) : types.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-muted-foreground h-32 text-center">
                    暂无比赛类型，点击右上角「新增类型」开始创建。
                  </TableCell>
                </TableRow>
              ) : (
                types.map((type) => (
                  <TableRow key={type.id}>
                    <TableCell>
                      <Badge variant="secondary">{type.name}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {type.contestCount > 0 ? (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          className="h-auto p-0"
                          onClick={() => onViewContests?.(type.id)}
                        >
                          {type.contestCount} 场
                        </Button>
                      ) : (
                        <span className="text-muted-foreground tabular-nums">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(type)}
                        >
                          编辑
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setPendingDelete(type)}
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
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑比赛类型' : '新增比赛类型'}</DialogTitle>
            <DialogDescription>
              {editing ? `正在编辑 ID #${editing.id}` : '例如牛客、C、A 等'}
            </DialogDescription>
          </DialogHeader>

          <form id="contest-type-form" className="grid gap-4" onSubmit={handleSubmit}>
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="grid gap-2">
              <Label htmlFor="contest-type-name">类型名称</Label>
              <Input
                id="contest-type-name"
                value={name}
                maxLength={30}
                placeholder="例如 牛客 / C / A"
                onChange={(event) => setName(event.target.value)}
                autoFocus
              />
            </div>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeForm} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="contest-type-form" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除比赛类型</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete && pendingDelete.contestCount > 0
                ? `确认删除类型「${pendingDelete.name}」吗？该类型下的 ${pendingDelete.contestCount} 场比赛不会被删除，但会变为「未分类」。`
                : `确认删除类型「${pendingDelete?.name ?? ''}」吗？`}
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
    </>
  );
}
