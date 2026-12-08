from collections import Counter, defaultdict

from django.core.cache import cache
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from entries.models import DriverSeason
from results.api.views.hof_stats import NO_START, build_hof_stats
from results.cache import CACHE_TTL, key_drivers_grid, key_hof_stats
from results.models import Race, RaceResult
from results.scoring import points_for_result

FORM_LEN = 6


def _hof():
    payload = cache.get(key_hof_stats())
    if payload is None:
        payload = build_hof_stats()
        cache.set(key_hof_stats(), payload, timeout=CACHE_TTL)
    return payload


def _team(ts):
    return {
        "id": ts.team_id,
        "display_name": ts.display_name or ts.team.team_name,
        "logo_image": ts.team.team_img,
        "color": ts.color or None,
    }


def build_drivers_grid():
    hof = _hof()
    career = {d["id"]: d for d in hof["drivers"]}
    season_id = DriverSeason.objects.order_by("-season_id").values_list("season_id", flat=True).first()
    if season_id is None:
        return {"season_id": None, "live": False, "round": None, "humans": [], "teams": [], "alumni": []}

    seats = list(DriverSeason.objects.filter(season_id=season_id).select_related("driver", "team_season__team"))
    results = list(
        RaceResult.objects.filter(race__season_id=season_id)
        .select_related("race", "driver_season")
        .order_by("race__round", "race__is_sprint", "race_id")
    )

    points, wins, finishes, classified = Counter(), Counter(), defaultdict(list), defaultdict(list)
    form = defaultdict(list)
    race_pos = defaultdict(dict)  # race -> driver -> finish, a DNF counts as last
    for r in results:
        did = r.driver_season.driver_id
        points[did] += points_for_result(r)
        if r.finish_position is not None:
            classified[did].append(r.finish_position)
        if r.status in NO_START:
            continue
        dnf = r.status in ("DNF", "DSQ")
        form[did].append("DNF" if dnf else r.finish_position)
        race_pos[r.race_id][did] = 99 if dnf else (r.finish_position or 99)
        if not dnf and r.finish_position:
            finishes[did].append(r.finish_position)
            wins[did] += r.finish_position == 1

    # same order as the season standings: points, then average finish with DNFs counted
    avg = lambda did: sum(classified[did]) / len(classified[did]) if classified[did] else 1e9
    names = {s.driver_id: (s.driver.last_name or "", s.driver.first_name or "") for s in seats}
    raced = {s.driver_id for s in seats if form[s.driver_id]}
    order = sorted(raced, key=lambda did: (-points[did], avg(did), *names[did], did))
    position = {did: i + 1 for i, did in enumerate(order)}

    def entry(seat):
        d, did = seat.driver, seat.driver_id
        c = career.get(did, {})
        return {
            "id": did,
            "first_name": d.first_name,
            "last_name": d.last_name,
            "profile_image": d.profile_image,
            "human": d.human,
            "reserve": seat.is_reserve,
            "position": position.get(did),
            "points": points[did],
            "wins": wins[did],
            "best": min(finishes[did], default=None),
            "form": form[did][-FORM_LEN:],
            "career": {k: c.get(k, 0) for k in ("seasons", "starts", "wins", "podiums", "titles")},
        }

    def h2h(a, b):
        both = [p for p in race_pos.values() if a in p and b in p]
        return [sum(p[a] < p[b] for p in both), sum(p[a] > p[b] for p in both)]

    by_team = defaultdict(list)
    for s in seats:
        if form[s.driver_id] or not s.is_reserve:
            by_team[s.team_season_id].append(s)
    teams = []
    for group in by_team.values():
        group.sort(key=lambda s: position.get(s.driver_id, 999))
        ts = group[0].team_season
        a, b = group[0].driver_id, group[1].driver_id if len(group) > 1 else None
        teams.append({
            "team": _team(ts),
            "drivers": [entry(s) for s in group],
            "h2h": h2h(a, b) if b else None,
        })
    teams.sort(key=lambda t: t["drivers"][0]["position"] or 999)

    humans = sorted(({**entry(s), "team": _team(s.team_season)} for s in seats if s.driver.human),
                    key=lambda e: e["position"] or 999)

    in_season = {s.driver_id for s in seats}
    alumni = [
        {
            "id": d["id"], "first_name": d["first_name"], "last_name": d["last_name"], "human": d["human"],
            "first": min(map(int, d["season_positions"])), "last": max(map(int, d["season_positions"])),
            "starts": d["starts"], "wins": d["wins"], "points": d["points"], "titles": d["titles"],
            "best": min(d["season_positions"].values()),
        }
        for d in hof["drivers"] if d["id"] not in in_season and d["starts"] and d["season_positions"]
    ]
    played = {r.race_id for r in results}
    last = Race.objects.filter(id__in=played).order_by("-round").values_list("round", flat=True).first()
    return {
        "season_id": season_id,
        "live": Race.objects.filter(season_id=season_id).exclude(id__in=played).exists(),
        "round": last,
        "humans": humans,
        "teams": teams,
        "alumni": sorted(alumni, key=lambda a: -a["points"]),
    }


class DriversGridView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        payload = cache.get(key_drivers_grid())
        if payload is None:
            payload = build_drivers_grid()
            cache.set(key_drivers_grid(), payload, timeout=CACHE_TTL)
        return Response(payload)
