import { useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LangText } from "@/components/values/lang-text"
import { useProjects } from "@/hooks/use-projects"
import { usePinProfile } from "@/hooks/use-records"
import { toProblem } from "@/lib/api-errors"
import { canManage } from "@/lib/roles"

/** Choose a visible profile project and one of its releases; the API re-checks all records (409 lists those that do not fit). */
function PinDialog({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState(project.pinned_profile?.project ?? "")
  const [version, setVersion] = useState(project.pinned_profile?.version ?? "")
  const profiles = useProjects("profile")
  const releases = useQuery({ ...listReleasesOptions({ path: { slug: profile } }), enabled: Boolean(profile) })
  const pin = usePinProfile(project.slug)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    pin.mutate({ profile, version }, { onSuccess: () => setOpen(false) })
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); pin.reset() }}>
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
          {profiles.data && !profiles.data.length && <p className="text-sm text-muted-foreground">{t("pin.noProfiles")}</p>}
          <div className="grid gap-1">
            <Label htmlFor="pin-profile">{t("pin.profile")}</Label>
            <Select value={profile} onValueChange={(next) => { setProfile(next); setVersion("") }}>
              <SelectTrigger id="pin-profile"><SelectValue placeholder={t("recordForm.choose")} /></SelectTrigger>
              <SelectContent>
                {(profiles.data ?? []).map((p) => (
                  <SelectItem key={p.slug} value={p.slug}><LangText value={p.title} /> <span className="font-mono text-muted-foreground">({p.slug})</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="pin-version">{t("pin.version")}</Label>
            <Select value={version} onValueChange={setVersion} disabled={!profile}>
              <SelectTrigger id="pin-version"><SelectValue placeholder={t("recordForm.choose")} /></SelectTrigger>
              <SelectContent>
                {(releases.data ?? []).map((r) => <SelectItem key={r.version} value={r.version}>{r.version}</SelectItem>)}
              </SelectContent>
            </Select>
            {profile && releases.data && !releases.data.length && <p className="text-xs text-muted-foreground">{t("pin.noReleases")}</p>}
          </div>
          {pin.error && <ProblemAlert problem={toProblem(pin.error)} />}
          <DialogFooter>
            <Button type="submit" disabled={!profile || !version || pin.isPending}>{t("pin.submit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The pinned profile of a documentation project, with the pin dialog for owners. */
export function PinnedProfile({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const pinned = project.pinned_profile
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
      <span className="text-muted-foreground">{t("pin.pinned")}</span>
      {pinned ? (
        <span><LangText value={pinned.title} /> <span className="font-mono text-muted-foreground">{pinned.version}</span></span>
      ) : <span>{t("pin.none")}</span>}
      {canManage(project) && <PinDialog project={project} />}
    </section>
  )
}
