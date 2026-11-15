import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { useDeleteResource } from "@/hooks/use-resources"
import { useRemoveReused } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"

/** The entries of this project that still refer to the deleted one (409 `resource.referenced` lists their codes in `errors`). */
function referrersOf(error: unknown): string[] {
  if (!error || typeof error !== "object") return []
  const { code, errors } = error as { code?: unknown; errors?: unknown }
  return code === "resource.referenced" && Array.isArray(errors)
    ? errors.filter((e): e is string => typeof e === "string")
    : []
}

type Props = {
  slug: string
  localId: string
  refs: RefHandler
  onClose: () => void
  onDeleted: () => void
  /** Remove a copy taken from this built-on data model (slug) instead of deleting an own entry (WP-119). */
  reusedFrom?: string
}

/**
 * Deletes an entry after confirmation, or removes a taken copy. The server refuses published entries (`resource.released`, D1: the
 * action is always offered) and entries other entries of this project still refer to; those are listed by label and open on click
 * (for a copy with a plain "change or remove them first" instead of the advice to mark it as no longer in use).
 */
export function DeleteResourceDialog({ slug, localId, refs, onClose, onDeleted, reusedFrom }: Props) {
  const { t } = useTranslation()
  const deletion = useDeleteResource(slug)
  const removal = useRemoveReused(slug)
  const mutation = reusedFrom ? removal : deletion
  const texts = reusedFrom ? "buildsOn.remove" : "resources.delete"
  const referrers = referrersOf(mutation.error)
  const problem = mutation.error && !(reusedFrom && referrers.length) ? toProblem(mutation.error) : null
  const openReferrer: RefHandler = {
    label: refs.label,
    open: (id) => {
      onClose()
      refs.open(id)
    },
  }
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(`${texts}.title`)}</AlertDialogTitle>
          <AlertDialogDescription>{t(`${texts}.description`)}</AlertDialogDescription>
        </AlertDialogHeader>
        {problem && <ProblemAlert problem={referrers.length > 0 ? { ...problem, details: [] } : problem} />}
        {referrers.length > 0 && (
          <section className="grid gap-1 text-sm">
            <h3 className="font-medium">{t(`${texts}.referrers`)}</h3>
            <ul className="grid gap-1">
              {referrers.map((id) => (
                <li key={id}>
                  <PropertyValue value={{ ref: id }} refs={openReferrer} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={mutation.isPending || referrers.length > 0}
            onClick={(event) => {
              event.preventDefault()
              if (reusedFrom) removal.mutate({ source: reusedFrom, uri: localId }, { onSuccess: onDeleted })
              else deletion.mutate(localId, { onSuccess: onDeleted })
            }}
          >
            {t(`${texts}.confirm`)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
