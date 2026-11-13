import { useTranslation } from "react-i18next"
import { ConflictDialog } from "@/components/conflict-dialog"
import { ProblemAlert } from "@/components/problem-alert"
import { staleResource, type useMoveResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"

/** What a move left to say: the notice "Moved X under Y" (no undo, D3), a refusal (e.g. a cycle), or the conflict dialog when the entry
 * changed meanwhile (409; the tree is already fetched again, so both answers just close it). */
export function MoveFeedback({ notice, mutation }: { notice?: string | null; mutation: ReturnType<typeof useMoveResource> }) {
  const { t } = useTranslation()
  const conflict = staleResource(mutation.error)
  return (
    <>
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {mutation.error && !conflict && <ProblemAlert problem={toProblem(mutation.error)} />}
      {conflict && (
        <ConflictDialog title={t("resources.form.conflictTitle")} description={t("resources.move.conflictDescription")}
          onKeepEditing={() => mutation.reset()} onReload={() => mutation.reset()} />
      )}
    </>
  )
}
