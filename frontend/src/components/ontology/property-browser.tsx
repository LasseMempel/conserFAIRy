import { useTranslation } from "react-i18next"
import { BuildsOn } from "@/components/ontology/builds-on"
import { EntryFilters } from "@/components/ontology/entry-filters"
import { OntologySplitView } from "@/components/ontology/ontology-split-view"
import { PropertyTable } from "@/components/ontology/property-table"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import type { RefHandler } from "@/components/resources/property-value"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { useNameSources } from "@/hooks/use-entry-names"
import {
  CLASS,
  DATATYPE_PROPERTY,
  OBJECT_PROPERTY,
  useAllResources,
  useMergedTree,
  useResourceTree,
} from "@/hooks/use-resources"
import { useOntologyFilters } from "@/hooks/use-ontology-filters"
import { useOntologyView } from "@/hooks/use-ontology-view"
import { useBuiltOn, type ReusingProject } from "@/hooks/use-reuse"
import { useTermClasses } from "@/hooks/use-term-classes"
import { toProblem } from "@/lib/api-errors"
import { isDeprecated } from "@/lib/ontology-graph-filter"
import { labelOf } from "@/lib/tree"

const TYPES = [OBJECT_PROPERTY, DATATYPE_PROPERTY, CLASS]

/** The properties as a table (all of them, loaded page by page, WP-116, with their number) with the class graph beside it, where
 * the selected property's edges stand out (WP-129 D3); those no longer in use only when the switch shared with the class page is on
 * (WP-128 D2). */
export function PropertyBrowser({ project }: { project: ReusingProject }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.split("-")[0]
  const view = useOntologyView()
  const objects = useAllResources(project.slug, OBJECT_PROPERTY)
  const datatypes = useAllResources(project.slug, DATATYPE_PROPERTY)
  const tree = useMergedTree(project.slug, TYPES, lang)
  const classes = useResourceTree(project.slug, CLASS, lang)
  const builtOn = useBuiltOn(project)
  const terms = useTermClasses(project.slug, builtOn, true)
  const filters = useOntologyFilters(project, tree.data, view.selected, view.select)
  const names = useNameSources(tree.data, builtOn)
  const refs: RefHandler = {
    label: (id) => (tree.data?.nodes.has(id) ? labelOf(tree.data, id) : null),
    open: view.select,
  }
  const error = objects.error ?? datatypes.error
  const loaded = objects.data && datatypes.data
  const rows = [...(objects.data?.items ?? []), ...(datatypes.data?.items ?? [])].filter(
    (p) => filters.options.deprecated || !isDeprecated(p.status)
  )
  return (
    <div className="grid gap-3">
      <BuildsOn
        project={project}
        kind="property"
        builtOn={builtOn}
        taken={(uri) => tree.data?.nodes.has(uri) ?? false}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" role="status">
          {loaded && t("resources.propertyCount", { count: objects.data!.count + datatypes.data!.count })}
        </p>
        <NewResourceButton project={project} type={OBJECT_PROPERTY} onCreate={view.create} />
      </div>
      <EntryFilters filters={filters} foreign />
      {(objects.isLoading || datatypes.isLoading) && <Spinner aria-label={t("common.loading")} />}
      {error && <ProblemAlert problem={toProblem(error)} />}
      <OntologySplitView
        list={
          loaded && (
            <PropertyTable
              project={project}
              properties={rows}
              refs={refs}
              terms={terms}
              names={names}
              selected={view.selected}
            />
          )
        }
        project={project}
        classes={classes.data}
        view={view}
        options={filters.options}
        highlight={view.selected}
      />
      <ResourceDetail
        project={project}
        tree={tree.data}
        localId={view.selected}
        onSelect={view.select}
        creating={view.creating}
        onCreate={view.create}
        onNewProperty={view.newProperty}
        onDirtyChange={view.setDirty}
        beside
      />
    </div>
  )
}
