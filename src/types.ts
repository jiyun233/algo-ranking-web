export type ContestPlatform = 'manual' | 'codeforces' | 'atcoder' | 'nowcoder';
export type ResultSource = 'manual' | 'import';

/** 选手在某场比赛中的状态 */
export type ResultStatus = 'normal' | 'cheating' | 'violation' | 'absent' | 'withdrawn' | 'other';

export interface Contestant {
  id: number;
  name: string;
  cfHandle: string | null;
  atcoderHandle: string | null;
  nowcoderHandle: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContestType {
  id: number;
  name: string;
  platform: ContestPlatform;
  contestCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContestParticipant {
  contestantId: number;
  alias: string | null;
}

export interface Contest {
  id: number;
  name: string;
  typeId: number | null;
  typeName: string | null;
  platform: ContestPlatform;
  externalId: string | null;
  lastSyncedAt: string | null;
  /** 本场加分倍率：基础分（参赛人数 - 名次序号）× 倍率 */
  scoreMultiplier: number;
  /** 平台赛制标识，例如牛客的 ICPC / WEEKLY / OI / IOI */
  rankType: string | null;
  /** 是否按总分排名（牛客 OI / IOI / 周赛） */
  scoreBased: boolean;
  contestantIds: number[];
  participants: ContestParticipant[];
  participantCount: number;
  scoredCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContestParticipantInput {
  contestantId: number;
  alias: string | null;
}

export interface ContestResult {
  id: number;
  contestId: number;
  contestantId: number;
  contestantName: string;
  alias: string | null;
  displayName: string;
  solved: number;
  /** 手动录入比赛的基础分（最终分 = 基础分 × 倍率）；导入比赛为 null */
  baseScore: number | null;
  acCount: number;
  penalty: number;
  /** 平台总分，按总分赛制（牛客 OI / IOI / 周赛）才有值 */
  totalScore: number | null;
  externalRank: number | null;
  source: ResultSource;
  status: ResultStatus;
  statusReason: string | null;
  counted: boolean;
  scoreTag: string | null;
  scoreReason: string | null;
}

export interface RankingEntry {
  /** 仅单场有官方名次时可用；不受计分标记影响。 */
  externalRank?: number | null;
  rank: number | null;
  contestantId: number;
  name: string;
  originName: string;
  solved: number;
  acCount: number;
  penalty: number;
  /** 手动积分调整合计（总榜才有值） */
  adjustment: number;
  counted: boolean;
  status: ResultStatus;
  statusReason: string | null;
}

export interface ContestantContestEntry {
  contestId: number;
  contestName: string;
  typeName: string | null;
  contestantName: string;
  alias: string | null;
  solved: number;
  acCount: number;
  penalty: number;
  counted: boolean;
  status: ResultStatus;
  statusReason: string | null;
}

export interface RecentContest {
  id: number;
  name: string;
  typeName: string | null;
  participantCount: number;
  createdAt: string;
}

export interface DashboardStats {
  contestants: number;
  contests: number;
  contestTypes: number;
  results: number;
  recentContests: RecentContest[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ContestantInput {
  name: string;
  cfHandle?: string | null;
  atcoderHandle?: string | null;
  nowcoderHandle?: string | null;
}

export interface ContestTypeInput {
  name: string;
}

export interface ContestInput {
  name?: string;
  typeId: number | null;
  platform?: ContestPlatform;
  externalId?: string | null;
  scoreMultiplier?: number;
  participants?: ContestParticipantInput[];
}

export type ImportMatchReason =
  | 'ok'
  | 'unranked'
  | 'not_found'
  | 'no_submission'
  | 'invalid_handle';

export interface ImportProblemResult {
  label: string;
  solved: boolean;
  attempts: number;
  timeSeconds: number | null;
}

export interface ImportMatchEntry {
  contestantId: number;
  name: string;
  handle: string;
  platformHandle: string | null;
  participantType: string | null;
  rank: number | null;
  acCount: number;
  penalty: number;
  /** 平台总分，按总分赛制（牛客 OI / IOI / 周赛）才有值 */
  score: number | null;
  valid: boolean;
  reason: ImportMatchReason;
  problems: ImportProblemResult[];
}

export interface ImportReport {
  platform: ContestPlatform;
  externalId: string;
  contestName: string;
  /** 平台赛制标识，例如牛客的 ICPC / WEEKLY / OI / IOI */
  rankType: string | null;
  /** 是否按总分排名 */
  scoreBased: boolean;
  officialCount: number | null;
  matchedCount: number;
  scoredCount: number;
  entries: ImportMatchEntry[];
}

export interface ContestDetailProblem {
  label: string;
  name: string | null;
  maxPoints: number | null;
  sortOrder: number;
}

export interface ContestDetailCell {
  label: string;
  solved: boolean;
  attempts: number;
  timeSeconds: number | null;
}

export interface ContestDetailRow {
  resultId: number;
  contestantId: number;
  name: string;
  /** 本榜正式名次。旧接口可能缺省；不计分选手不占正式名次。 */
  rank?: number | null;
  acCount: number;
  penalty: number;
  /** 平台总分，按总分赛制（牛客 OI / IOI / 周赛）才有值 */
  totalScore: number | null;
  solved: number;
  externalRank: number | null;
  source: ResultSource;
  status: ResultStatus;
  statusReason: string | null;
  counted: boolean;
  cells: ContestDetailCell[];
}

export interface ContestDetail {
  contest: Contest;
  problems: ContestDetailProblem[];
  rows: ContestDetailRow[];
}

export interface ContestCreateResult {
  contest: Contest;
  report: ImportReport | null;
}

export interface ResultInput {
  contestantId: number;
  alias?: string | null;
  solved: number;
}

export interface ResultUpdateInput {
  solved: number;
  alias?: string | null;
  scoreTag?: string | null;
  scoreReason?: string | null;
}

export interface ResultStatusInput {
  status: ResultStatus;
  statusReason?: string | null;
  counted: boolean;
}

export interface BulkResultItemInput {
  resultId: number;
  solved: number;
  alias?: string | null;
  scoreTag?: string | null;
  scoreReason?: string | null;
}

/** 选手维度的手动积分调整 */
export interface ScoreAdjustment {
  id: number;
  contestantId: number;
  contestantName: string;
  points: number;
  tag: string;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdjustmentInput {
  contestantId: number;
  points: number;
  tag: string;
  reason: string;
}

export interface AdjustmentUpdateInput {
  points: number;
  tag: string;
  reason: string;
}

/** 直接设置选手当前总分 */
export interface SetTotalInput {
  contestantId: number;
  points: number;
  tag: string;
  reason: string;
}

export interface ContestantScoreSummary {
  contestantId: number;
  contestantName: string;
  contestPoints: number;
  adjustment: number;
  total: number;
}

export type ScoreChangeKind = 'contest' | 'adjustment' | 'total';

/** 分数变动历史 */
export interface ScoreChangeLog {
  id: number;
  contestantId: number;
  contestantName: string;
  contestId: number | null;
  contestName: string | null;
  kind: ScoreChangeKind;
  oldPoints: number;
  newPoints: number;
  delta: number;
  tag: string | null;
  reason: string | null;
  createdAt: string;
}
