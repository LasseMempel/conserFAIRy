import { useTranslation } from "react-i18next"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { EntryForm, type Attempt, type Target } from "@/components/resources/edit/entry-form"
import { useEditor } from "@/components/resources/edit/use-editor"
import { ClassForm, PropertyForm } from "@/components/resources/edit/shaped-forms"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useRegistry } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"

type Props = {
  target: Target
  onDone: (localId: string | null) => void
  onDirtyChange?: (dirty: boolean) => void
  onReplace?: (attempt: Attempt) => void
}

/**
 * Create or edit a concept, class or property; the inputs come from the property registry (ADR-0012/0016), the form and its
 * conflict handling from `RegistryForm`. Object and datatype properties share one registry, so a change of the value type keeps
 * what was entered. In an ontology (the editor has its term classes) classes and properties get their plain-language inputs (WP-124).
 */
export function ResourceForm({ target, onDone, onDirtyChange, onReplace }: Props) {
  const { t } = useTranslation()
  const { terms } = useEditor()
  const type = "resource" in target ? target.resource.type : target.type
  const registry = useRegistry(type)
  if (registry.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (!registry.data) return <ProblemAlert problem={toProblem(registry.error)} />
  const shared = { target, properties: registry.data, onDone, onDirtyChange }
  if (terms && (type === OBJECT_PROPERTY || type === DATATYPE_PROPERTY))
    return <PropertyForm {...shared} onReplace={onReplace} />
  if (terms && type === CLASS) return <ClassForm {...shared} />
  return <EntryForm {...shared} />
}
