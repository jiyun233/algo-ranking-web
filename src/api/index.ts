import { apiBaseUrl, buildQuery, clientId, http } from './http';
import type {
  AdjustmentInput,
  AdjustmentUpdateInput,
  BulkResultItemInput,
  Contest,
  ContestCreateResult,
  ContestDetail,
  ContestInput,
  ContestResult,
  ContestType,
  ContestTypeInput,
  Contestant,
  ContestantContestEntry,
  ContestantInput,
  ContestantScoreSummary,
  DashboardStats,
  ImportReport,
  Paginated,
  RankingEntry,
  ResultInput,
  ResultStatusInput,
  ResultUpdateInput,
  ScoreAdjustment,
  ScoreChangeKind,
  ScoreChangeLog,
  SetTotalInput,
} from '../types';

export const contestantApi = {
  list: (params: { search?: string; page?: number; pageSize?: number }) =>
    http.get<Paginated<Contestant>>(`/contestants${buildQuery(params)}`),
  listAll: () => http.get<{ items: Contestant[] }>('/contestants/all'),
  create: (input: ContestantInput) => http.post<Contestant>('/contestants', input),
  createMany: (names: string[]) =>
    http.post<{ created: number; items: Contestant[] }>('/contestants/batch', { names }),
  update: (id: number, input: ContestantInput) => http.put<Contestant>(`/contestants/${id}`, input),
  remove: (id: number) => http.delete<void>(`/contestants/${id}`),
};

export const contestTypeApi = {
  list: () => http.get<{ items: ContestType[] }>('/contest-types'),
  create: (input: ContestTypeInput) => http.post<ContestType>('/contest-types', input),
  update: (id: number, input: ContestTypeInput) =>
    http.put<ContestType>(`/contest-types/${id}`, input),
  remove: (id: number) => http.delete<void>(`/contest-types/${id}`),
};

export const contestApi = {
  list: (params: { search?: string; typeId?: number; page?: number; pageSize?: number }) =>
    http.get<Paginated<Contest>>(`/contests${buildQuery(params)}`),
  listAll: () => http.get<{ items: Contest[] }>('/contests/all'),
  create: (input: ContestInput) => http.post<ContestCreateResult>('/contests', input),
  update: (id: number, input: ContestInput) => http.put<Contest>(`/contests/${id}`, input),
  updateScoreMultiplier: (id: number, scoreMultiplier: number) =>
    http.put<Contest>(`/contests/${id}/score-multiplier`, { scoreMultiplier }),
  remove: (id: number) => http.delete<void>(`/contests/${id}`),
  sync: (id: number) => http.post<ImportReport>(`/contests/${id}/sync`, {}),
  enrich: (id: number) => http.post<{ started: boolean }>(`/contests/${id}/enrich`, {}),
  detail: (id: number) => http.get<ContestDetail>(`/contests/${id}/detail`),
  saveProblems: (id: number, labels: string[]) =>
    http.put<ContestDetail>(`/contests/${id}/problems`, { labels }),
  saveProblemResult: (
    contestId: number,
    resultId: number,
    items: { label: string; solved: boolean; attempts: number; timeSeconds?: number | null }[],
  ) => http.put<ContestDetail>(`/contests/${contestId}/results/${resultId}/problems`, { items }),
  results: (contestId: number) =>
    http.get<{ items: ContestResult[] }>(`/contests/${contestId}/results`),
  saveResult: (contestId: number, input: ResultInput) =>
    http.post<ContestResult>(`/contests/${contestId}/results`, input),
  updateResult: (contestId: number, resultId: number, input: ResultUpdateInput) =>
    http.put<ContestResult>(`/contests/${contestId}/results/${resultId}`, input),
  updateResultStatus: (contestId: number, resultId: number, input: ResultStatusInput) =>
    http.put<ContestResult>(`/contests/${contestId}/results/${resultId}/status`, input),
  bulkUpdateResults: (contestId: number, items: BulkResultItemInput[]) =>
    http.put<{ items: ContestResult[] }>(`/contests/${contestId}/results/bulk`, { items }),
  removeResult: (contestId: number, resultId: number) =>
    http.delete<void>(`/contests/${contestId}/results/${resultId}`),
};

export const adjustmentApi = {
  list: (contestantId?: number) =>
    http.get<{ items: ScoreAdjustment[] }>(
      `/adjustments${buildQuery(contestantId === undefined ? {} : { contestantId })}`,
    ),
  score: (contestantId: number) =>
    http.get<ContestantScoreSummary>(`/adjustments/contestant/${contestantId}/score`),
  create: (input: AdjustmentInput) => http.post<ScoreAdjustment>('/adjustments', input),
  setTotal: (input: SetTotalInput) =>
    http.post<{ adjustment: ScoreAdjustment; previousTotal: number; total: number }>(
      '/adjustments/set-total',
      input,
    ),
  update: (id: number, input: AdjustmentUpdateInput) =>
    http.put<ScoreAdjustment>(`/adjustments/${id}`, input),
  remove: (id: number) => http.delete<void>(`/adjustments/${id}`),
};

export const changeLogApi = {
  list: (params: { search?: string; kind?: ScoreChangeKind; limit?: number } = {}) =>
    http.get<{ items: ScoreChangeLog[] }>(`/change-logs${buildQuery(params)}`),
};

export const integrationApi = {
  preview: (platform: 'codeforces' | 'atcoder' | 'nowcoder', contestId: string) =>
    http.get<ImportReport>(
      `/integrations/${platform}/preview${buildQuery({ contestId })}`,
    ),
};

export const rankingApi = {
  overall: (params?: { typeId?: number | 'none' }) =>
    http.get<{ items: RankingEntry[] }>(`/rankings/overall${buildQuery(params ?? {})}`),
  byContest: async (contestId: number) => {
    const board = await http.get<{ contest: Contest; items: RankingEntry[] }>(`/rankings/contests/${contestId}`);
    // 独立部署的旧 API 把不计分选手放在末尾，也不返回 externalRank。只有这种榜单需要借用逐题榜的原序。
    if (!board.items.some((entry) => !entry.counted && entry.externalRank === undefined)) return board;
    const { rows } = await contestApi.detail(contestId);
    const remaining = new Map(board.items.map((entry) => [entry.contestantId, entry]));
    const ordered: RankingEntry[] = [];
    for (const { contestantId, externalRank } of rows) {
      const entry = remaining.get(contestantId);
      if (entry) {
        ordered.push({ ...entry, externalRank });
        remaining.delete(contestantId);
      }
    }
    return { ...board, items: [...ordered, ...remaining.values()] };
  },
  contestantContests: (contestantId: number) =>
    http.get<{ contestantName: string; items: ContestantContestEntry[] }>(
      `/rankings/contestants/${contestantId}`,
    ),
};

export const statsApi = {
  get: () => http.get<DashboardStats>('/stats'),
};

export const authApi = {
  login: (password: string) =>
    http.post<{ ok: boolean; expiresAt: string }>('/auth/admin', { password }),
  me: () => http.get<{ ok: boolean }>('/auth/me'),
  logout: () => http.post<void>('/auth/logout', {}),
};

export interface DataChangeEvent {
  path: string;
  method: string;
  clientId: string | null;
  at: string;
}

export const liveApi = {
  clientId,
  subscribe: (onChange: (event: DataChangeEvent) => void) => {
    const source = new EventSource(`${apiBaseUrl}/events`);
    source.addEventListener('data-change', (event) => {
      const payload = JSON.parse((event as MessageEvent<string>).data) as DataChangeEvent;
      if (payload.clientId === clientId) return;
      onChange(payload);
    });
    return () => source.close();
  },
};
