import { useApiQuery } from "./useApiQuery";

export type LogRace = {
  round: number;
  sprint: boolean;
  track: string;
  finish: number | null;
  status: string | null; // null = not raced yet
  pole: boolean;
  fastest_lap: boolean;
};

export type LogSeason = {
  season_id: number;
  live: boolean;
  position: number | null;
  team: { id: number; display_name: string; logo_image: string | null; color: string | null };
  races: LogRace[];
};

export type DriverLog = {
  driver_id: number;
  titles: number;
  pole_first_season: number | null;
  seasons: LogSeason[];
};

export function useDriverLog(driverId?: string) {
  return useApiQuery<DriverLog>(driverId ? `/api/drivers/${driverId}/log/` : "", { enabled: !!driverId });
}
