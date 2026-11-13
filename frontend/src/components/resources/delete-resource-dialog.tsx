import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { useDeleteResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"

/** The entries of this project that still refer to the deleted one (409 `resource.referenced` lists their codes in `errors`). */
function referrersOf(error: unknown): string[] {
  if (!error || typeof error !== "object") return []
  const { code, errors } = error as { code?: unknown; errors?: unknown }
  return code === "resource.referenced" && Array.isArray(errors) ? errors.filter((e): e is string => typeof e === "string") : []
}

type Props = { slug: string; localId: string; refs: RefHandler; onClose: () => void; onDeleted: () => void }

/**
 * Deletes an entry after confirmation. The server refuses published entries (`resource.released`, D1: the action is always offered)
 * and entries other entries of this project still refer to; those are listed by label and open on click.
 */
export function DeleteResourceDialog({ slug, localId, refs, onClose, onDeleted }: Props) {
  const { t } = useTranslation()
  const mutation = useDeleteResource(slug)
  const referrers = referrersOf(mutation.error)
  const problem = mutation.error ? toProblem(mutation.error) : null
  const openReferrer: RefHandler = { label: refs.label, open: (id) => { onClose(); refs.open(id) } }
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("resources.delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("resources.delete.description")}</AlertDialogDescription>
        </AlertDialogHeader>
        {problem && <ProblemAlert problem={referrers.length > 0 ? { ...problem, details: [] } : problem} />}
        {referrers.length > 0 && (
          <section className="grid gap-1 text-sm">
            <h3 className="font-medium">{t("resources.delete.referrers")}</h3>
            <ul className="grid gap-1">
              {referrers.map((id) => <li key={id}><PropertyValue value={{ ref: id }} refs={openReferrer} /></li>)}
            </ul>
          </section>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={mutation.isPending || referrers.length > 0} onClick={(event) => {
            event.preventDefault()
            mutation.mutate(localId, { onSuccess: onDeleted })
          }}>
            {t("resources.delete.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
