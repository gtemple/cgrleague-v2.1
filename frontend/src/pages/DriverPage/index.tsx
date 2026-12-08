import { useParams, useNavigate, Link } from "react-router-dom";
import { useDriversList } from "../../hooks/useDriverList";
import { useDriverDetail, type DriverDNA } from "../../hooks/useDriverDetails";
import { useDriverHistory, type DriverHistoryRow } from "../../hooks/useDriverHistory";
import { useDriverLog, type LogRace, type LogSeason } from "../../hooks/useDriverLog";
import { useDriverSpecialization, type CategoryStats } from "../../hooks/useDriverSpecialization";
import { useDriverTrackStats, type DriverTrackRow } from "../../hooks/useDriverTrackStats";
import { useDriverRivals, type RivalEntry } from "../../hooks/useDriverRivals";
import { displayImage } from "../../utils/displayImage";
import { Loader } from "../../components/Loader";
import "./style.css";

const H2H_MIN_RACES = 30;
const FORM_LEN = 6;

const isDnf = (r: LogRace) => r.status === "DNF" || r.status === "DSQ";
const fixed = (v: number | null | undefined, d = 1) => (v == null ? "—" : v.toFixed(d));
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "—");
const raceName = (r: LogRace) => `R${r.round}${r.sprint ? " sprint" : ""} · ${r.track}`;

function tier(r: LogRace) {
  if (r.status == null) return "todo";
  if (isDnf(r)) return "dnf";
  const p = r.finish ?? 99;
  return p === 1 ? "win" : p <= 3 ? "podium" : p <= 6 ? "high" : p <= 10 ? "points" : "out";
}

function Chip({ r }: { r: LogRace }) {
  return <span className={`dp-chip is-${tier(r)}`}>{isDnf(r) ? "DNF" : r.finish}</span>;
}

function Logo({ team, size = 24 }: { team: LogSeason["team"] | DriverHistoryRow["team"]; size?: number }) {
  return (
    <span className="dp-logo" style={{ width: size, height: size }}>
      {team.logo_image && <img src={displayImage(team.logo_image, "team")} alt="" loading="lazy" />}
    </span>
  );
}

function Picker({ driverId }: { driverId: string }) {
  const navigate = useNavigate();
  const { data: list } = useDriversList();
  if (!list?.length) return null;
  return (
    <select className="dp-picker" value={driverId} aria-label="Switch driver" onChange={(e) => navigate(`/drivers/${e.target.value}`)}>
      {list.map((d) => <option key={d.id} value={String(d.id)}>{d.display_name}</option>)}
    </select>
  );
}

function Dna({ dna }: { dna: DriverDNA }) {
  return (
    <div className="dp-panel dp-dna">
      <div className="dp-panel-head">
        <span className="dp-label">Driver DNA</span>
        <span className="dp-tag is-gold">{dna.archetype}</span>
      </div>
      {dna.traits.map((t) => (
        <div key={t.key} className="dp-dna-row">
          <span className="dp-dna-name">{t.label}</span>
          <span className="dp-dna-track">
            <span className={t.value >= 90 ? "is-top" : t.value >= 50 ? "is-mid" : "is-low"} style={{ width: `${t.value}%` }} />
          </span>
          <b>{t.value}</b>
        </div>
      ))}
      <div className="dp-note">Percentile vs drivers with 10+ races · line = grid median</div>
    </div>
  );
}

function RaceLog({ seasons, points }: { seasons: LogSeason[]; points: Record<number, number> }) {
  const legend: [string, string][] = [["win", "win"], ["podium", "podium"], ["points", "points"], ["out", "outside points"], ["dnf", "DNF"]];
  return (
    <div className="dp-panel">
      <div className="dp-legend">
        {legend.map(([t, l]) => <span key={t}><span className={`dp-swatch is-${t}`} />{l}</span>)}
        <span><span className="dp-swatch-pole" />pole</span>
        <span><span className="dp-swatch-fl" />fastest lap</span>
        {seasons.some((s) => s.live) && <span><span className="dp-swatch is-todo" />not raced yet</span>}
      </div>
      {seasons.map((s) => (
        <div key={s.season_id} className="dp-log-row">
          <div className="dp-log-team">
            <Link to={`/seasons/${s.season_id}`} className="dp-log-season">S{s.season_id}</Link>
            <Logo team={s.team} />
            <Link to={`/teams/${s.team.id}`} className="dp-log-teamname">{s.team.display_name}</Link>
          </div>
          <div className="dp-log-cells">
            {s.races.map((r) => (
              <span key={`${r.round}-${r.sprint}`} className={`dp-cell is-${tier(r)}${r.sprint ? " is-sprint" : ""}`}
                title={`${raceName(r)}${r.status == null ? " · to come" : isDnf(r) ? " · DNF" : ` · P${r.finish}`}${r.pole ? " · pole" : ""}${r.fastest_lap ? " · fastest lap" : ""}`}>
                {r.status == null ? "" : isDnf(r) ? "DNF" : r.finish}
                {r.pole && <i className="dp-pole" />}
                {r.fastest_lap && <i className="dp-fl" />}
              </span>
            ))}
          </div>
          <div className="dp-log-result">
            <b className={s.live ? "is-live" : undefined}>{s.position ? `P${s.position}` : "—"}{s.live && " · live"}</b>
            <span>{points[s.season_id] ?? 0} pts</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function FinishChart({ seasons }: { seasons: LogSeason[] }) {
  const counts = Array.from({ length: 20 }, () => 0);
  let starts = 0;
  for (const s of seasons) for (const r of s.races) {
    if (r.status == null) continue;
    starts++;
    if (!isDnf(r) && r.finish && r.finish <= 20) counts[r.finish - 1]++;
  }
  const max = Math.max(...counts, 1);
  return (
    <div className="dp-panel">
      <span className="dp-label">Finishing positions · {starts} starts, DNFs left out</span>
      <div className="dp-hist">
        {counts.map((n, i) => (
          <div key={i} className="dp-hist-col" title={`P${i + 1}: ${n}`}>
            <span className="dp-hist-n">{n || ""}</span>
            <span className={`dp-hist-bar is-${i === 0 ? "win" : i < 3 ? "podium" : i < 10 ? "points" : "out"}`} style={{ height: `${(100 * n) / max}%` }} />
            <span className="dp-hist-p">{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CircuitSplit({ categories, best }: { categories: CategoryStats[]; best: string | null }) {
  return (
    <div className="dp-panel dp-split">
      {categories.map((c) => (
        <div key={c.category} className="dp-split-col">
          <div className="dp-panel-head">
            <span className="dp-label">{c.label}</span>
            {c.category === best && <span className="dp-best">Best</span>}
          </div>
          <div className="dp-split-big">{fixed(c.avg_finish)}</div>
          <div className="dp-note">avg finish · {c.races} races</div>
          <div className="dp-split-stats">
            <span><b>{fixed(c.ppr, 2)}</b>pts/race</span>
            <span><b>{c.win_rate == null ? "—" : `${Math.round(c.win_rate)}%`}</b>win</span>
            <span><b>{c.podium_rate == null ? "—" : `${Math.round(c.podium_rate)}%`}</b>podium</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Seasons({ rows, positions, poleFrom }: { rows: DriverHistoryRow[]; positions: Record<number, LogSeason>; poleFrom: number | null }) {
  return (
    <div className="dp-panel dp-flush dp-scroll">
      <table className="dp-table">
        <thead>
          <tr>
            <th className="is-left">Season</th><th className="is-left">Team</th><th>Pos</th><th>Pts</th><th>Races</th><th>W</th><th>Pod</th>
            <th>Poles</th><th>FL</th><th>DOTD</th><th>Avg</th><th className="is-left">Share of team pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h) => {
            const log = positions[h.season.id];
            return (
              <tr key={h.season.id}>
                <td className="is-left is-strong"><Link to={`/seasons/${h.season.id}`}>S{h.season.id}</Link></td>
                <td className="is-left">
                  <Link to={`/teams/${h.team.id}`} className="dp-team"><Logo team={h.team} size={22} /><span>{h.team.display_name}</span></Link>
                </td>
                <td className={`is-strong${log?.live ? " is-live" : ""}`}>{log?.position ? `P${log.position}` : "—"}</td>
                <td className="is-strong">{h.points}</td>
                <td>{h.races}</td>
                <td>{h.wins || <span className="dp-faint">·</span>}</td>
                <td>{h.podiums}</td>
                <td>{poleFrom != null && h.season.id >= poleFrom ? h.poles : "–"}</td>
                <td>{h.fastest_laps}</td>
                <td>{h.dotds}</td>
                <td>{fixed(h.avg_finish)}</td>
                <td className="is-left">
                  <span className="dp-share">
                    <span className="dp-share-track"><span style={{ width: `${h.pop_share ?? 0}%`, background: log?.team.color || undefined }} /></span>
                    {h.pop_share == null ? "—" : `${Math.round(h.pop_share)}%`}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Tracks({ rows }: { rows: DriverTrackRow[] }) {
  const sorted = [...rows].sort((a, b) => b.total_points - a.total_points);
  return (
    <div className="dp-panel dp-flush dp-scroll">
      <table className="dp-table">
        <thead>
          <tr><th className="is-left">Track</th><th>Races</th><th>W</th><th>Pod</th><th>Pts ↓</th><th>Avg</th></tr>
        </thead>
        <tbody>
          {sorted.map((t) => {
            const a = t.avg_finish_position;
            return (
              <tr key={t.track.id}>
                <td className="is-left"><Link to={`/tracks/${t.track.id}`} className="dp-name">{t.track.name.replace(" Grand Prix", "")}</Link></td>
                <td>{t.races_count}</td>
                <td className="is-strong">{t.wins || <span className="dp-faint">·</span>}</td>
                <td>{t.podiums || <span className="dp-faint">·</span>}</td>
                <td className="is-strong">{t.total_points}</td>
                <td style={a != null ? { background: `rgba(245,178,26,${Math.max(0, 0.55 - a * 0.04).toFixed(2)})` } : undefined}>{fixed(a)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HeadToHead({ rivals, driverId }: { rivals: RivalEntry[]; driverId: number }) {
  const long = rivals.filter((r) => r.races >= H2H_MIN_RACES);
  const rows = (long.length ? long : rivals).slice().sort((a, b) => b.races - a.races);
  return (
    <div className="dp-panel dp-flush dp-scroll">
      <table className="dp-table">
        <thead>
          <tr><th className="is-left">Rival</th><th>Races</th><th>Ahead</th><th className="is-left" aria-label="Share ahead" /><th>%</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const share = r.wins + r.losses ? (100 * r.wins) / (r.wins + r.losses) : 50;
            const [lo, hi] = driverId < r.driver.id ? [driverId, r.driver.id] : [r.driver.id, driverId];
            return (
              <tr key={r.driver.id}>
                <td className="is-left"><Link to={`/rivalry/${lo}/${hi}`} className={`dp-name${r.driver.human ? " is-human" : ""}`}>{r.driver.display_name}</Link></td>
                <td>{r.races}</td>
                <td className="is-strong">{r.wins}–{r.losses}</td>
                <td className="is-left"><span className="dp-h2h"><span className={share >= 50 ? "is-up" : "is-down"} style={{ width: `${share}%` }} /></span></td>
                <td className={share < 50 ? "dp-red" : undefined}>{Math.round(share)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export const DriverPage = () => {
  const { driverId = "" } = useParams<{ driverId: string }>();
  const { data, isLoading, error } = useDriverDetail(driverId);
  const { data: hist } = useDriverHistory(driverId);
  const { data: log } = useDriverLog(driverId);
  const { data: spec } = useDriverSpecialization(driverId);
  const { data: tracks } = useDriverTrackStats(driverId);
  const { data: rivals } = useDriverRivals(driverId);

  if (isLoading) return <div className="dp-page"><Loader label="Loading driver…" full /></div>;
  if (error || !data) return <div className="dp-page"><div className="dp-wrap dp-error">Failed to load driver.</div></div>;

  const { driver, totals: t, dna } = data;
  const seasons = log?.seasons ?? [];
  const bySeason = Object.fromEntries(seasons.map((s) => [s.season_id, s]));
  const points = Object.fromEntries((hist?.history ?? []).map((h) => [h.season.id, h.points]));
  const latest = seasons[0];
  const form = latest?.live ? latest.races.filter((r) => r.status != null).slice(-FORM_LEN) : [];
  const teams = new Set(seasons.map((s) => s.team.display_name)).size;
  const ids = seasons.map((s) => s.season_id);
  const span = ids.length ? (ids.length > 1 ? `S${Math.min(...ids)}–S${Math.max(...ids)}` : `S${ids[0]}`) : null;
  const photo = driver.profile_image ? displayImage(driver.profile_image, "driver") : null;
  const flag = driver.country_of_representation ? displayImage(driver.country_of_representation, "flags") : null;

  const stats: [string | number, string][] = [
    [t.points.toLocaleString(), "Points"], [t.races, "Starts"], [t.wins, "Wins"], [t.podiums, "Podiums"],
    [t.poles, "Poles¹"], [t.fastest_laps, "Fastest laps"], [t.dotds, "DOTD"],
    [fixed(t.ppr), "Pts / race"], [fixed(t.avg_finish), "Avg finish"], [pct(t.wins, t.races), "Win rate"],
    [pct(t.podiums, t.races), "Podium rate"], [t.pole_to_win_rate == null ? "—" : `${Math.round(t.pole_to_win_rate)}%`, "Pole → win"],
    [t.finish_rate == null ? "—" : `${Math.round(t.finish_rate)}%`, "Finish rate"], [t.laps.toLocaleString(), "Laps"],
  ];

  return (
    <div className="dp-page">
      <header className="dp-hero">
        <div className="dp-wrap">
          <div className="dp-hero-top">
            <Link to="/drivers" className="dp-back">← All drivers</Link>
            <Picker driverId={driverId} />
          </div>
          <div className="dp-hero-main">
            <span className="dp-photo" style={{ borderColor: latest?.team.color || undefined }}>
              {photo ? <img src={photo} alt="" /> : `${driver.first_name[0] ?? ""}${driver.last_name[0] ?? ""}`}
            </span>
            <div className="dp-hero-id">
              <div className="dp-eyebrow">
                {flag && <img src={flag} alt="" className="dp-flag" />}
                {[driver.is_human ? "Human" : "AI", driver.country_of_representation, span, teams ? `${teams} ${teams === 1 ? "team" : "teams"}` : null].filter(Boolean).join(" · ")}
              </div>
              <h1 className="dp-title">{driver.display_name}</h1>
              <div className="dp-tags">
                {driver.is_human && <span className="dp-tag is-red">Human</span>}
                {spec?.specialist_label && <span className="dp-tag">{spec.specialist_label}</span>}
                {log?.titles ? <span className="dp-tag is-gold">{"★".repeat(log.titles)} {log.titles === 1 ? "champion" : `${log.titles}× champion`}</span> : null}
              </div>
            </div>
            {latest && (
              <div className="dp-now">
                <span className="dp-eyebrow">Season {latest.season_id}{latest.live ? "" : " · final"}</span>
                <div className={`dp-now-pos${latest.live ? " is-live" : ""}`}>{latest.position ? `P${latest.position}` : "—"} · {points[latest.season_id] ?? 0}</div>
                {form.length > 0 && <span className="dp-form">{form.map((r, i) => <Chip key={i} r={r} />)}</span>}
              </div>
            )}
          </div>
          <dl className="dp-stats">
            {stats.map(([v, l]) => <div key={l} className="dp-stat"><dt>{l}</dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      </header>

      <main className="dp-wrap dp-main">
        {(driver.bio || dna) && (
          <>
            <h2 className="dp-h2">Profile</h2>
            <div className={`dp-profile${driver.bio && dna ? "" : " is-single"}`}>
              {driver.bio && <div className="dp-panel dp-bio"><p>{driver.bio}</p></div>}
              {dna && <Dna dna={dna} />}
            </div>
          </>
        )}

        {seasons.length > 0 && (
          <>
            <h2 className="dp-h2">Race log <small>every start, by season · hover a result for the race</small></h2>
            <RaceLog seasons={seasons} points={points} />
            <div className="dp-pair dp-pair-wide">
              <FinishChart seasons={seasons} />
              {spec && spec.categories.length > 0 && <CircuitSplit categories={spec.categories} best={spec.best_category} />}
            </div>
          </>
        )}

        {hist && hist.history.length > 0 && (
          <>
            <h2 className="dp-h2">By season</h2>
            <Seasons rows={hist.history} positions={bySeason} poleFrom={log?.pole_first_season ?? null} />
          </>
        )}

        <div className="dp-pair">
          {tracks && tracks.length > 0 && (
            <div>
              <h2 className="dp-h2">By track <small>{tracks.length} circuits</small></h2>
              <Tracks rows={tracks} />
            </div>
          )}
          {rivals && rivals.rivals.length > 0 && (
            <div>
              <h2 className="dp-h2">Head to head <small>{rivals.rivals.some((r) => r.races >= H2H_MIN_RACES) ? `${H2H_MIN_RACES}+ shared races` : "shared races"}</small></h2>
              <HeadToHead rivals={rivals.rivals} driverId={driver.id} />
            </div>
          )}
        </div>

        <p className="dp-foot">
          ¹ Poles tracked from Season {log?.pole_first_season ?? 3}. Pole → win counts races started from pole.
        </p>
      </main>
    </div>
  );
};
