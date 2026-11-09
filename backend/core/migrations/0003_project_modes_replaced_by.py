"""WP-027 (ADR-0020): project modes, stored namespace/uri, replaced_by as a reference mirrored as a link."""
from django.db import migrations, models

ORIGINS = {"native": "new", "uploaded": "frozen"}
IS_REPLACED_BY = "http://purl.org/dc/terms/isReplacedBy"


def _is_absolute(value: str) -> bool:
    return value.startswith(("http://", "https://", "urn:"))


def forward(apps, schema_editor):
    Project = apps.get_model("core", "Project")
    Resource = apps.get_model("core", "Resource")
    ResourceLink = apps.get_model("core", "ResourceLink")
    for old, new in ORIGINS.items():
        Project.objects.filter(origin=old).update(origin=new)
    links = []
    for resource in Resource.objects.filter(replaced_by_old__isnull=False).select_related("replaced_by_old"):
        target = resource.replaced_by_old
        resource.replaced_by = {"ref": target.local_id}
        resource.save(update_fields=["replaced_by"])
        uri = target.local_id if _is_absolute(target.local_id or "") else ""
        links.append(ResourceLink(source=resource, property=IS_REPLACED_BY, target=target, target_uri=uri))
    ResourceLink.objects.bulk_create(links)


def backward(apps, schema_editor):
    Project = apps.get_model("core", "Project")
    Resource = apps.get_model("core", "Resource")
    ResourceLink = apps.get_model("core", "ResourceLink")
    for old, new in ORIGINS.items():
        Project.objects.filter(origin=new).update(origin=old)
    Project.objects.filter(origin__in=["continued", "reused"]).update(origin="native")
    for resource in Resource.objects.filter(replaced_by__has_key="ref"):
        target = Resource.objects.filter(project=resource.project, local_id=resource.replaced_by["ref"]).first()
        resource.replaced_by_old = target
        resource.save(update_fields=["replaced_by_old"])
    ResourceLink.objects.filter(property=IS_REPLACED_BY).delete()


class Migration(migrations.Migration):
    dependencies = [("core", "0002_resources_links")]

    operations = [
        migrations.AddField("project", "namespace", models.TextField(blank=True, null=True)),
        migrations.AddField("project", "uri", models.TextField(blank=True, null=True)),
        migrations.AlterField(
            "project", "origin",
            models.CharField(
                choices=[("new", "New"), ("frozen", "Frozen"), ("continued", "Continued"), ("reused", "Reused"),
                         ("native", "Native"), ("uploaded", "Uploaded")],
                default="new", max_length=20,
            ),
        ),
        migrations.RenameField("resource", "replaced_by", "replaced_by_old"),
        migrations.AddField("resource", "replaced_by", models.JSONField(blank=True, null=True)),
        migrations.RunPython(forward, backward),
        migrations.RemoveField("resource", "replaced_by_old"),
        migrations.AlterField(
            "project", "origin",
            models.CharField(
                choices=[("new", "New"), ("frozen", "Frozen"), ("continued", "Continued"), ("reused", "Reused")],
                default="new", max_length=20,
            ),
        ),
    ]
