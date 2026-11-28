import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { contestantApi } from '../api';
import { toErrorMessage } from '../api/http';
import { Alert } from '../components/Alert';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { useLiveData } from '../hooks/useLiveData';
import type { Contestant, ContestantInput, Paginated } from '../types';
import { initials } from '../utils/format';

const PAGE_SIZE = 8;

const EMPTY_FORM: ContestantInput = { name: '' };

type Notice = { tone: 'success' | 'error'; text: string };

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
  const [notice, setNotice] = useState<Notice | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contestant | null>(null);
  const [form, setForm] = useState<ContestantInput>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<Contestant | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useLiveData(() => {
    void load(true);
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (contestant: Contestant) => {
    setEditing(contestant);
    setForm({ name: contestant.name });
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
      if (editing) {
        await contestantApi.update(editing.id, form);
        setNotice({ tone: 'success', text: `选手「${form.name}」已更新` });
      } else {
        await contestantApi.create(form);
        setNotice({ tone: 'success', text: `选手「${form.name}」已添加` });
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
      setNotice({ tone: 'success', text: `已批量添加 ${result.created} 名选手` });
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
      setNotice({ tone: 'success', text: `选手「${pendingDelete.name}」已删除` });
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
          <h2 className="page-title">选手管理</h2>
          <p className="page-description">
            维护参赛选手名单。选手在不同比赛中可以使用不同别名，别名在比赛与成绩中单独填写。
          </p>
        </div>
        <div className="page-header__actions">
          <button type="button" className="button button--ghost" onClick={openBatch}>
            批量添加
          </button>
          <button type="button" className="button button--primary" onClick={openCreate}>
            新增选手
          </button>
        </div>
      </header>

      {notice ? (
        <Alert tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}

      <section className="panel">
        <div className="toolbar">
          <div className="toolbar__group">
            <label className="field field--inline">
              <span className="field__label">搜索</span>
              <input
                className="input"
                type="search"
                placeholder="按选手姓名搜索"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </label>
          </div>
          <span className="toolbar__hint">共 {data.total} 名选手</span>
        </div>

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>选手</th>
                <th className="col-num">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={2} className="table-state">
                    正在加载选手数据…
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={2} className="table-state">
                    暂无选手，点击右上角「新增选手」开始录入。
                  </td>
                </tr>
              ) : (
                data.items.map((contestant) => (
                  <tr key={contestant.id}>
                    <td>
                      <div className="contestant-cell">
                        <span className="avatar">{initials(contestant.name)}</span>
                        <div className="contestant-cell__name">{contestant.name}</div>
                      </div>
                    </td>
                    <td className="col-num">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="button button--ghost button--sm"
                          onClick={() => openEdit(contestant)}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="button button--danger-ghost button--sm"
                          onClick={() => setPendingDelete(contestant)}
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

      <Modal
        open={formOpen}
        title={editing ? '编辑选手' : '新增选手'}
        subtitle={editing ? `正在编辑 ID #${editing.id}` : '填写选手姓名即可完成录入'}
        onClose={closeForm}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeForm} disabled={saving}>
              取消
            </button>
            <button
              type="submit"
              form="contestant-form"
              className="button button--primary"
              disabled={saving}
            >
              {saving ? '保存中…' : '保存'}
            </button>
          </>
        }
      >
        <form id="contestant-form" className="form-grid" onSubmit={handleSubmit}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <label className="field">
            <span className="field__label">姓名</span>
            <input
              className="input"
              value={form.name}
              maxLength={40}
              placeholder="请输入选手姓名"
              onChange={(event) => setForm({ name: event.target.value })}
              autoFocus
            />
          </label>
        </form>
      </Modal>

      <Modal
        open={batchOpen}
        title="批量添加选手"
        subtitle="每行一个姓名，也支持用逗号分隔"
        width={560}
        onClose={closeBatch}
        footer={
          <>
            <button type="button" className="button button--ghost" onClick={closeBatch} disabled={batchSaving}>
              取消
            </button>
            <button
              type="submit"
              form="contestant-batch-form"
              className="button button--primary"
              disabled={batchSaving}
            >
              {batchSaving ? '添加中…' : `添加 ${uniqueBatchNames.length} 名选手`}
            </button>
          </>
        }
      >
        <form id="contestant-batch-form" className="form-grid" onSubmit={handleBatchSubmit}>
          {batchError ? <Alert tone="error">{batchError}</Alert> : null}
          <label className="field">
            <span className="field__label">选手名单</span>
            <textarea
              className="input input--textarea"
              rows={8}
              placeholder={'张三\n李四\n王五\n\n也可以写成：张三, 李四, 王五'}
              value={batchText}
              onChange={(event) => setBatchText(event.target.value)}
              autoFocus
            />
            <span className="form-hint">
              共识别 {batchNames.length} 个姓名，去重后 {uniqueBatchNames.length} 名。
            </span>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="删除选手"
        message={`确认删除选手「${pendingDelete?.name ?? ''}」吗？该选手的全部比赛成绩也会被一并删除，且无法恢复。`}
        busy={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}