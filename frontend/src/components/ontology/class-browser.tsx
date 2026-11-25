import { useTranslation } from "react-i18next"
import { DownloadMenu } from "@/components/download-menu"
import { BuildsOn } from "@/components/ontology/builds-on"
import { ClassTable } from "@/components/ontology/class-table"
import { EntryFilters } from "@/components/ontology/entry-filters"
import { OntologySplitView } from "@/components/ontology/ontology-split-view"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { useNameSources } from "@/hooks/use-entry-names"
import { CLASS, useAllResources, useResourceTree } from "@/hooks/use-resources"
import { useOntologyFilters } from "@/hooks/use-ontology-filters"
import { useOntologyView } from "@/hooks/use-ontology-view"
import { useBuiltOn, type ReusingProject } from "@/hooks/use-reuse"
import { toProblem } from "@/lib/api-errors"
import { ontologyDownloads, projectRdfUrl } from "@/lib/export-urls"
import { isDeprecated } from "@/lib/ontology-graph-filter"

/** The classes as a table with the graph beside it (WP-129: no class tree; parents change in the edit form or by connecting classes
 * in the graph, WP-118), one selection for both, and the detail panel; switches above both leave out entries no longer in use and,
 * in the graph, the classes of built-on data models (WP-128). */
export function ClassBrowser({ project }: { project: ReusingProject }) {
  const { t, i18n } = useTranslation()
  const view = useOntologyView()
  const tree = useResourceTree(project.slug, CLASS, i18n.language.split("-")[0])
  const classes = useAllResources(project.slug, CLASS)
  const builtOn = useBuiltOn(project)
  const filters = useOntologyFilters(project, tree.data, view.selected, view.select)
  const names = useNameSources(tree.data, builtOn)
  const error = tree.error ?? classes.error
  const rows = (classes.data?.items ?? []).filter((c) => filters.options.deprecated || !isDeprecated(c.status))
  return (
    <div className="grid gap-3">
      <BuildsOn project={project} kind="class" builtOn={builtOn} taken={(uri) => tree.data?.nodes.has(uri) ?? false} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {tree.data ? <EntryFilters filters={filters} foreign /> : <span />}
        <div className="flex flex-wrap items-center gap-2">
          <DownloadMenu
            label={t("exports.downloadAll")}
            downloads={ontologyDownloads((format) => projectRdfUrl(project.slug, format), t)}
          />
          <NewResourceButton project={project} type={CLASS} onCreate={view.create} />
        </div>
      </div>
      {(tree.isLoading || classes.isLoading) && <Spinner aria-label={t("common.loading")} />}
      {error && <ProblemAlert problem={toProblem(error)} />}
      <OntologySplitView
        list={
          classes.data && (
            <ClassTable project={project} classes={rows} names={names} selected={view.selected} onSelect={view.pick} />
          )
        }
        project={project}
        classes={tree.data}
        view={view}
        options={filters.options}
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
