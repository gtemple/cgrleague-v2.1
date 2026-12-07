import type { TrackDriverRow } from "../../hooks/useTrackStats";
// Outlines from Wikimedia Commons' "F1 circuits 2014-2018" set (CC0), flattened and cropped per track.
import maps from "../../data/trackMaps.json";

export const MAPS = maps as Record<string, { viewBox: string; d: string }>;
const COLORS = ["#4f8df5", "#f5b21a", "#a58bff", "#2fbf8a", "#ff7a45"];
const OTHERS = "#8a8579";

export type Share = { id: number | null; name: string; points: number; pct: number; color: string; start: number };

/** Top five scorers here plus everyone else, each as a stretch of the lap sized by share of all points scored. */
export function ownership(rows: TrackDriverRow[]): Share[] {
  const sorted = [...rows].filter((r) => r.total_points > 0).sort((a, b) => b.total_points - a.total_points);
  const total = sorted.reduce((s, r) => s + r.total_points, 0);
  if (!total) return [];
  const top = sorted.slice(0, COLORS.length);
  const rest = sorted.slice(COLORS.length);
  const shares: Omit<Share, "pct" | "start">[] = top.map((r, i) => ({ id: r.driver.id, name: r.driver.display_name, points: r.total_points, color: COLORS[i] }));
  if (rest.length) {
    shares.push({ id: null, name: `${rest.length} other${rest.length > 1 ? "s" : ""}`, points: rest.reduce((s, r) => s + r.total_points, 0), color: OTHERS });
  }
  let start = 0;
  return shares.map((s) => {
    const pct = (s.points / total) * 100;
    const out = { ...s, pct, start };
    start += pct;
    return out;
  });
}

export const hasTrackMap = (key?: string | null) => !!key && key in MAPS;

