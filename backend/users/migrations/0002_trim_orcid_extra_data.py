"""WP-108 (Q6 P3): stored ORCID records keep only the iD block and the name. Reverse is a no-op (the data is gone)."""
from django.db import migrations

from users.adapters import kept_record


def trim(apps, schema_editor):
    SocialAccount = apps.get_model("socialaccount", "SocialAccount")
    for account in SocialAccount.objects.filter(provider="orcid").iterator():
        kept = kept_record(account.extra_data or {})
        if kept != account.extra_data:
            account.extra_data = kept
            account.save(update_fields=["extra_data"])


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0001_users"),
        ("socialaccount", "0006_alter_socialaccount_extra_data"),
    ]

    operations = [migrations.RunPython(trim, migrations.RunPython.noop)]
