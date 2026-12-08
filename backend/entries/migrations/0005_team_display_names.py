from django.db import migrations

RENAMES = {"Mclaren": "McLaren", "Visa Cash App Racing Bulls Formula One Team": "VCA RB"}


def rename(apps, schema_editor):
    Team = apps.get_model("teams", "Team")
    TeamSeason = apps.get_model("entries", "TeamSeason")
    for old, new in RENAMES.items():
        Team.objects.filter(team_name=old).update(team_name=new)
        TeamSeason.objects.filter(display_name=old).update(display_name=new)


def restore(apps, schema_editor):
    Team = apps.get_model("teams", "Team")
    TeamSeason = apps.get_model("entries", "TeamSeason")
    for old, new in RENAMES.items():
        Team.objects.filter(team_name=new).update(team_name=old)
        TeamSeason.objects.filter(display_name=new).update(display_name=old)


class Migration(migrations.Migration):
    dependencies = [("entries", "0004_fix_cross_season_seats"), ("teams", "0001_initial")]
    operations = [migrations.RunPython(rename, restore)]
