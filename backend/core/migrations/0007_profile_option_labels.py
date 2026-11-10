"""WP-069: profile options become `{value, label}` (labels from the shapes); release snapshots stay as they are (read by `field_options`)."""
from django.db import migrations


def forwards(apps, schema_editor):
    Profile = apps.get_model("core", "Profile")
    for profile in Profile.objects.all():
        changed = False
        for field in profile.fields:
            if any(isinstance(o, str) for o in field.get("options") or []):
                field["options"] = [{"value": o, "label": {}} if isinstance(o, str) else o for o in field["options"]]
                changed = True
        if changed:
            profile.save(update_fields=["fields"])


def backwards(apps, schema_editor):
    Profile = apps.get_model("core", "Profile")
    for profile in Profile.objects.all():
        for field in profile.fields:
            if field.get("options"):
                field["options"] = [o["value"] if isinstance(o, dict) else o for o in field["options"]]
        profile.save(update_fields=["fields"])


class Migration(migrations.Migration):
    dependencies = [("core", "0006_profiles")]
    operations = [migrations.RunPython(forwards, backwards)]
