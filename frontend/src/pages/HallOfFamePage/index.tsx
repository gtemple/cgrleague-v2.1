import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useHofStats, type HofDriver, type HofStats } from "../../hooks/useHofStats";
import { displayImage } from "../../utils/displayImage";
import { Loader } from "../../components/Loader";
import "./style.css";

const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);
const lastName = (name: string) => name.split(" ").slice(1).join(" ") || name;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const short = (d: HofDriver) => (d.human ? d.first_name : d.last_name);

function PosCell({ pos, live }: { pos?: number; live?: boolean }) {
  if (pos == null) return <span className="hof-pos hof-pos-none" />;
  const tier = pos === 1 && !live ? "gold" : pos <= 3 ? "podium" : pos <= 6 ? "mid" : pos <= 10 ? "low" : "out";
  return <span className={`hof-pos hof-pos-${tier}`} title={live ? "In progress" : undefined}>{pos}</span>;
}

function SeasonRow({ d, seasons, live }: { d: HofDriver; seasons: number[]; live: number | null }) {
  return (
    <span className="hof-seasonrow">
      {seasons.map((s) => <PosCell key={s} pos={d.season_positions[s]} live={s === live} />)}
    </span>
  );
}

function Hero({ data }: { data: HofStats }) {
  const s = data.summary;
  const kpis: [string | number, string, boolean?][] = [
    [s.seasons, "seasons"],
    [s.races, "races"],
    [s.drivers, "drivers"],
    [s.human_wins, `human wins · ${Math.round(pct(s.human_wins, s.wins))}%`, true],
    [s.human_titles, "human titles", true],
    [s.closest_title ?? "–", "pts closest title"],
  ];
  return (
    <header className="hof-hero">
      <div className="hof-wrap">
        <div className="hof-hero-top">
          <div>
            <div className="hof-eyebrow">Hall of Fame · all-time</div>
            <h1 className="hof-title">The numbers</h1>
          </div>
          <dl className="hof-kpis">
            {kpis.map(([v, l, red]) => (
              <div key={l} className="hof-kpi">
                <dd className={red ? "hof-red" : undefined}>{v}</dd>
                <dt>{l}</dt>
              </div>
            ))}
          </dl>
        </div>
        <ol className="hof-champs">
          {data.seasons.map((x) => (
            <li key={x.season_id} className="hof-champ">
              <span className="hof-champ-bar" style={{ background: x.team.color ?? "var(--cgr-text-on-dark-faint)" }} />
              <div className="hof-champ-body">
                <div className="hof-champ-head">
                  <Link to={`/seasons/${x.season_id}`}>S{x.season_id}</Link>
                  <span>{x.live ? "Leading" : "★"}</span>
                </div>
                <Link to={`/drivers/${x.champion.id}`} className="hof-champ-name">{lastName(x.champion.name)}</Link>
                <div className="hof-champ-meta">
                  {x.points} pts · +{x.margin}
                  {x.runner_up && <><br />2nd {lastName(x.runner_up.name)}</>}
                  {x.top_human && (
                    <><br /><span className={x.top_human.position <= 2 ? "hof-red" : undefined}>
                      {x.top_human.name.split(" ")[0]} · {ordinal(x.top_human.position)}
                    </span></>
                  )}
                </div>
                <div className="hof-champ-split" aria-label={`Humans won ${x.human_wins} of ${x.races}`}>
                  <span style={{ flex: x.human_wins }} className="hof-split-h" />
                  <span style={{ flex: x.races - x.human_wins }} className="hof-split-a" />
                </div>
                <div className="hof-champ-foot">humans {x.human_wins}/{x.races} wins</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}

function HumanCard({ d, data, seasonIds }: { d: HofDriver; data: HofStats; seasonIds: number[] }) {
  const finished = Object.entries(d.season_positions).filter(([s]) => Number(s) !== data.live_season);
  const best = finished.sort((a, b) => a[1] - b[1] || Number(a[0]) - Number(b[0]))[0];
  const circuit = data.tracks
    .map((t) => ({ t, n: t.wins[d.id] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.t.races - b.t.races)[0];
  const now = data.live_season != null ? d.season_positions[data.live_season] : undefined;
  const cells: [string, string | number][] = [
    ["Wins", d.wins], ["Win %", pct(d.wins, d.starts).toFixed(1)], ["Podiums", d.podiums], ["Pod %", pct(d.podiums, d.starts).toFixed(0)],
    ["Avg fin", d.avg_finish?.toFixed(1) ?? "–"], ["Median", d.median_finish ?? "–"], ["Top 5 %", pct(d.top5, d.starts).toFixed(0)], ["Pts/start", (d.points / d.starts).toFixed(1)],
    ["Poles¹", d.poles], ["FL", d.fastest_laps], ["DOTD", d.dotd], ["DNF", d.dnf],
  ];
  const notes = [
    best && `Best: ${ordinal(best[1])} in S${best[0]}`,
    circuit?.n ? `${circuit.t.code} ${circuit.n}/${circuit.t.races}` : null,
    now != null && `Now ${ordinal(now)} in S${data.live_season}`,
  ].filter(Boolean);
  return (
    <article className="hof-panel hof-human">
      <div className="hof-human-head">
        {d.profile_image && <img src={displayImage(d.profile_image, "driver")} alt="" loading="lazy" />}
        <div>
          <Link to={`/drivers/${d.id}`} className="hof-human-name">{d.name}</Link>
          <div className="hof-human-seasons"><span>S{seasonIds[0]}–S{seasonIds[seasonIds.length - 1]}</span><SeasonRow d={d} seasons={seasonIds} live={data.live_season} /></div>
        </div>
      </div>
      <dl className="hof-human-grid">
        {cells.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="hof-human-note">{notes.join(" · ")}</div>
    </article>
  );
}

type SortKey = "points" | "wins" | "winPct" | "podiums" | "podPct" | "top5Pct" | "avg" | "starts" | "poles" | "fl" | "dotd" | "dnf" | "pps" | "titles" | "seasons";
const COLS: [SortKey | null, string, string?][] = [
  [null, "#"], [null, "Driver"], ["seasons", "Seas"], ["starts", "Starts"], ["wins", "W"], ["winPct", "W%"], ["podiums", "Pod"], ["podPct", "Pod%"],
  ["top5Pct", "Top5%"], ["avg", "Avg", "Average finish, lower is better"], [null, "Med"], ["poles", "Poles¹"], ["fl", "FL"], ["dotd", "DOTD"], ["dnf", "DNF"],
  ["points", "Pts"], ["pps", "Pts/st"], ["titles", "Titles"],
];
const sortValue = (d: HofDriver, k: SortKey): number => ({
  points: d.points, wins: d.wins, winPct: pct(d.wins, d.starts), podiums: d.podiums, podPct: pct(d.podiums, d.starts),
  top5Pct: pct(d.top5, d.starts), avg: -(d.avg_finish ?? 99), starts: d.starts, poles: d.poles, fl: d.fastest_laps, dotd: d.dotd,
  dnf: d.dnf, pps: d.points / d.starts, titles: d.titles, seasons: d.seasons,
}[k]);

function AllTimeTable({ data, seasonIds }: { data: HofStats; seasonIds: number[] }) {
  const [sort, setSort] = useState<SortKey>("points");
  const [all, setAll] = useState(false);
  const rows = useMemo(
    () => data.drivers.filter((d) => all || d.starts >= data.rate_min_starts).sort((a, b) => sortValue(b, sort) - sortValue(a, sort)),
    [data, sort, all],
  );
  const maxWin = Math.max(...rows.map((d) => pct(d.wins, d.starts)), 1);
  const dash = (v: number) => v || <span className="hof-faint">·</span>;
  return (
    <div className="hof-panel hof-table-panel">
      <div className="hof-table-scroll">
        <table className="hof-table">
          <thead>
            <tr>
              {COLS.map(([k, label, title]) => (
                <th key={label} className={`${k === sort ? "is-sorted" : ""} ${label === "Driver" ? "is-left" : ""}`} title={title}>
                  {k ? <button type="button" onClick={() => setSort(k)}>{label}{k === sort ? " ↓" : ""}</button> : label}
                </th>
              ))}
              <th className="is-left">Finish by season</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d, i) => {
              const wr = pct(d.wins, d.starts);
              return (
                <tr key={d.id} className={d.human ? "is-human" : undefined}>
                  <td className="hof-muted">{String(i + 1).padStart(2, "0")}</td>
                  <td className="is-left hof-table-name"><Link to={`/drivers/${d.id}`}>{d.name}</Link>{d.human && <span className="hof-dot" title="Human driver" />}</td>
                  <td className="hof-muted">{d.seasons}</td>
                  <td className="hof-muted">{d.starts}</td>
                  <td className="is-strong">{dash(d.wins)}</td>
                  <td style={wr ? { background: `rgba(13,132,120,${(0.08 + (0.42 * wr) / maxWin).toFixed(2)})` } : undefined} className={wr ? undefined : "hof-faint"}>{wr.toFixed(1)}</td>
                  <td>{dash(d.podiums)}</td>
                  <td>{pct(d.podiums, d.starts).toFixed(0)}</td>
                  <td>{pct(d.top5, d.starts).toFixed(0)}</td>
                  <td>{d.avg_finish?.toFixed(2) ?? "–"}</td>
                  <td>{d.median_finish ?? "–"}</td>
                  <td>{dash(d.poles)}</td>
                  <td>{dash(d.fastest_laps)}</td>
                  <td>{dash(d.dotd)}</td>
                  <td>{dash(d.dnf)}</td>
                  <td className="is-strong">{d.points.toLocaleString()}</td>
                  <td>{(d.points / d.starts).toFixed(1)}</td>
                  <td className="hof-stars">{d.titles ? "★".repeat(d.titles) : <span className="hof-faint">·</span>}</td>
                  <td className="is-left"><SeasonRow d={d} seasons={seasonIds} live={data.live_season} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="hof-table-foot">
        <span className="hof-legend">
          <span><PosCell pos={1} />champion</span><span><PosCell pos={2} />podium</span><span><PosCell pos={5} />4–6</span>
          <span><PosCell pos={9} />7–10</span><span><PosCell pos={14} />11+</span><span>W% shaded by rate</span>
        </span>
        <button type="button" onClick={() => setAll(!all)}>
          {all ? `${data.rate_min_starts}+ starts only` : `All ${data.drivers.length} drivers →`}
        </button>
      </div>
    </div>
  );
}

function Distribution({ drivers }: { drivers: HofDriver[] }) {
  const share = (d: HofDriver, c: number) => c / Math.max(d.finish_hist.reduce((a, b) => a + b, 0), 1);
  const mx = Math.max(...drivers.flatMap((d) => d.finish_hist.map((c) => share(d, c))), 0.01);
  return (
    <section className="hof-panel hof-pad">
      <div className="hof-label-row"><span className="hof-label">Where they finish · share of races at each position</span><span className="hof-label">avg</span></div>
      {drivers.map((d) => (
        <div key={d.id} className="hof-dist-row">
          <span className={`hof-rowname ${d.human ? "hof-red" : ""}`}>{short(d)}</span>
          <span className="hof-dist-cells">
            {d.finish_hist.map((c, i) => (
              <span key={i} title={`P${i + 1}: ${c}`} className={d.human ? "is-human" : undefined} style={{ opacity: 0.06 + (0.94 * share(d, c)) / mx }} />
            ))}
          </span>
          <span className="hof-muted">{d.avg_finish?.toFixed(2)}</span>
        </div>
      ))}
      <div className="hof-dist-row hof-dist-axis">
        <span />
        <span className="hof-dist-cells">{Array.from({ length: 20 }, (_, i) => <span key={i}>{[1, 5, 10, 15, 20].includes(i + 1) ? i + 1 : ""}</span>)}</span>
        <span />
      </div>
    </section>
  );
}

function HeadToHead({ data, byId }: { data: HofStats; byId: Map<number, HofDriver> }) {
  const ids = data.h2h.drivers.filter((id) => byId.has(id));
  return (
    <section className="hof-panel hof-pad">
      <div className="hof-label">Head to head · % of shared races the row finished ahead</div>
      <div className="hof-table-scroll">
        <table className="hof-h2h">
          <thead>
            <tr><th />{ids.map((id) => <th key={id}><span>{short(byId.get(id)!)}</span></th>)}</tr>
          </thead>
          <tbody>
            {ids.map((a) => (
              <tr key={a}>
                <th className={byId.get(a)!.human ? "hof-red" : undefined}>{short(byId.get(a)!)}</th>
                {ids.map((b) => {
                  if (a === b) return <td key={b} className="is-self" />;
                  const [w, l] = data.h2h.results[`${a}-${b}`] ?? [0, 0];
                  const p = w + l ? (100 * w) / (w + l) : 50;
                  const bg = p >= 50 ? `rgba(13,132,120,${(((p - 50) / 50) * 0.85 + 0.05).toFixed(2)})` : `rgba(232,35,44,${(((50 - p) / 50) * 0.85 + 0.05).toFixed(2)})`;
                  return (
                    <td key={b} title={`${byId.get(a)!.name} ${w}–${l} ${byId.get(b)!.name}`} style={{ background: bg }} className={Math.abs(p - 50) > 30 ? "is-strong-bg" : undefined}>
                      {p.toFixed(0)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CircuitWins({ data, drivers }: { data: HofStats; drivers: HofDriver[] }) {
  return (
    <section className="hof-panel hof-pad">
      <div className="hof-label-row">
        <span className="hof-label">Wins by circuit · gold outline = most wins there</span>
        <Link to="/tracks" className="hof-link">All circuits →</Link>
      </div>
      <div className="hof-table-scroll">
        <table className="hof-circuits">
          <thead>
            <tr><th />{data.tracks.map((t) => <th key={t.id} title={t.name}>{t.code}</th>)}<th className="is-total">All</th></tr>
          </thead>
          <tbody>
            {drivers.map((d) => (
              <tr key={d.id}>
                <th className={d.human ? "hof-red" : undefined}>{short(d)}</th>
                {data.tracks.map((t) => {
                  const n = t.wins[d.id] ?? 0;
                  const top = n > 0 && n === Math.max(...Object.values(t.wins));
                  const a = (0.3 + (0.7 * n) / 4).toFixed(2);
                  return (
                    <td key={t.id}>
                      <span
                        className={`hof-cw${n ? "" : " is-empty"}${top ? " is-top" : ""}`}
                        style={n ? { background: d.human ? `rgba(232,35,44,${a})` : `rgba(22,20,15,${a})` } : undefined}
                      >{n || "·"}</span>
                    </td>
                  );
                })}
                <td className="is-total">{d.wins}</td>
              </tr>
            ))}
            <tr className="hof-circuits-races">
              <th>races</th>{data.tracks.map((t) => <td key={t.id}>{t.races}</td>)}<td />
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Records({ data }: { data: HofStats }) {
  return (
    <div className="hof-panel hof-records">
      {data.records.map((r) => (
        <div key={r.label} className="hof-record">
          <span className="hof-label">{r.label}</span>
          <span className="hof-record-value">{r.value}</span>
          <span className="hof-record-who">
            {r.holders.map((h, i) => (
              <span key={h.id}>{i > 0 && ", "}<Link to={`/drivers/${h.id}`} className={h.human ? "hof-red" : undefined}>{r.holders.length > 1 ? lastName(h.name) : h.name}</Link></span>
            ))}
            {r.detail && <span className="hof-muted"> {r.detail}</span>}
            {r.next && <span className="hof-muted"> · next {r.next}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

export function HallOfFamePage() {
  const { data, isLoading } = useHofStats();

  const view = useMemo(() => {
    if (!data) return null;
    const byId = new Map(data.drivers.map((d) => [d.id, d]));
    const seasonIds = data.seasons.map((s) => s.season_id);
    const regulars = data.drivers.filter((d) => d.starts >= data.rate_min_starts);
    const humans = regulars.filter((d) => d.human);
    const keyDrivers = data.h2h.drivers.map((id) => byId.get(id)!).filter(Boolean);
    const distDrivers = [...keyDrivers, ...regulars.filter((d) => !keyDrivers.includes(d)).slice(0, 3)];
    const circuitDrivers = keyDrivers.filter((d) => d.wins > 0);
    return { byId, seasonIds, humans, distDrivers, circuitDrivers };
  }, [data]);

  return (
    <div className="hof-page">
      {isLoading && <Loader full />}
      {data && view && (
        <>
          <Hero data={data} />
          <main className="hof-wrap hof-main">
            <h2 className="hof-h2">The humans <small>Stat sheets · S{view.seasonIds[0]}→S{view.seasonIds.at(-1)} = championship finish each season</small></h2>
            <div className="hof-humans">
              {view.humans.map((d) => <HumanCard key={d.id} d={d} data={data} seasonIds={view.seasonIds} />)}
            </div>

            <h2 className="hof-h2">All-time table <small>click a column to sort</small></h2>
            <AllTimeTable data={data} seasonIds={view.seasonIds} />

            <div className="hof-two">
              <Distribution drivers={view.distDrivers} />
              <HeadToHead data={data} byId={view.byId} />
            </div>
            <CircuitWins data={data} drivers={view.circuitDrivers} />

            <h2 className="hof-h2">Records <small>with the next best</small></h2>
            <Records data={data} />

            <p className="hof-footnote">
              ¹ Poles tracked from Season {data.pole_first_season ?? "3"}. Rates and records count drivers with {data.rate_min_starts}+ starts.
              Cleanest driver and most overtakes were only recorded in Season 7, so they are not career records.
              {data.live_season && ` Season ${data.live_season} is in progress and counts toward no titles.`}
            </p>
          </main>
        </>
      )}
    </div>
  );
}
