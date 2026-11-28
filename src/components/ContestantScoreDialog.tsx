import { useCallback, useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { adjustmentApi } from '../api';
import { toErrorMessage } from '../api/http';
import type { Contestant, ContestantScoreSummary, ScoreAdjustment } from '../types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { formatDateTime } from '../utils/format';

const TAG_PRESETS = ['作弊扣分', '违规调整', '补录', '修正'];
const CUSTOM_TAG = '其他';

interface Props {
  contestant: Contestant | null;
  onClose: () => void;
  onChanged: () => void;
}

const EMPTY_FORM = { points: '', tag: TAG_PRESETS[0], customTag: '', reason: '' };

export function ContestantScoreDialog({ contestant, onClose, onChanged }: Props) {
  const [summary, setSummary] = useState<ContestantScoreSummary | null>(null);
  const [items, setItems] = useState<ScoreAdjustment[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const contestantId = contestant?.id ?? null;

  const load = useCallback(async () => {
    if (contestantId === null) return;
    setLoading(true);
    try {
      const [score, list] = await Promise.all([
        adjustmentApi.score(contestantId),
        adjustmentApi.list(contestantId),
      ]);
      setSummary(score);
      setItems(list.items);
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [contestantId]);

  useEffect(() => {
    if (contestantId === null) {
      setSummary(null);
      setItems([]);
      setForm(EMPTY_FORM);
      return;
    }
    setForm(EMPTY_FORM);
    void load();
  }, [contestantId, load]);

  const submit = async () => {
    if (contestantId === null) return;
    const points = Number(form.points.trim());
    if (!Number.isInteger(points)) {
      toast.error('请填写正确的目标分数（整数）');
      return;
    }
    const tag = form.tag === CUSTOM_TAG ? form.customTag.trim() : form.tag;
    if (!tag) {
      toast.error('请填写或选择改分标签');
      return;
    }
    const reason = form.reason.trim();
    if (!reason) {
      toast.error('请填写改分理由');
      return;
    }

    setSaving(true);
    try {
      const result = await adjustmentApi.setTotal({ contestantId, points, tag, reason });
      toast.success(`已将总分从 ${result.previousTotal} 改为 ${result.total}`);
      setForm(EMPTY_FORM);
      await load();
      onChanged();
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: ScoreAdjustment) => {
    setSaving(true);
    try {
      await adjustmentApi.remove(item.id);
      toast.success('已删除该积分调整');
      await load();
      onChanged();
    } catch (error) {
      toast.error(toErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={contestant !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contestant ? `修改「${contestant.name}」的分数` : '修改分数'}</DialogTitle>
          <DialogDescription>
            直接设置当前总分，差值会记为一条积分调整并写入分数变动记录，需要填写标签与理由。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="bg-muted/40 flex flex-wrap items-baseline gap-3 rounded-lg border px-3 py-2.5">
            <span className="text-muted-foreground text-xs">当前总分</span>
            <span className="text-xl font-semibold tabular-nums">
              {loading && !summary ? '…' : (summary?.total ?? '—')}
            </span>
            {summary ? (
              <span className="text-muted-foreground text-xs">
                比赛 {summary.contestPoints} · 调整 {summary.adjustment > 0 ? '+' : ''}
                {summary.adjustment}
              </span>
            ) : null}
          </div>

          <div className="grid gap-3">
            <div className="grid grid-cols-[110px_minmax(0,1fr)] items-end gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="contestant-total" className="text-xs">
                  目标总分
                </Label>
                <Input
                  id="contestant-total"
                  className="h-8 tabular-nums"
                  inputMode="numeric"
                  placeholder={summary ? String(summary.total) : '例如 42'}
                  value={form.points}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, points: event.target.value }))
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <span className="text-muted-foreground text-xs font-medium">标签</span>
                <Select
                  value={form.tag}
                  onValueChange={(value) => setForm((current) => ({ ...current, tag: value }))}
                >
                  <SelectTrigger className="h-8">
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
            </div>

            {form.tag === CUSTOM_TAG ? (
              <div className="grid gap-1.5">
                <Label htmlFor="contestant-custom-tag" className="text-xs">
                  自定义标签
                </Label>
                <Input
                  id="contestant-custom-tag"
                  className="h-8"
                  placeholder="例如：线下赛补分"
                  value={form.customTag}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, customTag: event.target.value }))
                  }
                />
              </div>
            ) : null}

            <div className="grid gap-1.5">
              <Label htmlFor="contestant-reason" className="text-xs">
                改分理由
              </Label>
              <Input
                id="contestant-reason"
                className="h-8"
                placeholder="例如：比赛期间作弊，取消本场加分并追加处罚"
                value={form.reason}
                onChange={(event) =>
                  setForm((current) => ({ ...current, reason: event.target.value }))
                }
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground text-xs font-medium">
              积分调整记录（{items.length}）
            </span>
            <div className="max-h-[180px] overflow-y-auto rounded-md border">
              {loading && items.length === 0 ? (
                <p className="text-muted-foreground flex items-center gap-2 px-3 py-3 text-xs">
                  <Loader2 className="size-3.5 animate-spin" />
                  正在加载…
                </p>
              ) : items.length === 0 ? (
                <p className="text-muted-foreground px-3 py-3 text-xs">暂无积分调整记录。</p>
              ) : (
                <ul className="divide-y">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2 px-3 py-2">
                      <span
                        className={
                          item.points > 0
                            ? 'w-12 shrink-0 text-right text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400'
                            : 'w-12 shrink-0 text-right text-sm font-semibold text-rose-600 tabular-nums dark:text-rose-400'
                        }
                      >
                        {item.points > 0 ? `+${item.points}` : item.points}
                      </span>
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        {item.tag}
                      </Badge>
                      <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
                        {item.reason ?? '—'}
                      </span>
                      <span className="text-muted-foreground shrink-0 text-[11px]">
                        {formatDateTime(item.createdAt)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0"
                        aria-label="删除该积分调整"
                        disabled={saving}
                        onClick={() => void remove(item)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            关闭
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={saving || loading}>
            {saving ? <Loader2 className="animate-spin" /> : null}
            保存分数
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
