from django.db import migrations
from django.db.models import F


def repoint(apps, schema_editor):
    """Move every seat that points at another season's team entry onto the same team's entry for its own season."""
    DriverSeason = apps.get_model("entries", "DriverSeason")
    TeamSeason = apps.get_model("entries", "TeamSeason")
    for ds in DriverSeason.objects.exclude(team_season__season_id=F("season_id")).select_related("team_season"):
        old = ds.team_season
        ds.team_season, _ = TeamSeason.objects.get_or_create(
            season_id=ds.season_id, team_id=old.team_id,
            defaults={"display_name": old.display_name, "color": old.color},
        )
        ds.save(update_fields=["team_season"])


class Migration(migrations.Migration):
    dependencies = [("entries", "0003_alter_driverseason_unique_together")]
    operations = [migrations.RunPython(repoint, migrations.RunPython.noop)]
