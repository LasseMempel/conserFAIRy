import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { EntryForm, type Attempt, type Target } from "@/components/resources/edit/entry-form"
import type { FieldContext } from "@/components/resources/edit/field-input"
import { ClassForm, PropertyForm } from "@/components/resources/edit/shaped-forms"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useRegistry } from "@/hooks/use-resources"
import type { TermClasses } from "@/hooks/use-term-classes"
import { toProblem } from "@/lib/api-errors"

type Props = {
  slug: string
  target: Target
  context: FieldContext
  onDone: (localId: string | null) => void
  onDirtyChange?: (dirty: boolean) => void
  /** The term classes of an ontology: classes and properties then get their plain-language inputs (WP-124). */
  terms?: TermClasses
  onReplace?: (attempt: Attempt) => void
}

/**
 * Create or edit a concept, class or property; the inputs come from the property registry (ADR-0012/0016), the form and its
 * conflict handling from `RegistryForm`. Object and datatype properties share one registry, so a change of the value type keeps
 * what was entered.
 */
export function ResourceForm({ slug, target, context, onDone, onDirtyChange, terms, onReplace }: Props) {
  const { t } = useTranslation()
  const type = "resource" in target ? target.resource.type : target.type
  const registry = useRegistry(type)
  if (registry.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (!registry.data) return <ProblemAlert problem={toProblem(registry.error)} />
  const shared = { slug, target, properties: registry.data, context, onDone, onDirtyChange }
  if (terms && (type === OBJECT_PROPERTY || type === DATATYPE_PROPERTY))
    return <PropertyForm {...shared} terms={terms} onReplace={onReplace} />
  if (terms && type === CLASS) return <ClassForm {...shared} terms={terms} />
  return <EntryForm {...shared} />
}
