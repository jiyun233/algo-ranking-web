export type ContestPlatform = 'manual' | 'codeforces';
export type ResultSource = 'manual' | 'import';

export interface Contestant {
  id: number;
  name: string;
  cfHandle: string | null;
  atcoderHandle: string | null;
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
  acCount: number;
  penalty: number;
  externalRank: number | null;
  source: ResultSource;
}

export interface RankingEntry {
  rank: number | null;
  contestantId: number;
  name: string;
  originName: string;
  solved: number;
  acCount: number;
  penalty: number;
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
}

export interface ContestTypeInput {
  name: string;
}

export interface ContestInput {
  name?: string;
  typeId: number | null;
  platform?: ContestPlatform;
  externalId?: string | null;
  participants?: ContestParticipantInput[];
}

export type ImportMatchReason =
  | 'ok'
  | 'unranked'
  | 'not_found'
  | 'no_submission'
  | 'invalid_handle';

export interface ImportMatchEntry {
  contestantId: number;
  name: string;
  handle: string;
  cfHandle: string | null;
  participantType: string | null;
  rank: number | null;
  acCount: number;
  penalty: number;
  valid: boolean;
  reason: ImportMatchReason;
}

export interface CodeforcesImportReport {
  contestId: number;
  contestName: string;
  officialCount: number;
  matchedCount: number;
  scoredCount: number;
  entries: ImportMatchEntry[];
}

export interface ContestCreateResult {
  contest: Contest;
  report: CodeforcesImportReport | null;
}

export interface ResultInput {
  contestantId: number;
  alias?: string | null;
  solved: number;
}

export interface ResultUpdateInput {
  solved: number;
  alias?: string | null;
}

export interface BulkResultItemInput {
  resultId: number;
  solved: number;
  alias?: string | null;
}
