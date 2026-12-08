import { useApiQuery } from "./useApiQuery";

type Ref = { id: number; name: string };

export type HofSeason = {
  season_id: number;
  live: boolean;
  champion: Ref;
  team: { name: string | null; color: string | null };
  points: number;
  margin: number;
  runner_up: Ref | null;
  top_human: (Ref & { position: number }) | null;
  races: number;
  human_wins: number;
};

export type HofDriver = {
  id: number;
  name: string;
  first_name: string;
  last_name: string;
  profile_image: string | null;
  human: boolean;
  seasons: number;
  starts: number;
  wins: number;
  podiums: number;
  top5: number;
  avg_finish: number | null;
  median_finish: number | null;
  poles: number;
  fastest_laps: number;
  dotd: number;
  dnf: number;
  points: number;
  titles: number;
  season_positions: Record<string, number>;
  finish_hist: number[];
};

export type HofRecord = {
  label: string;
  value: string;
  holders: (Ref & { human: boolean })[];
  detail: string;
  next: string;
};

export type HofTrack = { id: number; name: string; code: string; races: number; wins: Record<string, number> };

export type HofStats = {
  live_season: number | null;
  rate_min_starts: number;
  pole_first_season: number | null;
  summary: {
    seasons: number;
    races: number;
    drivers: number;
    wins: number;
    human_wins: number;
    human_titles: number;
    closest_title: number | null;
  };
  seasons: HofSeason[];
  drivers: HofDriver[];
  h2h: { drivers: number[]; results: Record<string, [number, number]> };
  tracks: HofTrack[];
  records: HofRecord[];
};

export function useHofStats() {
  return useApiQuery<HofStats>("/api/hall-of-fame/stats/");
}
