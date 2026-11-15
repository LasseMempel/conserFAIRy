import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LangText } from "@/components/values/lang-text"
import { useProjects, type FormVersion } from "@/hooks/use-projects"
import { formOrder, RECOMMENDED_FORM } from "@/lib/forms"

/**
 * The form a new documentation project documents with (WP-071 B5): the instance's recommended form first, the newest published version preselected.
 * `value` is empty until a form with a version exists; the project can then still be created and choose its form later.
 */
export function FormVersionField({
  value,
  onChange,
}: {
  value: FormVersion | null
  onChange: (value: FormVersion | null) => void
}) {
  const { t } = useTranslation()
  const profiles = useProjects("profile")
  const sorted = formOrder(profiles.data ?? [])
  const [chosen, setChosen] = useState("")
  const profile = chosen || value?.profile || sorted[0]?.slug || ""
  const releases = useQuery({ ...listReleasesOptions({ path: { slug: profile } }), enabled: Boolean(profile) })
  const newest = releases.data?.at(-1)?.version
  useEffect(() => {
    if (profile && newest && !value) onChange({ profile, version: newest })
  }, [profile, newest, value, onChange])
  if (profiles.data && !profiles.data.length)
    return <p className="text-sm text-muted-foreground">{t("pin.noProfiles")}</p>
  return (
    <div className="grid gap-2">
      <div className="grid gap-1">
        <Label htmlFor="create-form">{t("pin.profile")}</Label>
        <Select
          value={profile}
          onValueChange={(next) => {
            setChosen(next)
            onChange(null)
          }}
        >
          <SelectTrigger id="create-form">
            <SelectValue placeholder={t("recordForm.choose")} />
          </SelectTrigger>
          <SelectContent>
            {sorted.map((p, index) => (
              <SelectItem key={p.slug} value={p.slug}>
                <LangText value={p.title} />
                {index === 0 &&
                  RECOMMENDED_FORM &&
                  p.effective_uri === RECOMMENDED_FORM &&
                  ` ${t("create.recommended")}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="create-form-version">{t("pin.version")}</Label>
        <Select
          value={value?.version ?? ""}
          disabled={!releases.data?.length}
          onValueChange={(version) => onChange({ profile, version })}
        >
          <SelectTrigger id="create-form-version" className="w-40">
            <SelectValue placeholder={t("recordForm.choose")} />
          </SelectTrigger>
          <SelectContent>
            {(releases.data ?? []).map((r) => (
              <SelectItem key={r.version} value={r.version}>
                {r.version}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {releases.data && !releases.data.length ? t("pin.noReleases") : t("create.formHint")}
        </p>
      </div>
    </div>
  )
}
