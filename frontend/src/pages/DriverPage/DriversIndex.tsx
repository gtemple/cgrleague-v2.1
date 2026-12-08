import { useState } from "react";
import { Link } from "react-router-dom";
import {
  useDriversGrid,
  type Alumnus,
  type DriversGridData,
  type FormResult,
  type GridDriver,
  type GridLineup,
  type GridTeam,
} from "../../hooks/useDriversGrid";
import { displayImage } from "../../utils/displayImage";
import { Loader } from "../../components/Loader";
import "./DriversIndex.css";

const fullName = (d: { first_name: string; last_name: string }) => `${d.first_name} ${d.last_name}`.trim();
const shortName = (d: GridDriver) => (d.human ? d.first_name : d.last_name);
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
const matches = (q: string, d: { first_name: string; last_name: string }) => fullName(d).toLowerCase().includes(q);

function Photo({ d, size }: { d: GridDriver; size: number }) {
  const src = d.profile_image ? displayImage(d.profile_image, "driver") : null;
  return (
    <span className="dix-photo" style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" loading="lazy" /> : `${d.first_name[0] ?? ""}${d.last_name[0] ?? ""}`}
    </span>
  );
}

function Logo({ team, size = 30 }: { team: GridTeam; size?: number }) {
  return (
    <span className="dix-logo" style={{ width: size, height: size }}>
      {team.logo_image && <img src={displayImage(team.logo_image, "team")} alt="" loading="lazy" />}
    </span>
  );
}

function Chip({ p }: { p: FormResult }) {
  if (p === "DNF") return <span className="dix-chip is-dnf">DNF</span>;
  const tier = p === 1 ? "win" : p <= 3 ? "podium" : p <= 10 ? "points" : "out";
  return <span className={`dix-chip is-${tier}`}>{p}</span>;
}

function Form({ form }: { form: FormResult[] }) {
  return <span className="dix-form" aria-label={`Last ${form.length} results: ${form.join(", ")}`}>{form.map((p, i) => <Chip key={i} p={p} />)}</span>;
}

function Humans({ data }: { data: DriversGridData }) {
  return (
    <div className="dix-humans">
      {data.humans.map((d) =>
        d.position == null ? (
          <Link key={d.id} to={`/drivers/${d.id}`} className="dix-human is-reserve">
            <Photo d={d} size={58} />
            <div>
              <div className="dix-human-name">{fullName(d)}</div>
              <div className="dix-human-meta">{d.reserve ? "Reserve" : "Driver"} · {d.team?.display_name} · yet to start a race</div>
            </div>
          </Link>
        ) : (
          <Link key={d.id} to={`/drivers/${d.id}`} className="dix-human" style={{ borderTopColor: d.team?.color || undefined }}>
            <Photo d={d} size={58} />
            <div className="dix-human-body">
              <div className="dix-human-top">
                <span className="dix-human-name">{fullName(d)}</span>
                <span className="dix-human-pos">P{d.position}</span>
              </div>
              <div className="dix-human-meta">
                {d.team?.display_name} · {d.points} pts · {d.wins} {d.wins === 1 ? "win" : "wins"} this season · {d.career.wins} career
              </div>
              <Form form={d.form} />
            </div>
          </Link>
        ),
      )}
    </div>
  );
}

function DriverCell({ d, right = false }: { d: GridDriver; right?: boolean }) {
  const c = d.career;
  return (
    <div className={`dix-driver${right ? " is-right" : ""}`}>
      <Photo d={d} size={52} />
      <div className="dix-driver-body">
        <div className="dix-driver-top">
          <span className="dix-driver-pos">{d.position ? `P${d.position}` : "–"}</span>
          <Link to={`/drivers/${d.id}`} className={`dix-driver-name${d.human ? " is-human" : ""}`}>{fullName(d)}</Link>
        </div>
        <div className="dix-driver-meta">
          {d.points} pts · best {d.best ? ordinal(d.best) : "–"} · {c.seasons} {c.seasons === 1 ? "season" : "seasons"} · {c.wins} career wins
          {c.titles > 0 && <span className="dix-stars"> {"★".repeat(c.titles)}</span>}
        </div>
        <Form form={d.form} />
      </div>
    </div>
  );
}

function Battle({ line }: { line: GridLineup }) {
  if (!line.h2h) return <div />;
  const [w, l] = line.h2h;
  const [a, b] = line.drivers;
  const lead = w >= l ? a : b;
  return (
    <div className="dix-battle">
      <span className="dix-label">Teammate battle</span>
      <span className="dix-battle-bar">
        <b>{w}</b>
        <span className="dix-battle-track">
          <span style={{ flex: w, background: line.team.color || undefined }} />
          <span style={{ flex: l }} />
        </span>
        <span className="dix-muted">{l}</span>
      </span>
      <span className="dix-battle-note">{w === l ? `level at ${w}–${l}` : `${shortName(lead)} ahead ${Math.max(w, l)} of ${w + l}`}</span>
    </div>
  );
}

function Lineups({ teams }: { teams: GridLineup[] }) {
  return (
    <div className="dix-panel">
      {teams.map((line) => (
        <div key={line.team.id} className="dix-lineup" style={{ borderLeftColor: line.team.color || undefined }}>
          <Link to={`/teams/${line.team.id}`} className="dix-team"><Logo team={line.team} /><span>{line.team.display_name}</span></Link>
          <DriverCell d={line.drivers[0]} />
          <Battle line={line} />
          {line.drivers[1] ? <DriverCell d={line.drivers[1]} right /> : <div />}
          {line.drivers.slice(2).map((d) => (
            <div key={d.id} className="dix-lineup-extra"><DriverCell d={d} /></div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Standings({ teams, q }: { teams: GridLineup[]; q: string }) {
  const rows = teams
    .flatMap((t) => t.drivers.map((d) => ({ d, team: t.team })))
    .filter(({ d, team }) => !q || matches(q, d) || team.display_name.toLowerCase().includes(q))
    .sort((a, b) => (a.d.position ?? 999) - (b.d.position ?? 999));
  return (
    <div className="dix-panel">
      {rows.map(({ d, team }) => (
        <div key={d.id} className="dix-standing" style={{ borderLeftColor: team.color || undefined }}>
          <DriverCell d={d} />
          <Link to={`/teams/${team.id}`} className="dix-team"><Logo team={team} size={26} /><span>{team.display_name}</span></Link>
        </div>
      ))}
    </div>
  );
}

function Alumni({ rows }: { rows: Alumnus[] }) {
  return (
    <div className="dix-panel dix-scroll">
      <table className="dix-table">
        <thead>
          <tr>
            <th className="is-left">Driver</th><th className="is-left">Seasons</th><th>Starts</th><th>Wins</th><th>Points</th><th>Best finish</th><th>Titles</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className="is-left"><Link to={`/drivers/${a.id}`} className={a.human ? "is-human" : undefined}>{fullName(a)}</Link></td>
              <td className="is-left dix-muted">S{a.first}{a.last !== a.first && `–S${a.last}`}</td>
              <td>{a.starts}</td>
              <td className="is-strong">{a.wins || <span className="dix-faint">·</span>}</td>
              <td>{a.points.toLocaleString()}</td>
              <td>{ordinal(a.best)}</td>
              <td className="dix-stars">{a.titles ? "★".repeat(a.titles) : <span className="dix-faint">·</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DriversIndex() {
  const { data, isLoading, error } = useDriversGrid();
  const [view, setView] = useState<"team" | "standings">("team");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const teams = data?.teams.filter((t) => !q || t.drivers.some((d) => matches(q, d) || t.team.display_name.toLowerCase().includes(q))) ?? [];
  const alumni = data?.alumni.filter((a) => !q || matches(q, a)) ?? [];
  const total = (data?.teams.reduce((n, t) => n + t.drivers.length, 0) ?? 0) + (data?.alumni.length ?? 0);

  return (
    <div className="dix-page">
      {isLoading && <Loader full />}
      {error && <div className="dix-wrap dix-error">Couldn't load drivers.</div>}
      {data && (
        <>
          <header className="dix-hero">
            <div className="dix-wrap">
              <div className="dix-hero-top">
                <div>
                  <div className="dix-eyebrow">
                    Drivers · Season {data.season_id}{data.round != null && ` · ${data.live ? "after" : "final"} round ${data.round}`}
                  </div>
                  <h1 className="dix-title">The grid</h1>
                </div>
                <div className="dix-controls">
                  <div role="group" aria-label="Order" className="dix-seg">
                    <button type="button" aria-pressed={view === "team"} onClick={() => setView("team")}>By team</button>
                    <button type="button" aria-pressed={view === "standings"} onClick={() => setView("standings")}>By standings</button>
                  </div>
                  <input
                    type="search"
                    className="dix-search"
                    placeholder={`Search ${total} drivers…`}
                    aria-label="Search drivers"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
              <Humans data={data} />
            </div>
          </header>

          <main className="dix-wrap dix-main">
            <h2 className="dix-h2">
              Season {data.season_id} {view === "team" ? "line-ups" : "standings"}
              <small>form = last 6 races{view === "team" && " · teammate battle = who finished ahead"}</small>
            </h2>
            {teams.length ? (view === "team" ? <Lineups teams={teams} /> : <Standings teams={teams} q={q} />) : <p className="dix-empty">No Season {data.season_id} driver matches “{query}”.</p>}

            <h2 className="dix-h2">Alumni <small>raced in earlier seasons · full career numbers in the <Link to="/hall-of-fame">Hall of Fame</Link></small></h2>
            {alumni.length ? <Alumni rows={alumni} /> : <p className="dix-empty">No alumni match “{query}”.</p>}
          </main>
        </>
      )}
    </div>
  );
}
