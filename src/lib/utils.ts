import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const RANK_TYPE_LABEL: Record<string, string> = {
  ICPC: 'ICPC 赛制',
  ACM: 'ACM 赛制',
  WEEKLY: '周赛（按总分）',
  OI: 'OI 赛制（按总分）',
  IOI: 'IOI 赛制（按总分）',
};

/** 外部平台赛制的中文说明，未知赛制按是否按总分排名兜底 */
export function rankTypeLabel(
  rankType: string | null | undefined,
  scoreBased: boolean,
): string | null {
  const key = rankType?.trim().toUpperCase();
  if (key && RANK_TYPE_LABEL[key]) return RANK_TYPE_LABEL[key];
  return scoreBased ? '按总分排名' : null;
}

/** 总分可能是小数（OI 部分分），整数时不显示小数位 */
export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
