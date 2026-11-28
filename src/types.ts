export interface Contestant {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContestType {
  id: number;
  name: string;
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
}

export interface RankingEntry {
  rank: number | null;
  contestantId: number;
  name: string;
  originName: string;
  solved: number;
}

export interface ContestantContestEntry {
  contestId: number;
  contestName: string;
  typeName: string | null;
  contestantName: string;
  alias: string | null;
  solved: number;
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
}

export interface ContestTypeInput {
  name: string;
}

export interface ContestInput {
  name: string;
  typeId: number | null;
  participants: ContestParticipantInput[];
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