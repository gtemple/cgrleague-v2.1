// src/hooks/useDriverDetail.ts
import { useApiQuery } from "./useApiQuery";

export type DriverDNATrait = {
  key: string;
  label: string;
  value: number; // 0-100 percentile vs the grid
};

export type DriverDNA = {
  traits: DriverDNATrait[];
  archetype: string;
};

export type DriverDetail = {
  driver: {
    id: number;
    first_name: string;
    last_name: string;
    display_name: string;
    profile_image: string | null;
    country_of_representation: string | null;
    bio: string | null;
    is_human: boolean;
  };
  totals: {
    seasons_played: number;
    points: number;
    points_breakdown: { base: number; fastest_lap_bonus: number };
    laps: number;
    wins: number;
    podiums: number;
    dnfs: number;
    fastest_laps: number;
    poles: number;
    dotds: number;
    cleanest_awards: number;
    most_overtakes_awards: number;
    races_completed: number;
    races: number;
    avg_finish: number | null;
    ppr: number | null;
    avg_positions_gained: number | null;
    finish_rate: number | null;
    pole_to_win_rate: number | null;
  };
  dna: DriverDNA | null;
};

export function useDriverDetail(driverId?: string) {
  return useApiQuery<DriverDetail>(
    driverId ? `/api/drivers/${driverId}/` : "",
    { enabled: !!driverId }
  );
}
