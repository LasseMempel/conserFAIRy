import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { ConnectionsSection } from "@/components/connections/connections-section"
import { EntryRdf } from "@/components/entry-rdf"
import { ValueSummary } from "@/components/ontology/value-summary"
import { Badge } from "@/components/ui/badge"
import { useEditor } from "@/components/resources/edit/use-editor"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { ResourceFields } from "@/components/resources/resource-fields"
import { CopyButton } from "@/components/values/copy-button"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { CLASS, DATATYPE_PROPERTY, OBJECT_PROPERTY, useRegistry } from "@/hooks/use-resources"
import type { ReusingProject } from "@/hooks/use-reuse"
import { isForeign, notationOf } from "@/lib/resources"
import { ancestorsOf, type Tree } from "@/lib/tree"
import { refIds } from "@/lib/value-types"

const PROPERTY_TYPES = [OBJECT_PROPERTY, DATATYPE_PROPERTY]

function RefList({ ids, refs }: { ids: string[]; refs: RefHandler }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {ids.map((id) => (
        <li key={id}>
          <PropertyValue value={{ ref: id }} refs={refs} />
        </li>
      ))}
    </ul>
  )
}

/**
 * The resource's values, path and children first (derived from the tree, never stored); code, web address and type as a secondary
 * line (ADR-0023). A property's value in plain words; its OWL type and range address only in "Technical details" (WP-124).
 * What other projects link to it under "Connections" (WP-162).
 */
export function ResourceBody({
  project,
  tree,
  resource,
}: {
  project: ReusingProject
  tree?: Tree
  resource: ResourceOut
}) {
  const { t } = useTranslation()
  const editor = useEditor()
  const { refs } = editor
  const registry = useRegistry(resource.type)
  const label = usePropertyLabel()
  const id = resource.local_id ?? ""
  const path = tree ? ancestorsOf(tree, id) : []
  const narrower = tree?.children.get(id) ?? []
  const notation = notationOf(resource)
  const property = Boolean(editor.terms) && PROPERTY_TYPES.includes(resource.type)
  const technicalRows = property
    ? [
        { label: t("valueTypes.owlType"), value: resource.type, mono: true },
        { label: t("valueTypes.rangeAddress"), value: refIds(resource.data.range).join(" · "), mono: true },
      ]
    : []
  return (
    <div className="grid gap-4 px-4 pb-4 text-sm">
      {(resource.status === "deprecated" || isForeign(project, resource.local_id)) && (
        <div className="flex flex-wrap gap-1">
          {resource.status === "deprecated" && <Badge variant="destructive">{t("resources.deprecated")}</Badge>}
          {isForeign(project, resource.local_id) && <Badge variant="secondary">{t("resources.foreign")}</Badge>}
        </div>
      )}
      {resource.replaced_by && (
        <p>
          <span className="text-muted-foreground">{t("resources.replacedBy")}: </span>
          <PropertyValue value={resource.replaced_by} refs={refs} />
        </p>
      )}
      {path.length > 0 && (
        <nav aria-label={t("resources.path")}>
          <ol className="flex flex-wrap items-center gap-1 text-xs">
            {path.map((ancestor) => (
              <li key={ancestor} className="after:ml-1 after:content-['›']">
                <PropertyValue value={{ ref: ancestor }} refs={refs} />
              </li>
            ))}
          </ol>
        </nav>
      )}
      {property && editor.terms && (
        <p>
          <span className="font-medium">{label("range")}: </span>
          <ValueSummary property={resource} terms={editor.terms} refs={refs} />
        </p>
      )}
      {resource.type === CLASS && editor.terms?.terms.has(id) && (
        <p>
          <span className="font-medium">{t("valueTypes.entries")}: </span>
          {t("valueTypes.termEntries")}
        </p>
      )}
      {registry.data && (
        <ResourceFields
          data={resource.data}
          properties={registry.data}
          refs={refs}
          technicalOnly={property ? ["range"] : undefined}
          technicalRows={technicalRows}
          technicalExtra={id ? <EntryRdf slug={project.slug} entry={{ resource: id }} /> : undefined}
        />
      )}
      {resource.inverse && !resource.data.inverseOf && (
        <p>
          <span className="font-medium">{label("inverseOf")}: </span>
          <PropertyValue value={resource.inverse} refs={refs} />
        </p>
      )}
      {narrower.length > 0 && (
        <section className="grid gap-1">
          <h3 className="text-xs font-medium text-muted-foreground uppercase">
            {t("resources.children", { count: narrower.length })}
          </h3>
          <RefList ids={narrower} refs={refs} />
        </section>
      )}
      {id && <ConnectionsSection slug={project.slug} entry={{ resource: id }} />}
      <p className="flex flex-wrap items-center gap-x-2 border-t pt-3 text-xs text-muted-foreground">
        {notation && (
          <span>
            {t("resources.notation")}: <span className="font-mono">{notation}</span>
          </span>
        )}
        {resource.uri && (
          <span className="flex items-center gap-1">
            <span className="font-mono break-all">{resource.uri}</span>
            <CopyButton value={resource.uri} />
          </span>
        )}
        {!property && <span className="font-mono">{resource.type}</span>}
      </p>
    </div>
  )
}
