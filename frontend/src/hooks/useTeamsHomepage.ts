import { useApiQuery } from "./useApiQuery";

export interface TeamLite {
  id: number;
  name: string;
  display_name: string;
  logo_image: string | null;
  color: string;
}

export interface TeamSeatDriver {
  id: number;
  name: string;
  first_name: string;
  last_name: string;
  human: boolean;
  points: number;
}

export interface TeamsSeason {
  season_id: number;
  live: boolean;
  champion: TeamLite;
  points: number;
  margin: number;
  runner_up: TeamLite | null;
  wins: number;
}

export interface CurrentTeam extends TeamLite {
  position: number;
  points: number;
  gap: number;
  wins: number;
  podiums: number;
  drivers: TeamSeatDriver[];
}

export interface TeamTotals extends TeamLite {
  seasons: number;
  races: number;
  titles: number;
  wins: number;
  podiums: number;
  poles: number;
  points: number;
  human_wins: number;
  drivers: number;
  season_positions: Record<string, number>;
  seats: Record<string, TeamSeatDriver[]>;
}

export interface TeamRecord {
  label: string;
  value: string;
  team: TeamLite;
  detail: string;
  next: string;
}

export interface TeamsHomepageData {
  live_season: number | null;
  live_races: { played: number; total: number } | null;
  seasons: TeamsSeason[];
  current: CurrentTeam[];
  teams: TeamTotals[];
  records: TeamRecord[];
}

export function useTeamsHomepage() {
  return useApiQuery<TeamsHomepageData>("/api/teams/homepage/");
}
