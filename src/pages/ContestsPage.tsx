import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { contestApi, contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import { Alert } from '../components/Alert';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ContestTypesPanel } from '../components/ContestTypesPanel';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useLiveData } from '../hooks/useLiveData';
import type { Contest, ContestInput, ContestParticipantInput, ContestType, Paginated } from '../types';
import { ContestParticipantsDialog } from './ContestParticipantsDialog';

const PAGE_SIZE = 8;

type Notice = { tone: 'success' | 'error'; text: string };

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
  const [notice, setNotice] = useState<Notice | null>(null);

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

  const load = useCallback(async (silent = false) => {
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
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveData(() => {
    void load(true);
    void loadTypes();
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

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
        setNotice({ tone: 'success', text: `比赛「${payload.name}」已更新` });
      } else {
        await contestApi.create(payload);
        setNotice({ tone: 'success', text: `比赛「${payload.name}」已创建，请为其添加参赛选手` });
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
      setNotice({ tone: 'success', text: `比赛「${pendingDelete.name}」已删除` });
      setPendingDelete(null);
      await load();
    } catch (error) {
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h2 className="page-title">比赛管理</h2>
          <p className="page-description">
            {tab === 'types'
              ? '维护比赛分类，例如牛客、C、A 等。切换至「比赛列表」可创建比赛。'
              : '创建与维护比赛，并通过「参赛选手」为每场比赛选择选手与别名。成绩录入请在「加分管理」中进行。'}
          </p>
        </div>
        <div className="page-header__actions">
          {tab === 'contests' ? (
            <button type="button" className="button button--primary" onClick={() => openCreate()}>
              新增比赛
            </button>
          ) : null}
        </div>
      </header>

      {notice ? (
        <Alert tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}

      <div className="page-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'types'}
          className={`page-tab${tab === 'types' ? ' page-tab--active' : ''}`}
          onClick={() => setSearchParams({})}
        >
          比赛类型
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'contests'}
          className={`page-tab${tab === 'contests' ? ' page-tab--active' : ''}`}
          onClick={() => setSearchParams({ tab: 'contests' })}
        >
          比赛列表
        </button>
      </div>

      {tab === 'types' ? (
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
      ) : (
        <>
          <section className="panel">
        <div className="toolbar">
          <div className="toolbar__group">
            <label className="field field--inline">
              <span className="field__label">搜索</span>
              <input
                className="input"
                type="search"
                placeholder="按比赛名称搜索"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </label>
            <label className="field field--inline">
              <span className="field__label">类型</span>
              <select
                className="input"
                value={typeFilter ?? 'all'}
                onChange={(event) => {
                  setTypeFilter(event.target.value === 'all' ? null : Number(event.target.value));
                  setPage(1);
                }}
              >
                <option value="all">全部类型</option>
                {contestTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <span className="toolbar__hint">共 {data.total} 场比赛</span>
        </div>

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>类型</th>
                <th>比赛</th>
                <th className="col-num">参赛人数</th>
                <th className="col-num">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="table-state">
                    正在加载比赛数据…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="table-state">
                    暂无比赛，点击右上角「新增比赛」开始创建。
                  </td>
                </tr>
              ) : (
                data.items.map((contest) => (
                  <tr key={contest.id}>
                    <td>
                      {contest.typeName ? (
                        <span className="type-badge">{contest.typeName}</span>
                      ) : (
                        <span className="type-badge type-badge--empty">未分类</span>
                      )}
                    </td>
                    <td className="col-strong">{contest.name}</td>
                    <td className="col-num">{contest.participantCount}</td>
                    <td className="col-num">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="button button--soft button--sm"
                          onClick={() => setParticipantsContest(contest)}
                        >
                          参赛选手
                        </button>
                        <button
                          type="button"
                          className="button button--ghost button--sm"
                          onClick={() => openEdit(contest)}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="button button--danger-ghost button--sm"
                          onClick={() => setPendingDelete(contest)}
                        >
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
      </section>
        </>
      )}

      <Modal
        open={formOpen}
        title={editing ? '编辑比赛' : '新增比赛'}
        subtitle={
          editing ? `正在编辑 ID #${editing.id}` : '填写比赛名称并选择类型，保存后可添加参赛选手'
        }
        width={560}
        onClose={closeForm}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeForm} disabled={saving}>
              取消
            </button>
            <button type="submit" form="contest-form" className="button button--primary" disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
          </>
        }
      >
        <form id="contest-form" className="form-grid" onSubmit={handleSubmit}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}

          <div className="form-row">
            <label className="field">
              <span className="field__label">比赛名称</span>
              <input
                className="input"
                value={form.name}
                maxLength={80}
                placeholder="例如 秋季算法热身赛"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                autoFocus
              />
            </label>
            <label className="field">
              <span className="field__label">比赛类型</span>
              <select
                className="input"
                value={form.typeId ?? ''}
                onChange={(event) =>
                  setForm({ ...form, typeId: event.target.value ? Number(event.target.value) : null })
                }
              >
                <option value="">未分类</option>
                {contestTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="form-hint">
            参赛选手与别名不在此处设置，保存后请使用该场比赛的「参赛选手」按钮管理。
          </p>
        </form>
      </Modal>

      {participantsContest ? (
        <ContestParticipantsDialog
          contest={participantsContest}
          onClose={() => setParticipantsContest(null)}
          onChanged={() => void load()}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="删除比赛"
        message={`确认删除比赛「${pendingDelete?.name ?? ''}」吗？该比赛下的所有成绩记录也会被删除，且无法恢复。`}
        busy={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}