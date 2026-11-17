import { useTranslation } from "react-i18next"
import type { ProjectOut, ResourceOut } from "@/api/app/types.gen"
import { BuildsOn } from "@/components/ontology/builds-on"
import { CheckCount, CheckHint } from "@/components/ontology/check-hint"
import { EntryFilters } from "@/components/ontology/entry-filters"
import { ValueSummary } from "@/components/ontology/value-summary"
import { ProblemAlert } from "@/components/problem-alert"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { LangText } from "@/components/values/lang-text"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useAllResources, useMergedTree } from "@/hooks/use-resources"
import { useOntologyChecks, type CheckCode } from "@/hooks/use-ontology-checks"
import { useOntologyFilters } from "@/hooks/use-ontology-filters"
import { useBuiltOn, type ReusingProject } from "@/hooks/use-reuse"
import { useSelectedItem } from "@/hooks/use-selected-item"
import { useTermClasses, type TermClasses } from "@/hooks/use-term-classes"
import { toProblem } from "@/lib/api-errors"
import { isDeprecated } from "@/lib/ontology-graph-filter"
import { isForeign } from "@/lib/resources"
import { labelOf } from "@/lib/tree"

const TYPES = [OBJECT_PROPERTY, DATATYPE_PROPERTY, CLASS]

function Row({
  project,
  property,
  refs,
  terms,
  hint,
}: {
  project: ProjectOut
  property: ResourceOut
  refs: RefHandler
  terms?: TermClasses
  hint?: CheckCode
}) {
  const { t } = useTranslation()
  const id = property.local_id ?? ""
  return (
    <TableRow>
      <TableCell>
        <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => refs.open(id)}>
          <LangText value={property.data.label as Record<string, string> | undefined} />
        </button>
      </TableCell>
      <TableCell>
        <PropertyValue value={property.data.domain} refs={refs} compact />
      </TableCell>
      <TableCell>{terms && <ValueSummary property={property} terms={terms} refs={refs} />}</TableCell>
      <TableCell className="flex flex-wrap gap-1">
        {property.status === "deprecated" && <Badge variant="destructive">{t("resources.deprecated")}</Badge>}
        {isForeign(project, property.local_id) && <Badge variant="secondary">{t("resources.foreign")}</Badge>}
        <CheckHint code={hint} short />
      </TableCell>
    </TableRow>
  )
}

/** Object and datatype properties with "applies to" and the value in plain words (WP-124) (labels for classes of the project, safe links otherwise); all of them,
 * loaded page by page (WP-116), with their number; those no longer in use only when the switch shared with the class views is on
 * (WP-128 D2). */
export function PropertyTable({ project }: { project: ReusingProject }) {
  const { t, i18n } = useTranslation()
  const [selected, select, creating, create] = useSelectedItem()
  const objects = useAllResources(project.slug, OBJECT_PROPERTY)
  const datatypes = useAllResources(project.slug, DATATYPE_PROPERTY)
  const tree = useMergedTree(project.slug, TYPES, i18n.language.split("-")[0])
  const builtOn = useBuiltOn(project)
  const terms = useTermClasses(project.slug, builtOn, true)
  const checks = useOntologyChecks(project.slug)
  const filters = useOntologyFilters(project, tree.data, selected, select)
  const refs: RefHandler = { label: (id) => (tree.data?.nodes.has(id) ? labelOf(tree.data, id) : null), open: select }
  const error = objects.error ?? datatypes.error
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
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" role="status">
          {objects.data &&
            datatypes.data &&
            t("resources.propertyCount", { count: objects.data.count + datatypes.data.count })}
        </p>
        <CheckCount checks={checks} />
        <NewResourceButton project={project} type={OBJECT_PROPERTY} onCreate={create} />
      </div>
      <EntryFilters filters={filters} />
      {(objects.isLoading || datatypes.isLoading) && <Spinner aria-label={t("common.loading")} />}
      {error && <ProblemAlert problem={toProblem(error)} />}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("resources.label")}</TableHead>
            <TableHead>{t("resources.properties.domain")}</TableHead>
            <TableHead>{t("resources.properties.range")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("resources.status")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((property) => (
            <Row
              key={property.local_id}
              project={project}
              property={property}
              refs={refs}
              terms={terms}
              hint={checks.codeOf(property.local_id ?? "")}
            />
          ))}
        </TableBody>
      </Table>
      {objects.data && datatypes.data && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("resources.empty")}</p>
      )}
      <ResourceDetail
        project={project}
        tree={tree.data}
        localId={selected}
        onSelect={select}
        creating={creating}
        onCreate={create}
      />
    </div>
  )
}
