import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { Ref } from "@/api/app/types.gen"
import { ConflictDialog } from "@/components/conflict-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Deprecate, Deprecation } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"

type Props = {
  initial: Deprecation
  deprecate: Deprecate
  /** The replacement field: the entry picker (terms, classes, properties) or the record picker (records). */
  children: (value: Ref | null, onChange: (next: Ref | null) => void) => ReactNode
  onClose: () => void
}

/**
 * Marks an entry or a record as no longer in use, optionally naming its replacement: one of this project, which then takes over
 * the project's links to it, or a web address (ADR-0031 § 4–5). The same dialog for every kind. It keeps the version it was
 * opened at (ADR-0024); a newer one meets the conflict dialog, "Reload" takes the newer base.
 */
export function DeprecateResourceDialog({ initial, deprecate, children, onClose }: Props) {
  const { t } = useTranslation()
  const [replacement, setReplacement] = useState<Ref | null>(initial.replacedBy)
  const [base, setBase] = useState(initial.updatedAt)
  const submit = () => deprecate.send({ replacedBy: replacement, updatedAt: base }, onClose)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("resources.deprecate.title")}</DialogTitle>
          <DialogDescription>{t("resources.deprecate.description")}</DialogDescription>
        </DialogHeader>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("resources.deprecate.replacement")}</legend>
          {children(replacement, setReplacement)}
        </fieldset>
        {Boolean(deprecate.error) && !deprecate.newer && <ProblemAlert problem={toProblem(deprecate.error)} />}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" disabled={deprecate.pending} onClick={submit}>
            {t("resources.deprecate.confirm")}
          </Button>
        </DialogFooter>
        {deprecate.newer && (
          <ConflictDialog
            title={t("resources.form.conflictTitle")}
            description={t("resources.deprecate.conflictDescription")}
            onKeepEditing={deprecate.reset}
            onReload={() => {
              setBase(deprecate.newer ?? base)
              deprecate.reset()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
