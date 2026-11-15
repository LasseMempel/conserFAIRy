import { useId, useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { listReleasesOptions } from "@/api/app/@tanstack/react-query.gen"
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
import { usePublishVersion } from "@/hooks/use-profile"
import { needsAlert, toProblem, withoutFields } from "@/lib/api-errors"
import { isValidVersion, nextVersion } from "@/lib/versions"

/** Publish a version (release) of any project; a published version is fixed (ADR-0004). The next number after the latest version
 * is suggested; the format is checked with the server's pattern before sending, and a refused version is shown at the field. */
export function PublishVersionDialog({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [version, setVersion] = useState("")
  const releases = useQuery(listReleasesOptions({ path: { slug } }))
  const publish = usePublishVersion(slug)
  const trimmed = version.trim()
  const problem = publish.error ? withoutFields(toProblem(publish.error), ["version"]) : null
  const error =
    problem?.fields.version ??
    (trimmed && !isValidVersion(trimmed) ? t("errors.release.version_invalid", { version: trimmed }) : undefined)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!isValidVersion(trimmed)) return
    publish.mutate(trimmed, {
      onSuccess: () => {
        setOpen(false)
        setVersion("")
      },
    })
  }
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    publish.reset()
    if (next) setVersion(releases.data ? nextVersion(releases.data.at(-1)?.version) : "")
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm">{t("publish.button")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("publish.title")}</DialogTitle>
            <DialogDescription>{t("publish.description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-version`}>{t("publish.version")}</Label>
            <Input
              id={`${id}-version`}
              value={version}
              maxLength={50}
              placeholder={t("publish.versionHint")}
              aria-invalid={Boolean(error)}
              aria-describedby={`${id}-format`}
              onChange={(e) => {
                setVersion(e.target.value)
                publish.reset()
              }}
            />
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <p id={`${id}-format`} className="text-xs text-muted-foreground">
              {t("publish.format")}
            </p>
          </div>
          {problem && needsAlert(problem) && <ProblemAlert problem={problem} />}
          <DialogFooter>
            <Button type="submit" disabled={!trimmed || Boolean(error) || publish.isPending}>
              {t("publish.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
