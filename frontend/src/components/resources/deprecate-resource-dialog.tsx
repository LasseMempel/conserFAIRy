import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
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
import { RefInput } from "@/components/resources/edit/ref-input"
import type { RefHandler } from "@/components/resources/property-value"
import { staleResource, useDeprecateResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import type { Ref } from "@/lib/resource-form"
import type { Tree } from "@/lib/tree"

type Props = { slug: string; resource: ResourceOut; tree?: Tree; refs: RefHandler; onClose: () => void }

/**
 * Marks an entry as no longer in use, optionally naming its replacement: an entry of this project or a web address (ADR-0004).
 * The dialog keeps the version it was opened at (ADR-0024); a newer one meets the conflict dialog, "Reload" takes the newer base.
 */
export function DeprecateResourceDialog({ slug, resource, tree, refs, onClose }: Props) {
  const { t } = useTranslation()
  const localId = resource.local_id ?? ""
  const [replacement, setReplacement] = useState<Ref | null>((resource.replaced_by as Ref | null) ?? null)
  const [base, setBase] = useState(resource.updated_at)
  const mutation = useDeprecateResource(slug)
  const conflict = staleResource(mutation.error)
  const submit = () => mutation.mutate({ localId, replacedBy: replacement, updatedAt: base }, { onSuccess: onClose })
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
          <RefInput
            label={t("resources.deprecate.replacement")}
            value={replacement}
            multi={false}
            onChange={(next) => setReplacement(next as Ref | null)}
            tree={tree}
            refs={refs}
            self={localId}
          />
        </fieldset>
        {mutation.error && !conflict && <ProblemAlert problem={toProblem(mutation.error)} />}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" disabled={mutation.isPending} onClick={submit}>
            {t("resources.deprecate.confirm")}
          </Button>
        </DialogFooter>
        {conflict && (
          <ConflictDialog
            title={t("resources.form.conflictTitle")}
            description={t("resources.deprecate.conflictDescription")}
            onKeepEditing={() => mutation.reset()}
            onReload={() => {
              setBase(conflict.updated_at)
              mutation.reset()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
