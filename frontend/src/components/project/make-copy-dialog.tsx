import { useId, useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
import type { ProjectDetailOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useMakeCopy } from "@/hooks/use-profile"
import { useSession } from "@/hooks/use-session"
import { toProblem } from "@/lib/api-errors"
import { isValidSlug } from "@/lib/slug"

/** Copy a published version of a profile into a new profile the caller owns (derive, ADR-0019); for logged-in users. */
export function MakeCopyDialog({ project }: { project: ProjectDetailOut }) {
  const { t } = useTranslation()
  const { isAuthenticated } = useSession()
  const navigate = useNavigate()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [version, setVersion] = useState("")
  const [slug, setSlug] = useState("")
  const [title, setTitle] = useState("")
  const releases = useQuery({ ...listReleasesOptions({ path: { slug: project.slug } }), enabled: open })
  const copy = useMakeCopy(project.slug)
  if (!isAuthenticated) return null
  const submit = (event: FormEvent) => {
    event.preventDefault()
    copy.mutate(
      { version, slug, title: title.trim() ? { en: title.trim() } : {} },
      {
        onSuccess: (created) => {
          setOpen(false)
          navigate(`/p/${created.slug}/form`)
        },
      }
    )
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        copy.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">{t("copy.button")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("copy.title")}</DialogTitle>
            <DialogDescription>{t("copy.description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-version`}>{t("copy.version")}</Label>
            <Select value={version} onValueChange={setVersion}>
              <SelectTrigger id={`${id}-version`}>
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
            {releases.data && !releases.data.length && (
              <p className="text-xs text-muted-foreground">{t("copy.noVersions")}</p>
            )}
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-slug`}>{t("copy.slug")}</Label>
            <Input
              id={`${id}-slug`}
              value={slug}
              maxLength={40}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-title`}>{t("copy.title_en")}</Label>
            <Input id={`${id}-title`} value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} />
          </div>
          {copy.error && <ProblemAlert problem={toProblem(copy.error)} />}
          <DialogFooter>
            <Button type="submit" disabled={!version || !isValidSlug(slug) || copy.isPending}>
              {t("copy.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
