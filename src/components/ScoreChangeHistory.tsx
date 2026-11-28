import { History, Loader2, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ScoreChangeKind, ScoreChangeLog } from '../types';
import { formatDateTime } from '../utils/format';

const labels: Record<ScoreChangeKind, string> = { contest: '比赛改分', adjustment: '积分调整', total: '设置总分' };
type Kind = 'all' | ScoreChangeKind;

export function ScoreChangeHistory({ logs, loading, query, kind, onQuery, onKind, onRefresh }: {
  logs: ScoreChangeLog[]; loading: boolean; query: string; kind: Kind;
  onQuery: (value: string) => void; onKind: (value: Kind) => void; onRefresh: () => void;
}) {
  return (
    <section className="board-panel history-panel" aria-labelledby="history-title">
      <header className="history-tools">
        <h2 id="history-title"><History size={17} aria-hidden="true" />分数变动记录</h2>
        <div className="history-controls">
          <div className="board-search">
            <Search size={15} aria-hidden="true" />
            <Input type="search" aria-label="搜索分数变动记录" placeholder="搜索选手 / 比赛 / 标签" value={query} onChange={(event) => onQuery(event.target.value)} />
          </div>
          <Select value={kind} onValueChange={(value) => onKind(value as Kind)}>
            <SelectTrigger className="board-field" aria-label="变动类型"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              {Object.entries(labels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" size="icon" className="board-icon-button" disabled={loading} onClick={onRefresh} aria-label="刷新变动记录" title="刷新变动记录">
            <RefreshCw className={loading ? 'animate-spin' : undefined} size={15} />
          </Button>
        </div>
      </header>
      <div className="history-scroll" tabIndex={0} role="region" aria-label="分数变动记录表，可横向滚动">
        <table className="history-table" data-empty={logs.length === 0}>
          <thead><tr>{['时间', '选手', '类型', '变动', '标签', '理由'].map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={6} className="board-empty">
                {loading ? <span><Loader2 className="animate-spin" size={16} />正在加载变动记录…</span> : (query.trim() || kind !== 'all') ? '没有符合条件的变动记录。' : '暂无分数变动记录。'}
              </td></tr>
            ) : logs.map((log) => (
              <tr key={log.id}>
                <td className="log-time">{formatDateTime(log.createdAt)}</td>
                <td className="log-name">{log.contestantName}</td>
                <td><span className="log-kind">{labels[log.kind]}</span></td>
                <td>
                  <div className="log-target">{log.kind === 'contest' ? (log.contestName ?? '该场比赛') : '总分'}</div>
                  <div className="log-change"><span>{log.oldPoints} → {log.newPoints}</span><strong data-trend={Math.sign(log.delta)}>{log.delta > 0 ? '+' : ''}{log.delta}</strong></div>
                </td>
                <td>{log.tag ?? '—'}</td><td>{log.reason ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
