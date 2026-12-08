from collections import defaultdict

from django.core.cache import cache
from django.http import JsonResponse
from django.db.models import Sum, Count, Case, When, Value, IntegerField, Q, F
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Team
from entries.models import TeamSeason, DriverSeason
from results.models import RaceResult
from seasons.models import Season
from results.api.views.utils import points_case, fl_bonus_case, serialize_driver
from results.cache import CACHE_TTL, key_team_detail, key_teams_homepage
from results.models import Race
from results.scoring import points_for_result


def _serialize_team_lite(team, ts=None):
    return {
        "id": team.id,
        "name": team.team_name,
        "logo_image": team.team_img,
        "display_name": (ts.display_name if ts and ts.display_name else team.team_name),
        "color": (ts.color if ts else "") or "",
    }


def list_teams(request):
    data = list(Team.objects.values("id", "team_name", "country", "founded", "team_img"))
    return JsonResponse({"teams": data})


class TeamDetailView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, team_id: int, *args, **kwargs):
        ck = key_team_detail(team_id)
        cached = cache.get(ck)
        if cached is not None:
            return Response(cached)

        team = get_object_or_404(Team, pk=team_id)

        # Career totals across all seasons
        career_rr = RaceResult.objects.filter(driver_season__team_season__team_id=team_id)
        career_agg = career_rr.aggregate(
            base_points=Coalesce(Sum(points_case(prefix="")), 0),
            fl_points=Coalesce(Sum(fl_bonus_case(prefix="")), 0),
            wins=Count(Case(When(finish_position=1, then=1), output_field=IntegerField())),
            podiums=Count(Case(
                When(finish_position__isnull=False, finish_position__lte=3, then=1),
                output_field=IntegerField(),
            )),
            poles=Count(Case(When(pole_position=True, then=1), output_field=IntegerField())),
            fastest_laps=Count(Case(When(fastest_lap=True, then=1), output_field=IntegerField())),
            dotds=Count(Case(When(dotd=True, then=1), output_field=IntegerField())),
            races=Count("id"),
        )
        career_points = int(career_agg["base_points"]) + int(career_agg["fl_points"])
        unique_drivers = (
            DriverSeason.objects
            .filter(team_season__team_id=team_id)
            .values("driver_id")
            .distinct()
            .count()
        )

        # Season history
        team_seasons = (
            TeamSeason.objects
            .filter(team_id=team_id)
            .select_related("season", "team")
            .order_by("-season_id")
        )

        seasons_data = []
        for ts in team_seasons:
            ts_rr = RaceResult.objects.filter(driver_season__team_season=ts)
            ts_agg = ts_rr.aggregate(
                base_points=Coalesce(Sum(points_case(prefix="")), 0),
                fl_points=Coalesce(Sum(fl_bonus_case(prefix="")), 0),
                wins=Count(Case(When(finish_position=1, then=1), output_field=IntegerField())),
                podiums=Count(Case(
                    When(finish_position__isnull=False, finish_position__lte=3, then=1),
                    output_field=IntegerField(),
                )),
                poles=Count(Case(When(pole_position=True, then=1), output_field=IntegerField())),
                fastest_laps=Count(Case(When(fastest_lap=True, then=1), output_field=IntegerField())),
                races=Count("id"),
            )
            season_pts = int(ts_agg["base_points"]) + int(ts_agg["fl_points"])

            # Championship position: count teams with more points this season
            teams_ahead = (
                RaceResult.objects
                .filter(race__season=ts.season)
                .exclude(driver_season__team_season=ts)
                .annotate(pts_row=points_case(prefix="") + fl_bonus_case(prefix=""))
                .values("driver_season__team_season_id")
                .annotate(team_pts=Sum("pts_row"))
                .filter(team_pts__gt=season_pts)
                .count()
            )
            champ_pos = teams_ahead + 1

            # Drivers this season with their points
            driver_seasons = (
                DriverSeason.objects
                .filter(team_season=ts)
                .select_related("driver")
                .annotate(
                    base_pts=Coalesce(Sum(points_case()), 0),
                    fl_pts=Coalesce(Sum(fl_bonus_case()), 0),
                )
                .annotate(drv_points=F("base_pts") + F("fl_pts"))
                .order_by("-drv_points")
            )

            drivers_list = []
            for ds in driver_seasons:
                drivers_list.append({
                    **serialize_driver(ds.driver),
                    "points": int(ds.drv_points or 0),
                    "driver_season_id": ds.id,
                })

            seasons_data.append({
                "season": {"id": ts.season_id},
                "display_name": ts.display_name or team.team_name,
                "color": ts.color or "",
                "points": season_pts,
                "wins": int(ts_agg["wins"]),
                "podiums": int(ts_agg["podiums"]),
                "poles": int(ts_agg["poles"]),
                "fastest_laps": int(ts_agg["fastest_laps"]),
                "races": int(ts_agg["races"]),
                "champ_pos": champ_pos,
                "drivers": drivers_list,
            })

        # Best driver: highest total points across all seasons for this team
        driver_totals: dict = defaultdict(lambda: {"points": 0, "driver_data": None})
        for season in seasons_data:
            for d in season["drivers"]:
                did = d["id"]
                driver_totals[did]["points"] += d["points"]
                if driver_totals[did]["driver_data"] is None:
                    driver_totals[did]["driver_data"] = d

        best_driver = None
        if driver_totals:
            best = max(driver_totals.values(), key=lambda x: x["points"])
            if best["driver_data"]:
                wins_row = (
                    RaceResult.objects
                    .filter(
                        driver_season__team_season__team_id=team_id,
                        driver_season__driver_id=best["driver_data"]["id"],
                        finish_position=1,
                    )
                    .count()
                )
                best_driver = {
                    **best["driver_data"],
                    "team_points": best["points"],
                    "team_wins": wins_row,
                }

        # Best season: lowest championship position, tiebreak on most points
        best_season = None
        if seasons_data:
            best_s = min(seasons_data, key=lambda s: (s["champ_pos"], -s["points"]))
            best_season = {
                "season_id": best_s["season"]["id"],
                "champ_pos": best_s["champ_pos"],
                "points": best_s["points"],
                "display_name": best_s["display_name"],
            }

        data = {
            "team": {
                "id": team.id,
                "name": team.team_name,
                "country": team.country or "",
                "founded": team.founded,
                "logo_image": team.team_img,
            },
            "career": {
                "points": career_points,
                "wins": int(career_agg["wins"]),
                "podiums": int(career_agg["podiums"]),
                "poles": int(career_agg["poles"]),
                "fastest_laps": int(career_agg["fastest_laps"]),
                "dotds": int(career_agg["dotds"]),
                "races": int(career_agg["races"]),
                "seasons": len(seasons_data),
                "drivers": unique_drivers,
            },
            "seasons": seasons_data,
            "best_driver": best_driver,
            "best_season": best_season,
        }
        cache.set(ck, data, timeout=CACHE_TTL)
        return Response(data)


class TeamsHomepageView(APIView):
    """
    GET /api/teams/homepage/
    Everything the teams index needs, computed in one pass over all results:
      - seasons: constructors champion per season (the live season counts as no title)
      - current: the latest season's constructors standings with drivers
      - teams: all-time totals, constructors finish per season and the seats each season
      - records: team records with the next best
    """
    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        data = cache.get(key_teams_homepage())
        if data is None:
            data = build_teams_homepage()
            cache.set(key_teams_homepage(), data, timeout=CACHE_TTL)
        return Response(data)


def build_teams_homepage():
    rows = list(
        RaceResult.objects.select_related(
            "race", "driver_season__driver", "driver_season__team_season__team"
        )
    )
    played = {r.race_id for r in rows}
    latest = max((r.race.season_id for r in rows), default=None)
    live = latest if latest and Race.objects.filter(season_id=latest).exclude(id__in=played).exists() else None
    total_races = Race.objects.filter(season_id=live).count() if live else 0

    teams, latest_ts = {}, {}
    ts_stats = defaultdict(lambda: {"points": 0, "wins": 0, "podiums": 0, "poles": 0, "races": set(), "human_wins": 0, "drivers": {}})
    for r in rows:
        ts = r.driver_season.team_season
        tid, s = ts.team_id, r.race.season_id
        teams[tid] = ts.team
        if s >= latest_ts.get(tid, (0, None))[0]:
            latest_ts[tid] = (s, ts)
        st = ts_stats[(tid, s)]
        pts = points_for_result(r)
        st["points"] += pts
        st["races"].add(r.race_id)
        d = r.driver_season.driver
        seat = st["drivers"].setdefault(d.id, {"id": d.id, "name": f"{d.first_name} {d.last_name}".strip(),
                                                "first_name": d.first_name, "last_name": d.last_name, "human": d.human, "points": 0})
        seat["points"] += pts
        if r.finish_position == 1:
            st["wins"] += 1
            st["human_wins"] += int(d.human)
        if r.finish_position is not None and r.finish_position <= 3:
            st["podiums"] += 1
        st["poles"] += int(r.pole_position)

    seasons_list = sorted({s for _, s in ts_stats})
    positions, seasons = defaultdict(dict), []
    for s in seasons_list:
        order = sorted((tid for tid, s2 in ts_stats if s2 == s),
                       key=lambda tid: (-ts_stats[(tid, s)]["points"], -ts_stats[(tid, s)]["wins"]))
        for i, tid in enumerate(order):
            positions[tid][s] = i + 1
        champ, runner = order[0], order[1] if len(order) > 1 else None
        seasons.append({
            "season_id": s,
            "live": s == live,
            "champion": _serialize_team_lite(teams[champ], latest_ts[champ][1]),
            "points": ts_stats[(champ, s)]["points"],
            "margin": ts_stats[(champ, s)]["points"] - (ts_stats[(runner, s)]["points"] if runner else 0),
            "runner_up": _serialize_team_lite(teams[runner], latest_ts[runner][1]) if runner else None,
            "wins": ts_stats[(champ, s)]["wins"],
        })

    def seats(tid, s):
        return sorted(ts_stats[(tid, s)]["drivers"].values(), key=lambda d: -d["points"]) if (tid, s) in ts_stats else []

    current = []
    if latest:
        order = sorted((tid for tid, s in ts_stats if s == latest), key=lambda tid: positions[tid][latest])
        lead = ts_stats[(order[0], latest)]["points"] if order else 0
        for tid in order:
            st = ts_stats[(tid, latest)]
            current.append({
                **_serialize_team_lite(teams[tid], latest_ts[tid][1]),
                "position": positions[tid][latest],
                "points": st["points"],
                "gap": lead - st["points"],
                "wins": st["wins"],
                "podiums": st["podiums"],
                "drivers": seats(tid, latest),
            })

    out_teams = []
    for tid, team in teams.items():
        mine = [ts_stats[(tid, s)] for s in seasons_list if (tid, s) in ts_stats]
        out_teams.append({
            **_serialize_team_lite(team, latest_ts[tid][1]),
            "seasons": len(mine),
            "races": len(set().union(*(m["races"] for m in mine))),
            "titles": sum(1 for x in seasons if not x["live"] and x["champion"]["id"] == tid),
            "wins": sum(m["wins"] for m in mine),
            "podiums": sum(m["podiums"] for m in mine),
            "poles": sum(m["poles"] for m in mine),
            "points": sum(m["points"] for m in mine),
            "human_wins": sum(m["human_wins"] for m in mine),
            "drivers": len(set().union(*(m["drivers"].keys() for m in mine))),
            "season_positions": positions[tid],
            "seats": {s: seats(tid, s) for s in seasons_list if (tid, s) in ts_stats},
        })
    out_teams.sort(key=lambda t: (-t["titles"], -t["points"]))

    return {
        "live_season": live,
        "live_races": {"played": len({r.race_id for r in rows if r.race.season_id == live}), "total": total_races} if live else None,
        "seasons": seasons,
        "current": current,
        "teams": out_teams,
        "records": _team_records(out_teams, ts_stats, teams, latest_ts),
    }


def _team_records(out_teams, ts_stats, teams, latest_ts):
    lite = lambda tid: _serialize_team_lite(teams[tid], latest_ts[tid][1])
    short = lambda tid: lite(tid)["display_name"]
    recs = []

    def career(label, field):
        ranked = sorted(out_teams, key=lambda t: -t[field])
        if not ranked or not ranked[0][field]:
            return
        nxt = ranked[1] if len(ranked) > 1 and ranked[1][field] else None
        recs.append({"label": label, "value": str(ranked[0][field]), "team": lite(ranked[0]["id"]), "detail": "",
                     "next": f"{nxt['display_name']} · {nxt[field]}" if nxt else ""})

    def season_best(label, field):
        ranked = sorted(((st[field], s, tid) for (tid, s), st in ts_stats.items()), reverse=True)
        if not ranked or not ranked[0][0]:
            return
        v, s, tid = ranked[0]
        ties = [f"S{s2}" for v2, s2, t2 in ranked if v2 == v and t2 == tid]
        other = next(((v2, s2, t2) for v2, s2, t2 in ranked if t2 != tid), None)
        recs.append({"label": label, "value": str(v), "team": lite(tid), "detail": " and ".join(sorted(ties)),
                     "next": f"{short(other[2])} S{other[1]} · {other[0]}" if other else ""})

    career("Constructors titles", "titles")
    season_best("Wins in a season", "wins")
    season_best("Points in a season", "points")
    career("Human wins in one car", "human_wins")
    season_best("Podiums in a season", "podiums")
    return recs
