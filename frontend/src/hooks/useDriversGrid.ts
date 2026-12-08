import { useApiQuery } from "./useApiQuery";

export type FormResult = number | "DNF";

export interface GridTeam {
  id: number;
  display_name: string;
  logo_image: string | null;
  color: string | null;
}

export interface GridDriver {
  id: number;
  first_name: string;
  last_name: string;
  profile_image: string | null;
  human: boolean;
  reserve: boolean;
  position: number | null;
  points: number;
  wins: number;
  best: number | null;
  form: FormResult[];
  career: { seasons: number; starts: number; wins: number; podiums: number; titles: number };
  team?: GridTeam;
}

export interface GridLineup {
  team: GridTeam;
  drivers: GridDriver[];
  h2h: [number, number] | null;
}

export interface Alumnus {
  id: number;
  first_name: string;
  last_name: string;
  human: boolean;
  first: number;
  last: number;
  starts: number;
  wins: number;
  points: number;
  titles: number;
  best: number;
}

export interface DriversGridData {
  season_id: number | null;
  live: boolean;
  round: number | null;
  humans: GridDriver[];
  teams: GridLineup[];
  alumni: Alumnus[];
}

export function useDriversGrid() {
  return useApiQuery<DriversGridData>("/api/drivers/grid/");
}
