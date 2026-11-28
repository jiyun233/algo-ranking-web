import type { ResultStatus } from '../types';

export function initials(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : '?';
}

export const RESULT_STATUS_LABELS: Record<ResultStatus, string> = {
  normal: '正常',
  cheating: '作弊',
  violation: '违规',
  absent: '缺席',
  withdrawn: '弃赛',
  other: '其他',
};

/** 状态展示文案：选择「其他」时优先展示自定义说明 */
export function resultStatusText(status: ResultStatus, reason: string | null): string {
  if (status === 'other' && reason?.trim()) return reason.trim();
  return RESULT_STATUS_LABELS[status];
}

export function formatDate(value: string): string {
  return value ? value.slice(0, 10) : '—';
}

/** SQLite 的 datetime('now') 为 UTC 且无时区标记，这里统一按 UTC 解析后转本地时间 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (input: number) => String(input).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}