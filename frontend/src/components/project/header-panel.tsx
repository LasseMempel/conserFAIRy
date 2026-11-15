import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { EditorProvider } from "@/components/resources/edit/editor-context"
import { RegistryForm, type FormTexts } from "@/components/resources/edit/registry-form"
import { ResourceFields } from "@/components/resources/resource-fields"
import {
  headerType,
  staleHeader,
  useProjectHeader,
  useUpdateProjectHeader,
  type HeaderOut,
} from "@/hooks/use-project-header"
import { CONCEPT, useRegistry, useResourceTree } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import { mayEditHeader } from "@/lib/resources"

const NO_REFS = { label: () => null, open: () => {} }
const TECHNICAL_ONLY = ["versionInfo"] // the prose version note of an imported data model (WP-120 D3)
const stored = (header: HeaderOut) => ({ data: header.data as Record<string, unknown>, version: header.revision })

/** Number of top concepts, derived from the tree and never stored (ADR-0011). */
function TopConcepts({ slug }: { slug: string }) {
  const { t, i18n } = useTranslation()
  const tree = useResourceTree(slug, CONCEPT, i18n.language.split("-")[0])
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">{t("resources.topConcepts")}: </span>
      {tree.data ? tree.data.roots.length : t("common.none")}
    </p>
  )
}

/**
 * "About this vocabulary" (`skos:ConceptScheme`) or "About this data model" (`owl:Ontology`), stored on the project (ADR-0011);
 * owners switch it to the registry-generated form (WP-040).
 */
export function HeaderPanel({ project }: { project: ProjectOut }) {
  const { t } = useTranslation()
  const header = useProjectHeader(project)
  const registry = useRegistry(headerType(project))
  const save = useUpdateProjectHeader(project)
  const [editing, setEditing] = useState(false)
  if (header.isLoading || registry.isLoading) return <Spinner aria-label={t("common.loading")} />
  if (header.error) return <ProblemAlert problem={toProblem(header.error)} />
  if (!header.data || !registry.data) return <ProblemAlert problem={toProblem(registry.error)} />
  const kind = project.kind === "ontology" ? "ontology" : "vocabulary"
  const texts: FormTexts = {
    title: t(`header.${kind}.edit`),
    refreshed: t("header.refreshed"),
    unsavedDescription: t("header.unsavedDescription"),
    conflictTitle: t("header.conflictTitle"),
    conflictDescription: t("resources.form.conflictDescription"),
  }
  const stale = staleHeader(save.error)
  if (editing) {
    return (
      <EditorProvider slug={project.slug} context={{ languages: project.languages, refs: NO_REFS, self: null }}>
        <RegistryForm
          properties={registry.data}
          stored={stored(header.data)}
          texts={texts}
          saving={save.isPending}
          error={save.error}
          conflict={stale && stored(stale)}
          onReset={() => save.reset()}
          onSave={(data, base) => save.mutateAsync({ data, revision: Number(base) })}
          onDone={() => {
            save.reset()
            setEditing(false)
          }}
        />
      </EditorProvider>
    )
  }
  return (
    <div className="grid gap-4">
      {mayEditHeader(project) && (
        <div>
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            {t(`header.${kind}.edit`)}
          </Button>
        </div>
      )}
      {project.kind === "vocabulary" && <TopConcepts slug={project.slug} />}
      <ResourceFields
        data={header.data.data as Record<string, unknown>}
        properties={registry.data}
        refs={NO_REFS}
        technicalOnly={TECHNICAL_ONLY}
      />
    </div>
  )
}
