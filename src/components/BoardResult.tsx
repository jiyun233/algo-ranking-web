import type { ResultStatus } from '../types';
import { resultStatusText } from '../utils/format';
import { MEDAL_BANDS, type BoardPlace } from '../utils/board-places';

export function BoardRank({ place, contestStatus }: { place: BoardPlace; contestStatus?: ResultStatus }) {
  const { number, counted, medal } = place;
  const hidden = contestStatus === 'cheating';
  const label = hidden ? '作弊，本场名次不显示' : counted
    ? `第 ${number} 名${medal ? `，${medal.label}` : ''}`
    : `原榜第 ${number} 位，不计分`;
  return (
    <span className={counted && !hidden ? 'board-rank' : 'board-rank board-rank--off'} data-medal={hidden ? undefined : medal?.key}
      role="img" aria-label={label} title={label}>
      {hidden ? '*' : number}
    </span>
  );
}

export function BoardPoints({ points, contestStatus }: { points: number; contestStatus?: ResultStatus }) {
  if (contestStatus !== 'cheating') return points;
  const label = '作弊，本场加分不显示';
  return <span role="img" aria-label={label} title={label}>-</span>;
}

export function BoardCheatingLegend() {
  return <span>作弊场次以 <b>*</b> 标记名次、<b>-</b> 标记加分。</span>;
}

export function BoardMedalLegend() {
  return (
    <span className="board-medal-key" title="按计分人数累计划线，人数向上取整，并列同色">
      <span>累计奖牌线</span>
      {MEDAL_BANDS.map(({ key, label, percent }) => (
        <span key={key}><i className="board-medal-swatch" data-medal={key} aria-hidden="true" />{label} {percent}%</span>
      ))}
    </span>
  );
}

export function BoardStatus({ status, reason }: { status: ResultStatus; reason: string | null }) {
  if (status === 'normal') return null;
  const label = resultStatusText(status, reason);
  return (
    <span className="board-status" title={reason || undefined}>
      {label}{reason && reason !== label ? <span className="sr-only">：{reason}</span> : null}
    </span>
  );
}
