import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ImportFlow } from "@/components/imports/import-flow"
import type { ImportKind } from "@/hooks/use-import"

/** Import one file of `kind` as a new project (opened from the import menu); opens the project page afterwards. */
export function ImportDialog({
  kind,
  open,
  onOpenChange,
}: {
  kind: ImportKind
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(`imports.title.${kind}`)}</DialogTitle>
          <DialogDescription>{t("imports.description")}</DialogDescription>
        </DialogHeader>
        {open && (
          <ImportFlow
            kind={kind}
            onImported={({ project }) => {
              onOpenChange(false)
              navigate(`/p/${project.slug}`)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
