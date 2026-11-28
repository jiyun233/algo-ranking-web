import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { adjustmentApi, contestantApi } from '../api';
import { toErrorMessage } from '../api/http';
import type { AdjustmentInput, Contestant, ScoreAdjustment } from '../types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatDateTime } from '../utils/format';

const TAG_PRESETS = ['作弊扣分', '违规调整', '补录', '修正'];
const CUSTOM_TAG = '其他';

interface FormState {
  points: string;
  tag: string;
  customTag: string;
  reason: string;
}

const EMPTY_FORM: FormState = { points: '', tag: TAG_PRESETS[0], customTag: '', reason: '' };

function effectiveTag(form: FormState): string {
  return form.tag === CUSTOM_TAG ? form.customTag.trim() : form.tag;
}

export function ScoreAdjustmentsPanel({ refreshKey }: { refreshKey: number }) {
  const [contestants, setContestants] = useState<Contestant[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [items, setItems] = useState<ScoreAdjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);

  const loadContestants = useCallback(async () => {
    try {
      const response = await contestantApi.listAll();
      setContestants(response.items);
      setSelectedId((current) => current ?? response.items[0]?.id ?? null);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadItems = useCallback(async (contestantId: number) => {
    try {
      const response = await adjustmentApi.list(contestantId);
      setItems(response.items);
    } catch (error) {
      toast.error(toErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    void loadContestants();
  }, [loadContestants]);

  useEffect(() => {
    if (selectedId === null) {
      setItems([]);
      return;
    }
    void loadItems(selectedId);
  }, [selectedId, loadItems, refreshKey]);

  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.points, 0),
    [items],
  );

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const submit = async () => {
    if (selectedId === null) {
      toast.error('请先选择选手');
      return;
    }
    const points = Number(form.points.trim());
    if (!Number.isInteger(points) || points === 0) {
      toast.error('调整分值必须是非 0 整数（可为负数）');
      return;
    }
    const tag = effectiveTag(form);
    if (!tag) {
      toast.error('请填写标签');
      return;
    }
    const reason = form.reason.trim();
    if (!reason) {
      toast.error('请填写调整理由');
      return;
    }

    const payload: AdjustmentInput = { contestantId: selectedId, points, tag, reason };
    setSaving(true);
    try {
      if (editingId === null) {
        await adjustmentApi.create(payload);
        toast.success('已添加积分调整');
      } else {
        await adjustmentApi.update(editingId, { points, tag, reason });
        toast.success('已保存积分调整');
      }
      resetForm();
      await loadItems(selectedId);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: ScoreAdjustment) => {
    const isPreset = TAG_PRESETS.includes(item.tag);
    setEditingId(item.id);
    setForm({
      points: String(item.points),
      tag: isPreset ? item.tag : CUSTOM_TAG,
      customTag: isPreset ? '' : item.tag,
      reason: item.reason ?? '',
    });
  };

  const remove = async (item: ScoreAdjustment) => {
    setSaving(true);
    try {
      await adjustmentApi.remove(item.id);
      toast.success('已删除积分调整');
      if (editingId === item.id) resetForm();
      if (selectedId !== null) await loadItems(selectedId);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex flex-wrap items-baseline justify-between gap-2 text-base">
          <span>选手积分调整</span>
          <span className="text-muted-foreground text-xs font-normal">
            按选手手动增减积分，需填写标签与理由，调整会自动计入总榜
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="px-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-xs font-medium">选手</span>
            <Select
              value={selectedId === null ? '' : String(selectedId)}
              onValueChange={(value) => {
                setSelectedId(Number(value));
                resetForm();
              }}
            >
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder={loading ? '加载中…' : '选择选手'} />
              </SelectTrigger>
              <SelectContent>
                {contestants.map((contestant) => (
                  <SelectItem key={contestant.id} value={String(contestant.id)}>
                    {contestant.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="bg-muted/50 flex items-baseline gap-2 rounded-md border px-3 py-1.5">
            <span className="text-muted-foreground text-[11px]">调整合计</span>
            <span
              className={
                total === 0
                  ? 'text-sm font-semibold tabular-nums'
                  : total > 0
                    ? 'text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400'
                    : 'text-sm font-semibold text-rose-600 tabular-nums dark:text-rose-400'
              }
            >
              {total > 0 ? `+${total}` : total}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={saving || loading}
            onClick={() => {
              void loadContestants();
              if (selectedId !== null) void loadItems(selectedId);
            }}
          >
            <RefreshCw />
            刷新
          </Button>
        </div>
      </CardContent>

      <CardContent className="px-5">
        <div className="bg-muted/30 flex flex-wrap items-end gap-3 rounded-lg border p-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adjust-points" className="text-xs">
              分值（可负）
            </Label>
            <Input
              id="adjust-points"
              className="h-8 w-[110px] tabular-nums"
              inputMode="numeric"
              placeholder="例如 -5"
              value={form.points}
              onChange={(event) =>
                setForm((current) => ({ ...current, points: event.target.value }))
              }
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-xs font-medium">标签</span>
            <Select
              value={form.tag}
              onValueChange={(value) => setForm((current) => ({ ...current, tag: value }))}
            >
              <SelectTrigger className="h-8 w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TAG_PRESETS.map((tag) => (
                  <SelectItem key={tag} value={tag}>
                    {tag}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM_TAG}>{CUSTOM_TAG}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.tag === CUSTOM_TAG ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adjust-custom-tag" className="text-xs">
                自定义标签
              </Label>
              <Input
                id="adjust-custom-tag"
                className="h-8 w-[140px]"
                placeholder="例如：迟到处罚"
                value={form.customTag}
                onChange={(event) =>
                  setForm((current) => ({ ...current, customTag: event.target.value }))
                }
              />
            </div>
          ) : null}
          <div className="flex min-w-[220px] flex-1 flex-col gap-1.5">
            <Label htmlFor="adjust-reason" className="text-xs">
              理由
            </Label>
            <Input
              id="adjust-reason"
              className="h-8"
              placeholder="例如：比赛期间使用 AI 被判作弊"
              value={form.reason}
              onChange={(event) =>
                setForm((current) => ({ ...current, reason: event.target.value }))
              }
            />
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" disabled={saving} onClick={() => void submit()}>
              {saving ? <Loader2 className="animate-spin" /> : <Plus />}
              {editingId === null ? '添加调整' : '保存修改'}
            </Button>
            {editingId !== null ? (
              <Button type="button" size="sm" variant="outline" onClick={resetForm} disabled={saving}>
                取消
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>

      <div className="overflow-x-auto border-t">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[90px] pl-5 text-right">分值</TableHead>
              <TableHead className="w-[120px]">标签</TableHead>
              <TableHead>理由</TableHead>
              <TableHead className="w-[150px]">时间</TableHead>
              <TableHead className="w-[110px] pr-5 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground h-24 text-center">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" />
                    正在加载…
                  </span>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground h-24 text-center">
                  该选手暂无积分调整记录。
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="pl-5 text-right font-semibold tabular-nums">
                    <span
                      className={
                        item.points > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {item.points > 0 ? `+${item.points}` : item.points}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{item.tag}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{item.reason ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {formatDateTime(item.createdAt)}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label="编辑调整"
                        disabled={saving}
                        onClick={() => startEdit(item)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label="删除调整"
                        disabled={saving}
                        onClick={() => void remove(item)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
