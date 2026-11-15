import { useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { FitReportOut, ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { FitReport } from "@/components/records/fit-report"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LangText } from "@/components/values/lang-text"
import { useProjects } from "@/hooks/use-projects"
import { usePinProfile } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { canManage } from "@/lib/roles"

/** Choose a visible profile project and one of its releases; first a dry run reports which records fit (WP-100), switching is
 * possible only when all do (the API re-checks and answers 409 otherwise). */
export function PinDialog({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState(project.pinned_profile?.project ?? "")
  const [version, setVersion] = useState(project.pinned_profile?.version ?? "")
  const profiles = useProjects("profile")
  const releases = useQuery({ ...listReleasesOptions({ path: { slug: profile } }), enabled: Boolean(profile) })
  const [report, setReport] = useState<FitReportOut | null>(null)
  const pin = usePinProfile(project.slug)
  const choose = (nextProfile: string, nextVersion: string) => {
    setProfile(nextProfile)
    setVersion(nextVersion)
    setReport(null)
    pin.reset()
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (report) pin.mutate({ profile, version }, { onSuccess: () => setOpen(false) })
    else pin.mutate({ profile, version, dry_run: true }, { onSuccess: (data) => setReport(data.report) })
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setReport(null)
        pin.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant={project.pinned_profile ? "outline" : "default"}>
          {project.pinned_profile ? t("pin.change") : t("pin.pin")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("pin.title")}</DialogTitle>
            <DialogDescription>{t("pin.description")}</DialogDescription>
          </DialogHeader>
          {profiles.data && !profiles.data.length && (
            <p className="text-sm text-muted-foreground">{t("pin.noProfiles")}</p>
          )}
          <div className="grid gap-1">
            <Label htmlFor="pin-profile">{t("pin.profile")}</Label>
            <Select value={profile} onValueChange={(next) => choose(next, "")}>
              <SelectTrigger id="pin-profile">
                <SelectValue placeholder={t("recordForm.choose")} />
              </SelectTrigger>
              <SelectContent>
                {(profiles.data ?? []).map((p) => (
                  <SelectItem key={p.slug} value={p.slug}>
                    <LangText value={p.title} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="pin-version">{t("pin.version")}</Label>
            <Select value={version} onValueChange={(next) => choose(profile, next)} disabled={!profile}>
              <SelectTrigger id="pin-version">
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
            {profile && releases.data && !releases.data.length && (
              <p className="text-xs text-muted-foreground">{t("pin.noReleases")}</p>
            )}
          </div>
          {report && <FitReport report={report} />}
          {pin.error && <ProblemAlert problem={toProblem(pin.error)} />}
          <DialogFooter>
            <Button
              type="submit"
              disabled={!profile || !version || pin.isPending || (report !== null && report.not_fitting_total > 0)}
            >
              {report ? t("pin.submit") : t("pin.check")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The form version a documentation project documents with ("Form: KuR standard profile, version 0.3"), changeable by owners. */
export function PinnedProfile({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const pinned = project.pinned_profile
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-3 text-sm">
      {pinned ? (
        <span>
          <span className="font-medium">{t("pin.pinned")}:</span> <LangText value={pinned.title} />
          {t("pin.versionSuffix", { version: pinned.version })}
        </span>
      ) : (
        <span>{t("pin.none")}</span>
      )}
      {canManage(project) && <PinDialog project={project} />}
    </section>
  )
}
