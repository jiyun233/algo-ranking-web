import type { ContestDetail, ContestDetailRow, RankingEntry } from '../types';

export const MEDAL_BANDS = [
  { key: 'gold', label: '金牌', percent: 10 },
  { key: 'silver', label: '银牌', percent: 30 },
  { key: 'bronze', label: '铜牌', percent: 60 },
] as const;

export interface BoardPlace {
  number: number;
  counted: boolean;
  medal?: (typeof MEDAL_BANDS)[number];
}

type Participant = { counted: boolean; rank?: number | null };

function hasRank(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** 使用完整榜单计算奖牌线。旧接口可能省略名次，或只返回正积分前十名。 */
function placeRows<T extends Participant>(
  rows: T[],
  compareResults: (a: T, b: T) => number,
): (T & { place: BoardPlace })[] {
  const counted = rows.filter((row) => row.counted);
  const limits = MEDAL_BANDS.map((medal) => ({
    medal, lastRank: Math.ceil(counted.length * medal.percent / 100),
  }));
  const missingRanks = new Map<T, number>();
  if (counted.some((row) => !hasRank(row.rank))) {
    counted.sort(compareResults);
    let rank = 0;
    counted.forEach((row, index) => {
      if (index === 0 || compareResults(counted[index - 1], row) !== 0) rank = index + 1;
      missingRanks.set(row, rank);
    });
  }
  return rows.map((row, index) => {
    // 不计分选手的数字指其在原榜中的位置，不占正式名次和奖牌名额。
    const number = row.counted && hasRank(row.rank) ? row.rank : (missingRanks.get(row) ?? index + 1);
    const medal = row.counted ? limits.find(({ lastRank }) => number <= lastRank)?.medal : undefined;
    return { ...row, place: { number, counted: row.counted, medal } };
  });
}

export function placePointStandings(rows: RankingEntry[]) {
  return placeRows(rows, (a, b) => b.solved - a.solved);
}

export function placeContestStandings({ contest, rows }: ContestDetail) {
  const usePenalty = !['OI', 'IOI'].includes(contest.rankType?.trim().toUpperCase() ?? '');
  return placeRows(rows, (a: ContestDetailRow, b: ContestDetailRow) => {
    if (a.externalRank != null || b.externalRank != null) {
      if (a.externalRank == null) return 1;
      if (b.externalRank == null) return -1;
      return a.externalRank - b.externalRank;
    }
    if (contest.platform === 'manual') return b.solved - a.solved;
    if (contest.scoreBased) {
      return (b.totalScore ?? 0) - (a.totalScore ?? 0) || (usePenalty ? a.penalty - b.penalty : 0);
    }
    return b.acCount - a.acCount || a.penalty - b.penalty;
  });
}
