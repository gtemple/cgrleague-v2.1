import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  useTeamsHomepage,
  type TeamLite,
  type TeamSeatDriver,
  type TeamTotals,
  type TeamsHomepageData,
} from "../../hooks/useTeamsHomepage";
import { displayImage } from "../../utils/displayImage";
import { Loader } from "../../components/Loader";
import "./style.css";

const driverLabel = (d: TeamSeatDriver) => (d.human ? d.first_name : d.last_name);

function Logo({ team, size = 26, dark = false }: { team: TeamLite; size?: number; dark?: boolean }) {
  return (
    <span className={`tix-logo${dark ? " is-dark" : ""}`} style={{ width: size, height: size }}>
      {team.logo_image && <img src={displayImage(team.logo_image, "team")} alt="" loading="lazy" />}
    </span>
  );
}

function PosCell({ pos, live }: { pos?: number; live?: boolean }) {
  if (pos == null) return <span className="tix-pos tix-pos-none" />;
  const tier = pos === 1 && !live ? "gold" : pos <= 3 ? "top" : pos <= 5 ? "mid" : pos <= 8 ? "low" : "out";
  return <span className={`tix-pos tix-pos-${tier}`} title={live ? "In progress" : undefined}>{pos}</span>;
}

function Drivers({ drivers }: { drivers: TeamSeatDriver[] }) {
  return (
    <span className="tix-drivers">
      {drivers.map((d) => (
        <Link key={d.id} to={`/drivers/${d.id}`} className={d.human ? "is-human" : undefined}>{driverLabel(d)}</Link>
      ))}
    </span>
  );
}

function Hero({ data }: { data: TeamsHomepageData }) {
  const top = data.teams[0];
  const kpis: [number | string, string, boolean?][] = [
    [data.teams.length, "teams"],
    [data.seasons.length, "seasons"],
    ...(top?.titles ? [[top.titles, `${top.display_name} titles`] as [number, string]] : []),
    [data.teams.filter((t) => t.wins > 0).length, "teams have won"],
    [data.teams.filter((t) => t.human_wins > 0).length, "cars humans won in", true],
  ];
  return (
    <header className="tix-hero">
      <div className="tix-wrap">
        <div className="tix-hero-top">
          <div>
            <div className="tix-eyebrow">Teams · constructors</div>
            <h1 className="tix-title">The constructors</h1>
          </div>
          <dl className="tix-kpis">
            {kpis.map(([v, l, red]) => (
              <div key={l} className="tix-kpi"><dd className={red ? "tix-red" : undefined}>{v}</dd><dt>{l}</dt></div>
            ))}
          </dl>
        </div>
        <ol className="tix-champs">
          {data.seasons.map((s) => (
            <li key={s.season_id} className="tix-champ">
              <span className="tix-champ-bar" style={{ background: s.champion.color || undefined }} />
              <div className="tix-champ-body">
                <div className="tix-champ-head">
                  <Link to={`/seasons/${s.season_id}`}>S{s.season_id}</Link>
                  <span>{s.live ? "Leading" : "★"}</span>
                </div>
                <Link to={`/teams/${s.champion.id}`} className="tix-champ-name">
                  <Logo team={s.champion} size={24} dark />
                  <span>{s.champion.display_name}</span>
                </Link>
                <div className="tix-champ-meta">
                  {s.points} pts · +{s.margin}
                  {s.runner_up && <><br />2nd {s.runner_up.display_name}</>}
                  <br />{s.wins} wins
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}

function CurrentSeason({ data }: { data: TeamsHomepageData }) {
  const lead = data.current[0]?.points || 1;
  return (
    <div className="tix-panel tix-current">
      <div className="tix-current-row tix-current-head">
        <span>#</span><span /><span>Team</span><span /><span>Drivers</span><span>Pts</span><span>Gap</span><span>Wins</span>
      </div>
      {data.current.map((t) => (
        <div key={t.id} className="tix-current-row">
          <span className="tix-muted">{String(t.position).padStart(2, "0")}</span>
          <Logo team={t} size={30} />
          <Link to={`/teams/${t.id}`} className="tix-current-name">{t.display_name}</Link>
          <span className="tix-current-bar"><span style={{ width: `${(100 * t.points) / lead}%`, background: t.color || undefined }} /></span>
          <Drivers drivers={t.drivers} />
          <span className="tix-num is-strong">{t.points}</span>
          <span className="tix-num tix-muted">{t.gap ? `-${t.gap}` : "–"}</span>
          <span className="tix-num">{t.wins || <span className="tix-faint">·</span>}</span>
        </div>
      ))}
    </div>
  );
}

type SortKey = "titles" | "seasons" | "races" | "wins" | "winPct" | "podiums" | "poles" | "points" | "ppr" | "human_wins" | "drivers";
const COLS: [SortKey, string][] = [
  ["seasons", "Seas"], ["races", "Races"], ["titles", "Titles"], ["wins", "Wins"], ["winPct", "Win %"], ["podiums", "Pod"],
  ["poles", "Poles¹"], ["points", "Pts"], ["ppr", "Pts/race"], ["human_wins", "Human wins"], ["drivers", "Drivers"],
];
const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);
const sortValue = (t: TeamTotals, k: SortKey) =>
  k === "winPct" ? pct(t.wins, t.races) : k === "ppr" ? t.points / (t.races || 1) : t[k];

function AllTime({ data, seasonIds }: { data: TeamsHomepageData; seasonIds: number[] }) {
  const [sort, setSort] = useState<SortKey>("titles");
  const rows = useMemo(
    () => [...data.teams].sort((a, b) => sortValue(b, sort) - sortValue(a, sort) || b.points - a.points),
    [data, sort],
  );
  const maxWin = Math.max(...rows.map((t) => pct(t.wins, t.races)), 1);
  const dot = (v: number) => v || <span className="tix-faint">·</span>;
  return (
    <div className="tix-panel tix-scroll">
      <table className="tix-table">
        <thead>
          <tr>
            <th className="is-left">Team</th>
            {COLS.map(([k, label]) => (
              <th key={k} className={k === sort ? "is-sorted" : undefined}>
                <button type="button" onClick={() => setSort(k)}>{label}{k === sort ? " ↓" : ""}</button>
              </th>
            ))}
            <th className="is-left">Constructors finish by season</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const wr = pct(t.wins, t.races);
            return (
              <tr key={t.id}>
                <td className="is-left"><Link to={`/teams/${t.id}`} className="tix-team"><Logo team={t} /><span>{t.display_name}</span></Link></td>
                <td className="tix-muted">{t.seasons}</td>
                <td className="tix-muted">{t.races}</td>
                <td className="tix-stars">{t.titles ? "★".repeat(t.titles) : <span className="tix-faint">·</span>}</td>
                <td className="is-strong">{dot(t.wins)}</td>
                <td style={wr ? { background: `rgba(13,132,120,${(0.06 + (0.45 * wr) / maxWin).toFixed(2)})` } : undefined} className={wr ? undefined : "tix-faint"}>{wr.toFixed(1)}</td>
                <td>{dot(t.podiums)}</td>
                <td>{dot(t.poles)}</td>
                <td className="is-strong">{t.points.toLocaleString()}</td>
                <td>{(t.points / (t.races || 1)).toFixed(1)}</td>
                <td className={t.human_wins ? "tix-red is-strong" : undefined}>{dot(t.human_wins)}</td>
                <td>{t.drivers}</td>
                <td className="is-left">
                  <span className="tix-posrow">
                    {seasonIds.map((s) => <PosCell key={s} pos={t.season_positions[s]} live={s === data.live_season} />)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="tix-foot">
        Human wins = wins by a human driver in that car · ¹ poles tracked from Season 3 · click a column to sort
      </div>
    </div>
  );
}

function WhoDroveWhere({ data, seasonIds }: { data: TeamsHomepageData; seasonIds: number[] }) {
  return (
    <div className="tix-panel tix-scroll">
      <table className="tix-grid">
        <colgroup><col className="tix-grid-teamcol" /></colgroup>
        <thead>
          <tr>
            <th />
            {seasonIds.map((s) => <th key={s}>S{s}{s === data.live_season ? " · live" : ""}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.teams.map((t) => (
            <tr key={t.id}>
              <th style={{ borderLeftColor: t.color || undefined }}>
                <Link to={`/teams/${t.id}`} className="tix-team"><Logo team={t} size={22} /><span>{t.display_name}</span></Link>
              </th>
              {seasonIds.map((s) => {
                const seats = t.seats[s];
                if (!seats) return <td key={s} className="is-empty" />;
                return (
                  <td key={s}>
                    <div className="tix-grid-cell">
                      <div>
                        {seats.map((d) => (
                          <Link key={d.id} to={`/drivers/${d.id}`} className={d.human ? "is-human" : undefined}>{driverLabel(d)}</Link>
                        ))}
                      </div>
                      <PosCell pos={t.season_positions[s]} live={s === data.live_season} />
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Records({ data }: { data: TeamsHomepageData }) {
  return (
    <div className="tix-panel tix-records">
      {data.records.map((r) => (
        <div key={r.label} className="tix-record">
          <Logo team={r.team} size={28} />
          <span>
            <span className="tix-label">{r.label}</span>
            <span className="tix-record-who">
              <Link to={`/teams/${r.team.id}`}>{r.team.display_name}</Link>
              {(r.detail || r.next) && <span className="tix-muted"> · {[r.detail, r.next && `next ${r.next}`].filter(Boolean).join(" · ")}</span>}
            </span>
          </span>
          <span className="tix-record-value">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function TeamsIndex() {
  const { data, isLoading } = useTeamsHomepage();
  const seasonIds = useMemo(() => data?.seasons.map((s) => s.season_id) ?? [], [data]);
  const latest = seasonIds.at(-1);

  return (
    <div className="tix-page">
      {isLoading && <Loader full />}
      {data && (
        <>
          <Hero data={data} />
          <main className="tix-wrap tix-main">
            <h2 className="tix-h2">
              Season {latest} constructors
              {data.live_races && <small>live · {data.live_races.played} of {data.live_races.total} races</small>}
            </h2>
            <CurrentSeason data={data} />

            <h2 className="tix-h2">All-time <small>{data.teams.length} teams</small></h2>
            <AllTime data={data} seasonIds={seasonIds} />

            <h2 className="tix-h2">Who drove where <small>red = human · box = constructors finish</small></h2>
            <WhoDroveWhere data={data} seasonIds={seasonIds} />

            <h2 className="tix-h2">Team records</h2>
            <Records data={data} />
          </main>
        </>
      )}
    </div>
  );
}
