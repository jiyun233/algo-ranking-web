import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { contestTypeApi } from '../api';
import { toErrorMessage } from '../api/http';
import type { ContestType } from '../types';
import { Alert } from './Alert';
import { ConfirmDialog } from './ConfirmDialog';
import { Modal } from './Modal';

type Notice = { tone: 'success' | 'error'; text: string };

interface ContestTypesPanelProps {
  onChanged?: () => void;
  onViewContests?: (typeId: number) => void;
}

export function ContestTypesPanel({ onChanged, onViewContests }: ContestTypesPanelProps) {
  const [types, setTypes] = useState<ContestType[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);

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
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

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
        setNotice({ tone: 'success', text: `比赛类型「${name}」已更新` });
      } else {
        await contestTypeApi.create({ name });
        setNotice({ tone: 'success', text: `比赛类型「${name}」已创建` });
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
      setNotice({ tone: 'success', text: `比赛类型「${pendingDelete.name}」已删除` });
      setPendingDelete(null);
      await load();
      onChanged?.();
    } catch (error) {
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      {notice ? (
        <Alert tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      ) : null}

      <section className="panel">
        <div className="toolbar">
          <div className="toolbar__group">
            <span className="form-hint">
              删除类型不会删除比赛，相关比赛会变为「未分类」。
            </span>
          </div>
          <div className="toolbar__group">
            <span className="toolbar__hint">共 {types.length} 种类型</span>
            <button type="button" className="button button--primary button--sm" onClick={openCreate}>
              新增类型
            </button>
          </div>
        </div>

        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>类型名称</th>
                <th className="col-num">关联比赛</th>
                <th className="col-num">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={3} className="table-state">
                    正在加载比赛类型…
                  </td>
                </tr>
              ) : types.length === 0 ? (
                <tr>
                  <td colSpan={3} className="table-state">
                    暂无比赛类型，点击右上角「新增类型」开始创建。
                  </td>
                </tr>
              ) : (
                types.map((type) => (
                  <tr key={type.id}>
                    <td>
                      <span className="type-badge">{type.name}</span>
                    </td>
                    <td className="col-num">
                      {type.contestCount > 0 ? (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => onViewContests?.(type.id)}
                        >
                          {type.contestCount} 场
                        </button>
                      ) : (
                        <span className="cell-muted">0</span>
                      )}
                    </td>
                    <td className="col-num">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="button button--ghost button--sm"
                          onClick={() => openEdit(type)}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="button button--danger-ghost button--sm"
                          onClick={() => setPendingDelete(type)}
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
      </section>

      <Modal
        open={formOpen}
        title={editing ? '编辑比赛类型' : '新增比赛类型'}
        subtitle={editing ? `正在编辑 ID #${editing.id}` : '例如牛客、C、A 等'}
        onClose={closeForm}
        footer={
          <>
            <button
              type="button"
              className="button button--ghost"
              onClick={closeForm}
              disabled={saving}
            >
              取消
            </button>
            <button
              type="submit"
              form="contest-type-form"
              className="button button--primary"
              disabled={saving}
            >
              {saving ? '保存中…' : '保存'}
            </button>
          </>
        }
      >
        <form id="contest-type-form" className="form-grid" onSubmit={handleSubmit}>
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <label className="field">
            <span className="field__label">类型名称</span>
            <input
              className="input"
              value={name}
              maxLength={30}
              placeholder="例如 牛客 / C / A"
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="删除比赛类型"
        message={
          pendingDelete && pendingDelete.contestCount > 0
            ? `确认删除类型「${pendingDelete.name}」吗？该类型下的 ${pendingDelete.contestCount} 场比赛不会被删除，但会变为「未分类」。`
            : `确认删除类型「${pendingDelete?.name ?? ''}」吗？`
        }
        busy={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}