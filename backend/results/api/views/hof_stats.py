from collections import Counter, defaultdict
from statistics import median

from django.core.cache import cache
from rest_framework.response import Response
from rest_framework.views import APIView

from results.cache import CACHE_TTL, key_hof_stats
from results.models import Race, RaceResult
from results.scoring import points_for_result

RATE_MIN_STARTS = 20
H2H_SIZE = 8
NO_START = {"DNS", "DNQ"}

TRACK_CODES = {
    "abu-dhabi": "ABU", "australia": "AUS", "austria": "AUT", "azerbaijan": "BAK", "bahrain": "BHR",
    "belgium": "SPA", "british": "GBR", "canada": "CAN", "china": "CHN", "netherlands": "NED",
    "imola": "IMO", "france": "FRA", "hungary": "HUN", "monza": "MZA", "japan": "JPN",
    "las-vegas": "LVG", "mexico": "MEX", "miami": "MIA", "monaco": "MON", "portugal": "POR",
    "qatar": "QAT", "russia": "RUS", "saudi-arabia": "SAU", "singapore": "SIN", "spanish": "ESP",
    "brazil": "BRA", "united-states": "USA",
}


def _name(d):
    return f"{d.first_name} {d.last_name}".strip()


def _ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def _longest(seq):
    best = cur = 0
    for hit in seq:
        cur = cur + 1 if hit else 0
        best = max(best, cur)
    return best


def build_hof_stats():
    rows = list(
        RaceResult.objects.select_related(
            "race__track", "driver_season__driver", "driver_season__team_season__team"
        ).order_by("race__season_id", "race__round", "race__is_sprint", "race_id")
    )
    races_with_results = {r.race_id for r in rows}
    latest_season = max((r.race.season_id for r in rows), default=None)
    live_season = latest_season if Race.objects.filter(season_id=latest_season).exclude(
        id__in=races_with_results).exists() else None

    drivers = {}
    per_driver = defaultdict(list)          # driver_id -> results in race order
    season_points = defaultdict(Counter)    # season -> driver -> points
    season_finishes = defaultdict(lambda: defaultdict(list))
    season_wins = defaultdict(Counter)
    season_team = {}
    race_finish = defaultdict(dict)         # race -> driver -> position
    track_wins = defaultdict(Counter)
    tracks = {}
    track_races = defaultdict(set)
    first_winner = None

    for r in rows:
        d = r.driver_season.driver
        drivers[d.id] = d
        s = r.race.season_id
        season_points[s][d.id] += points_for_result(r)
        ts = r.driver_season.team_season
        season_team[(s, d.id)] = ts
        if r.status in NO_START:
            continue
        per_driver[d.id].append(r)
        tracks[r.race.track_id] = r.race.track
        track_races[r.race.track_id].add(r.race_id)
        if r.finish_position is not None:
            season_finishes[s][d.id].append(r.finish_position)
            if r.status not in ("DNF", "DSQ"):
                race_finish[r.race_id][d.id] = r.finish_position
        if r.finish_position == 1:
            season_wins[s][d.id] += 1
            track_wins[r.race.track_id][d.id] += 1
            if first_winner is None:
                first_winner = r

    # ── seasons ──
    seasons, positions, titles = [], defaultdict(dict), Counter()
    for s in sorted(season_points):
        def avg(did):
            f = season_finishes[s][did]
            return sum(f) / len(f) if f else 99
        order = sorted(season_points[s], key=lambda did: (-season_points[s][did], avg(did)))
        for i, did in enumerate(order):
            positions[did][s] = i + 1
        champ, runner = order[0], order[1] if len(order) > 1 else None
        live = s == live_season
        if not live:
            titles[champ] += 1
        ts = season_team.get((s, champ))
        top_human = next((did for did in order if drivers[did].human), None)
        seasons.append({
            "season_id": s,
            "live": live,
            "champion": {"id": champ, "name": _name(drivers[champ])},
            "team": {"name": ts.team.team_name if ts else None, "color": (ts.color or None) if ts else None},
            "points": season_points[s][champ],
            "margin": season_points[s][champ] - (season_points[s][runner] if runner else 0),
            "runner_up": {"id": runner, "name": _name(drivers[runner])} if runner else None,
            "top_human": {"id": top_human, "name": _name(drivers[top_human]), "position": positions[top_human][s]} if top_human else None,
            "races": sum(season_wins[s].values()),
            "human_wins": sum(n for did, n in season_wins[s].items() if drivers[did].human),
        })

    # ── drivers ──
    out_drivers = []
    for did, res in per_driver.items():
        d = drivers[did]
        finished = [r.finish_position for r in res if r.finish_position is not None and r.status not in ("DNF", "DSQ")]
        hist = Counter(finished)
        out_drivers.append({
            "id": did,
            "name": _name(d),
            "first_name": d.first_name,
            "last_name": d.last_name,
            "profile_image": d.profile_image,
            "human": d.human,
            "seasons": len({r.race.season_id for r in res}),
            "starts": len(res),
            "wins": sum(r.finish_position == 1 for r in res),
            "podiums": sum((r.finish_position or 99) <= 3 for r in res),
            "top5": sum((r.finish_position or 99) <= 5 for r in res),
            "avg_finish": round(sum(finished) / len(finished), 2) if finished else None,
            "median_finish": median(finished) if finished else None,
            "poles": sum(r.pole_position for r in res),
            "fastest_laps": sum(r.fastest_lap for r in res),
            "dotd": sum(r.dotd for r in res),
            "dnf": sum(r.status in ("DNF", "DSQ") for r in res),
            "points": sum(season_points[s][did] for s in season_points),
            "titles": titles[did],
            "season_positions": positions[did],
            "finish_hist": [hist.get(p, 0) for p in range(1, 21)],
            "_podium_streak": _longest((r.finish_position or 99) <= 3 for r in res),
            "_win_streak": _longest(r.finish_position == 1 for r in res),
        })
    out_drivers.sort(key=lambda x: -x["points"])
    by_id = {x["id"]: x for x in out_drivers}

    # ── head to head ──
    regulars = [x for x in out_drivers if x["starts"] >= RATE_MIN_STARTS]
    humans = [x["id"] for x in regulars if x["human"]]
    ai = [x["id"] for x in regulars if not x["human"]][:max(H2H_SIZE - len(humans), 0)]
    key = sorted(humans + ai, key=lambda did: -by_id[did]["points"])
    h2h = {}
    for a in key:
        for b in key:
            if a == b:
                continue
            w = l = 0
            for fin in race_finish.values():
                if a in fin and b in fin:
                    w += fin[a] < fin[b]
                    l += fin[a] > fin[b]
            h2h[f"{a}-{b}"] = [w, l]

    out_tracks = sorted(
        ({"id": tid, "name": t.name, "code": TRACK_CODES.get(t.img, t.name[:3].upper()),
          "races": len(track_races[tid]), "wins": {str(k): v for k, v in track_wins[tid].items()}}
         for tid, t in tracks.items() if track_wins[tid]),
        key=lambda t: (-t["races"], t["name"]),
    )

    return {
        "live_season": live_season,
        "rate_min_starts": RATE_MIN_STARTS,
        "pole_first_season": min((r.race.season_id for r in rows if r.pole_position), default=None),
        "summary": {
            "seasons": len(seasons),
            "races": len(races_with_results),
            "drivers": len(out_drivers),
            "wins": sum(x["races"] for x in seasons),
            "human_wins": sum(x["human_wins"] for x in seasons),
            "human_titles": sum(titles[did] for did in titles if drivers[did].human),
            "closest_title": min((x["margin"] for x in seasons if not x["live"]), default=None),
        },
        "seasons": seasons,
        "drivers": [{k: v for k, v in x.items() if not k.startswith("_")} for x in out_drivers],
        "h2h": {"drivers": key, "results": h2h},
        "tracks": out_tracks,
        "records": _records(seasons, out_drivers, season_points, season_wins, drivers, track_wins, tracks, track_races, first_winner),
    }


def _records(seasons, out_drivers, season_points, season_wins, drivers, track_wins, tracks, track_races, first_winner):
    recs = []
    who = lambda did: {"id": did, "name": _name(drivers[did]), "human": drivers[did].human}
    short = lambda did: drivers[did].last_name if not drivers[did].human else drivers[did].first_name

    def add(label, value, holders, detail="", next_best=""):
        recs.append({"label": label, "value": str(value), "holders": [who(h) for h in holders], "detail": detail, "next": next_best})

    def top(items, key):
        items = sorted(items, key=key, reverse=True)
        best = key(items[0])
        return [i for i in items if key(i) == best], [i for i in items if key(i) != best]

    titled = [d for d in out_drivers if d["titles"]]
    if titled:
        lead, rest = top(titled, lambda d: d["titles"])
        add("Most titles", lead[0]["titles"], [d["id"] for d in lead],
            next_best=f"{', '.join(short(d['id']) for d in rest if d['titles'] == rest[0]['titles'])} · {rest[0]['titles']}" if rest else "")

    done = sorted((s for s in seasons if not s["live"]), key=lambda s: s["margin"])
    if done:
        c = done[0]
        add("Closest title", f"{c['margin']} pts", [c["champion"]["id"]], f"S{c['season_id']} over {c['runner_up']['name'].split()[-1]}",
            f"S{done[1]['season_id']} · {done[1]['margin']}" if len(done) > 1 else "")
        b = done[-1]
        add("Biggest margin", f"{b['margin']} pts", [b["champion"]["id"]], f"S{b['season_id']}",
            f"S{done[-2]['season_id']} · {done[-2]['margin']}" if len(done) > 1 else "")

    for label, table in (("Wins in a season", season_wins), ("Points in a season", season_points)):
        cells = sorted(((n, s, did) for s, c in table.items() for did, n in c.items()), reverse=True)
        n, s, did = cells[0]
        nxt = next(((n2, s2, d2) for n2, s2, d2 in cells[1:] if drivers[d2].human), None) if not drivers[did].human else (cells[1] if len(cells) > 1 else None)
        add(label, n, [did], f"S{s}", f"{short(nxt[2])} S{nxt[1]} · {nxt[0]}{' (human)' if drivers[nxt[2]].human and not drivers[did].human else ''}" if nxt else "")

    regular = [d for d in out_drivers if d["starts"] >= RATE_MIN_STARTS]
    for label, field, fmt, rev in (
        ("Podium streak", "_podium_streak", str, True),
        ("Win streak", "_win_streak", str, True),
        ("Driver of the Day", "dotd", str, True),
    ):
        lead, rest = top(out_drivers, lambda d: d[field])
        add(label, fmt(lead[0][field]), [d["id"] for d in lead], next_best=f"{short(rest[0]['id'])} · {rest[0][field]}" if rest else "")

    if regular:
        fl = sorted(regular, key=lambda d: -d["fastest_laps"] / d["starts"])
        pctf = lambda d: f"{100 * d['fastest_laps'] / d['starts']:.0f}%"
        add("Fastest laps / start", pctf(fl[0]), [fl[0]["id"]], next_best=" · ".join(f"{short(d['id'])} {pctf(d)}" for d in fl[1:3]))
        av = sorted((d for d in regular if d["avg_finish"]), key=lambda d: d["avg_finish"])
        add("Best avg finish", f"{av[0]['avg_finish']:.2f}", [av[0]["id"]], next_best=f"{short(av[1]['id'])} · {av[1]['avg_finish']:.2f}" if len(av) > 1 else "")

    cells = sorted(((n, len(track_races[tid]), tid, did) for tid, c in track_wins.items() for did, n in c.items()),
                   key=lambda x: (-x[0], x[1]))
    if cells:
        best = [c for c in cells if c[0] == cells[0][0] and c[1] == cells[0][1]]
        nxt = next((c for c in cells if c not in best), None)
        code = lambda tid: TRACK_CODES.get(tracks[tid].img, tracks[tid].name[:3].upper())
        add("Circuit wins", f"{best[0][0]}/{best[0][1]}", [c[3] for c in best], " · ".join(code(c[2]) for c in best),
            f"{short(nxt[3])} {code(nxt[2])} · {nxt[0]}/{nxt[1]}" if nxt else "")

    if first_winner:
        r = first_winner
        add("First race winner", f"S{r.race.season_id} R{r.race.round}", [r.driver_season.driver_id], r.race.track.name.replace(" Grand Prix", ""))
    return recs


class HallOfFameStatsView(APIView):
    def get(self, request, *args, **kwargs):
        payload = cache.get(key_hof_stats())
        if payload is None:
            payload = build_hof_stats()
            cache.set(key_hof_stats(), payload, timeout=CACHE_TTL)
        return Response(payload)
