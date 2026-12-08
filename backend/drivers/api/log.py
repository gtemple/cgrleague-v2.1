from django.core.cache import cache
from django.shortcuts import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from drivers.api.grid import _hof
from drivers.models import Driver
from results.api.views.hof_stats import NO_START
from results.cache import CACHE_TTL, key_driver_log
from results.models import Race, RaceResult


def build_driver_log(driver_id):
    """Every start of one driver, season by season (newest first), plus the live season's races still to run."""
    hof = _hof()
    me = next((d for d in hof["drivers"] if d["id"] == driver_id), None)
    positions = {int(k): v for k, v in (me or {}).get("season_positions", {}).items()}
    live = hof["live_season"]

    results = list(
        RaceResult.objects.filter(driver_season__driver_id=driver_id)
        .exclude(status__in=NO_START)
        .select_related("race__track", "driver_season__team_season__team")
        .order_by("race__season_id", "race__round", "race__is_sprint")
    )
    by_season = {}
    for r in results:
        s = by_season.setdefault(r.race.season_id, {"races": [], "team_season": None})
        s["team_season"] = r.driver_season.team_season  # the seat they last drove
        s["races"].append({
            "round": r.race.round,
            "sprint": r.race.is_sprint,
            "track": r.race.track.name,
            "finish": r.finish_position,
            "status": r.status,
            "pole": r.pole_position,
            "fastest_lap": r.fastest_lap,
        })

    if live in by_season:
        played = set(RaceResult.objects.filter(race__season_id=live).values_list("race_id", flat=True))
        for race in Race.objects.filter(season_id=live).exclude(id__in=played).select_related("track").order_by("round", "is_sprint"):
            by_season[live]["races"].append({
                "round": race.round, "sprint": race.is_sprint, "track": race.track.name,
                "finish": None, "status": None, "pole": False, "fastest_lap": False,
            })

    seasons = []
    for sid in sorted(by_season, reverse=True):
        ts = by_season[sid]["team_season"]
        seasons.append({
            "season_id": sid,
            "live": sid == live,
            "position": positions.get(sid),
            "team": {
                "id": ts.team_id,
                "display_name": ts.display_name or ts.team.team_name,
                "logo_image": ts.team.team_img,
                "color": ts.color or None,
            },
            "races": by_season[sid]["races"],
        })
    return {
        "driver_id": driver_id,
        "titles": (me or {}).get("titles", 0),
        "pole_first_season": hof["pole_first_season"],
        "seasons": seasons,
    }


class DriverLogView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, driver_id: int, *args, **kwargs):
        get_object_or_404(Driver, pk=driver_id)
        payload = cache.get(key_driver_log(driver_id))
        if payload is None:
            payload = build_driver_log(driver_id)
            cache.set(key_driver_log(driver_id), payload, timeout=CACHE_TTL)
        return Response(payload)
