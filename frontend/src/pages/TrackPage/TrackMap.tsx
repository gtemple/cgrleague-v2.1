import { useLayoutEffect, useRef, useState } from "react";
import { MAPS, type Share } from "./trackOwnership";

const GAP = 0.5; // percent of the lap left dark between stretches

export function TrackMap({ mapKey, shares, place }: { mapKey: string; shares: Share[]; place: string }) {
  const map = MAPS[mapKey];
  const ref = useRef<SVGPathElement>(null);
  const [dots, setDots] = useState<{ x: number; y: number }[]>([]);

  useLayoutEffect(() => {
    const path = ref.current;
    if (!path) return;
    const len = path.getTotalLength();
    setDots(shares.map((s) => path.getPointAtLength(((s.start + s.pct / 2) / 100) * len)));
  }, [shares, mapKey]);

  if (!map) return null;
  const total = shares.reduce((s, x) => s + x.points, 0);
  const label = `Circuit map of ${place}, split by each driver's share of the ${total} points scored here`;

  return (
    <section className="tp-map">
      <div className="tp-map-head">
        <span>Who owns {place} · share of every point scored here</span>
        <span className="tp-map-credit">Map: Wikimedia Commons, CC0</span>
      </div>
      <figure className="tp-map-figure">
        <svg viewBox={map.viewBox} role="img" aria-label={label}>
          <g fill="none" strokeLinejoin="round">
            <path ref={ref} stroke="var(--cgr-ink-alt)" strokeWidth={34} d={map.d} />
            {shares.map((s) => (
              <path
                key={s.name}
                pathLength={100}
                stroke={s.color}
                strokeWidth={12}
                strokeDasharray={`${Math.max(s.pct - GAP, 0.1)} 100`}
                strokeDashoffset={-s.start}
                d={map.d}
              />
            ))}
          </g>
          {dots.map((p, i) => (
            <g key={shares[i]?.name ?? i} aria-hidden="true">
              <circle cx={p.x} cy={p.y} r={15} fill="var(--cgr-ink)" stroke={shares[i]?.color} strokeWidth={3} />
              <text x={p.x} y={p.y + 5} textAnchor="middle" className="tp-map-dot">{i + 1}</text>
            </g>
          ))}
        </svg>
      </figure>
      <ol className="tp-map-legend">
        {shares.map((s, i) => (
          <li key={s.name}>
            <span className="tp-map-key" style={{ background: s.color }}>{i + 1}</span>
            <span>
              <span className="tp-map-name">{s.name}</span>
              <span className="tp-map-sub">{s.points} pts · {s.pct.toFixed(1)}%</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
