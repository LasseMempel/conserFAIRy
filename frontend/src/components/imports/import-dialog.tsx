import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ImportFlow } from "@/components/imports/import-flow"
import type { ImportKind } from "@/hooks/use-import"

/** Import one file of `kind` as a new project; opens the project page afterwards. */
export function ImportDialog({ kind }: { kind: ImportKind }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{t(`imports.trigger.${kind}`)}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(`imports.title.${kind}`)}</DialogTitle>
          <DialogDescription>{t("imports.description")}</DialogDescription>
        </DialogHeader>
        {open && (
          <ImportFlow kind={kind} onImported={({ project }) => {
            setOpen(false)
            navigate(`/p/${project.slug}`)
          }} />
        )}
      </DialogContent>
    </Dialog>
  )
}
