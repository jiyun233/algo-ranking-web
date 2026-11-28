import { useEffect, useMemo, useState } from 'react';
import { contestApi, contestantApi } from '../api';
import { toErrorMessage } from '../api/http';
import { Alert } from '../components/Alert';
import { Modal } from '../components/Modal';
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
    <Modal
      open
      title="参赛选手"
      subtitle={`${contest.typeName ?? '未分类'} · ${contest.name}`}
      width={860}
      onClose={() => {
        if (!saving) onClose();
      }}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={onClose}
            disabled={saving}
          >
            取消
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={() => void handleSave()}
            disabled={saving || loading}
          >
            {saving ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      {error ? (
        <Alert tone="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <p className="form-hint">
        在此选择本场比赛的参赛选手。取消勾选会同时删除该选手在本场比赛的成绩记录。
      </p>

      {loading ? (
        <p className="form-hint">正在加载选手…</p>
      ) : contestants.length === 0 ? (
        <p className="form-hint">还没有选手，请先到「选手管理」添加选手。</p>
      ) : (
        <div className="participant-picker">
          <div className="participant-picker__column">
            <div className="participant-picker__head">
              <span>可选选手</span>
              <input
                className="input input--sm"
                type="search"
                placeholder="搜索姓名"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
            <div className="participant-picker__list">
              {filteredContestants.length === 0 ? (
                <p className="form-hint">没有匹配的选手。</p>
              ) : (
                filteredContestants.map((contestant) => (
                  <button
                    key={contestant.id}
                    type="button"
                    className={`picker-item${isSelected(contestant.id) ? ' picker-item--selected' : ''}`}
                    onClick={() => toggleContestant(contestant.id)}
                  >
                    <span className="picker-item__name">{contestant.name}</span>
                    <span className="picker-item__state">
                      {isSelected(contestant.id) ? '已添加' : '添加'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="participant-picker__column">
            <div className="participant-picker__head">
              <span>已选选手（{participants.length} 人）</span>
              {contestants.length > 0 ? (
                <button type="button" className="link-button" onClick={selectAll}>
                  全部添加
                </button>
              ) : null}
            </div>
            <div className="participant-picker__list">
              {participants.length === 0 ? (
                <p className="form-hint">从左侧选择参赛选手，可在此填写本场别名。</p>
              ) : (
                participants.map((participant) => (
                  <div key={participant.contestantId} className="selected-item">
                    <span className="selected-item__name">
                      {contestantMap.get(participant.contestantId)?.name ??
                        `#${participant.contestantId}`}
                    </span>
                    <input
                      className="input input--sm"
                      placeholder="本场别名（可留空）"
                      value={participant.alias ?? ''}
                      maxLength={40}
                      onChange={(event) =>
                        updateAlias(participant.contestantId, event.target.value)
                      }
                    />
                    <button
                      type="button"
                      className="icon-button icon-button--sm"
                      aria-label="移除"
                      onClick={() => removeParticipant(participant.contestantId)}
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}