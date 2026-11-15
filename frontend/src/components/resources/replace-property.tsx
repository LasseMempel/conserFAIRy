import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import type { Attempt } from "@/components/resources/edit/entry-form"
import type { FieldContext } from "@/components/resources/edit/field-input"
import { ResourceForm } from "@/components/resources/edit/resource-form"
import { useDeprecateResource } from "@/hooks/use-resources"
import type { TermClasses } from "@/hooks/use-term-classes"
import { toProblem } from "@/lib/api-errors"

type Props = {
  slug: string
  old: ResourceOut
  attempt: Attempt
  context: FieldContext
  terms?: TermClasses
  /** The new property once the old one points to it, or null on cancel. */
  onDone: (localId: string | null) => void
}

/**
 * "Replace by a new property" (WP-124 D4): a published property keeps its kind, so a new one starts from what was entered (without the
 * reverse name, which stays with the old one); once it is saved, the old one is marked as no longer in use and replaced by it.
 */
export function ReplaceProperty({ slug, old, attempt, context, terms, onDone }: Props) {
  const { t } = useTranslation()
  const deprecate = useDeprecateResource(slug)
  const [created, setCreated] = useState<string | null>(null)
  const { inverseOf: _reverse, ...values } = attempt.data
  void _reverse
  const finish = (localId: string | null) => {
    if (!localId) return onDone(null)
    setCreated(localId)
    deprecate
      .mutateAsync({ localId: old.local_id ?? "", replacedBy: { ref: localId }, updatedAt: old.updated_at })
      .then(
        () => onDone(localId),
        () => {}
      )
  }
  return (
    <section className="grid gap-3" aria-label={t("valueTypes.replace")}>
      <h3 className="text-sm font-medium">{t("valueTypes.replace")}</h3>
      {deprecate.error ? <ProblemAlert problem={toProblem(deprecate.error)} /> : null}
      {!created && (
        <ResourceForm
          slug={slug}
          target={{ type: attempt.type, parent: null, values }}
          context={{ ...context, self: null, reverse: undefined }}
          terms={terms}
          onDone={finish}
        />
      )}
    </section>
  )
}
