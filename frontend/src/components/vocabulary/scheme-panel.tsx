import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { ResourceFields } from "@/components/resources/resource-fields"
import { CONCEPT, useRegistry, useResourceTree, useScheme } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"

const NO_REFS = { label: () => null, open: () => {} }

/** The concept scheme of a vocabulary (read-only; ADR-0011): stored metadata plus the derived number of top concepts. */
export function SchemePanel({ project }: { project: ProjectOut }) {
  const { t, i18n } = useTranslation()
  const scheme = useScheme(project.slug)
  const registry = useRegistry("skos:ConceptScheme")
  const tree = useResourceTree(project.slug, CONCEPT, i18n.language.split("-")[0])
  if (scheme.isLoading || registry.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (scheme.error) return <ProblemAlert problem={toProblem(scheme.error)} />
  return (
    <div className="grid gap-4">
      <p className="text-sm">
        <span className="text-muted-foreground">{t("resources.topConcepts")}: </span>
        {tree.data ? tree.data.roots.length : t("common.none")}
      </p>
      {scheme.data && <ResourceFields data={scheme.data as Record<string, unknown>} properties={registry.data ?? []} refs={NO_REFS} />}
    </div>
  )
}
