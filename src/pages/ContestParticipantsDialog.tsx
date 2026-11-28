import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';

import { Alert, AlertDescription } from '@/components/ui/alert';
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

import { contestApi, contestantApi } from '../api';
import { toErrorMessage } from '../api/http';
import type { Contest, ContestParticipantInput, Contestant } from '../types';

interface ContestParticipantsDialogProps {
  contest: Contest;
  onClose: () => void;
  onChanged: () => void;
}

export function ContestParticipantsDialog({
  contest,
  onClose,
  onChanged,
}: ContestParticipantsDialogProps) {
  const [contestants, setContestants] = useState<Contestant[]>([]);
  const [participants, setParticipants] = useState<ContestParticipantInput[]>(
    contest.participants.map((item) => ({
      contestantId: item.contestantId,
      alias: item.alias ?? '',
    })),
  );
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    contestantApi
      .listAll()
      .then((response) => {
        if (!cancelled) setContestants(response.items);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(toErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const contestantMap = useMemo(
    () => new Map(contestants.map((item) => [item.id, item])),
    [contestants],
  );

  const filteredContestants = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    if (!query) return contestants;
    return contestants.filter((item) => item.name.toLowerCase().includes(query));
  }, [contestants, keyword]);

  const isSelected = (contestantId: number) =>
    participants.some((item) => item.contestantId === contestantId);

  const toggleContestant = (contestantId: number) => {
    setParticipants((current) =>
      current.some((item) => item.contestantId === contestantId)
        ? current.filter((item) => item.contestantId !== contestantId)
        : [...current, { contestantId, alias: '' }],
    );
  };

  const updateAlias = (contestantId: number, alias: string) => {
    setParticipants((current) =>
      current.map((item) => (item.contestantId === contestantId ? { ...item, alias } : item)),
    );
  };

  const removeParticipant = (contestantId: number) => {
    setParticipants((current) => current.filter((item) => item.contestantId !== contestantId));
  };

  const selectAll = () => {
    setParticipants((current) => {
      const existing = new Set(current.map((item) => item.contestantId));
      const additions = contestants
        .filter((item) => !existing.has(item.id))
        .map((item) => ({ contestantId: item.id, alias: '' }));
      return [...current, ...additions];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await contestApi.update(contest.id, {
        name: contest.name,
        typeId: contest.typeId,
        participants: participants.map((item) => ({
          contestantId: item.contestantId,
          alias: item.alias?.trim() ? item.alias.trim() : null,
        })),
      });
      onChanged();
      onClose();
    } catch (err) {
      setError(toErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>参赛选手</DialogTitle>
          <DialogDescription>{`${contest.typeName ?? '未分类'} · ${contest.name}`}</DialogDescription>
        </DialogHeader>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <p className="text-muted-foreground text-sm">
          在此选择本场比赛的参赛选手。取消勾选会同时删除该选手在本场比赛的成绩记录。
        </p>

        {loading ? (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" />
            正在加载选手…
          </p>
        ) : contestants.length === 0 ? (
          <p className="text-muted-foreground text-sm">还没有选手，请先到「选手管理」添加选手。</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">可选选手</span>
                <div className="relative">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                  <Input
                    type="search"
                    className="h-8 w-36 pl-8"
                    placeholder="搜索姓名"
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                  />
                </div>
              </div>
              <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {filteredContestants.length === 0 ? (
                  <p className="text-muted-foreground text-sm">没有匹配的选手。</p>
                ) : (
                  filteredContestants.map((contestant) => (
                    <Button
                      key={contestant.id}
                      type="button"
                      variant={isSelected(contestant.id) ? 'secondary' : 'ghost'}
                      className="w-full justify-between"
                      onClick={() => toggleContestant(contestant.id)}
                    >
                      <span className="truncate">{contestant.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {isSelected(contestant.id) ? '已添加' : '添加'}
                      </span>
                    </Button>
                  ))
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">已选选手（{participants.length} 人）</span>
                {contestants.length > 0 ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={selectAll}
                  >
                    全部添加
                  </Button>
                ) : null}
              </div>
              <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                {participants.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    从左侧选择参赛选手，可在此填写本场别名。
                  </p>
                ) : (
                  participants.map((participant) => (
                    <div key={participant.contestantId} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {contestantMap.get(participant.contestantId)?.name ??
                          `#${participant.contestantId}`}
                      </span>
                      <Input
                        className="h-8 w-36"
                        placeholder="本场别名（可留空）"
                        value={participant.alias ?? ''}
                        maxLength={40}
                        onChange={(event) =>
                          updateAlias(participant.contestantId, event.target.value)
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label="移除"
                        onClick={() => removeParticipant(participant.contestantId)}
                      >
                        <X />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || loading}
          >
            {saving ? '保存中…' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
