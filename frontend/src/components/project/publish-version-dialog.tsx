import { useId, useState, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { usePublishVersion } from "@/hooks/use-profile"
import { toProblem } from "@/lib/api-errors"

/** Publish a version (release) of any project; a published version is fixed (ADR-0004). */
export function PublishVersionDialog({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [version, setVersion] = useState("")
  const publish = usePublishVersion(slug)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    publish.mutate(version.trim(), { onSuccess: () => { setOpen(false); setVersion("") } })
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); publish.reset() }}>
      <DialogTrigger asChild><Button size="sm">{t("publish.button")}</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("publish.title")}</DialogTitle>
            <DialogDescription>{t("publish.description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1">
            <Label htmlFor={`${id}-version`}>{t("publish.version")}</Label>
            <Input id={`${id}-version`} value={version} maxLength={50} placeholder={t("publish.versionHint")}
              onChange={(e) => setVersion(e.target.value)} />
          </div>
          {publish.error && <ProblemAlert problem={toProblem(publish.error)} />}
          <DialogFooter>
            <Button type="submit" disabled={!version.trim() || publish.isPending}>{t("publish.submit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
