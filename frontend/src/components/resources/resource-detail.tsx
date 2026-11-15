import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ResourceOut } from "@/api/app/types.gen"
import { FindBeforeCreate } from "@/components/ontology/find-before-create"
import { ValueSummary } from "@/components/ontology/value-summary"
import { ProblemAlert } from "@/components/problem-alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import type { FieldContext } from "@/components/resources/edit/field-input"
import type { Attempt } from "@/components/resources/edit/entry-form"
import { ReplaceProperty } from "@/components/resources/replace-property"
import { ResourceForm } from "@/components/resources/edit/resource-form"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { ResourceFields } from "@/components/resources/resource-fields"
import { ResourceMenu } from "@/components/resources/resource-menu"
import { CopyButton } from "@/components/values/copy-button"
import { LangText } from "@/components/values/lang-text"
import { usePropertyLabel } from "@/hooks/use-property-label"
import { CLASS, DATATYPE_PROPERTY, HIERARCHY, OBJECT_PROPERTY, useRegistry, useResource } from "@/hooks/use-resources"
import { useTermClasses, type TermClasses } from "@/hooks/use-term-classes"
import { elementKind, useBuiltOn, useReuseSearch, type BuiltOn, type ReusingProject } from "@/hooks/use-reuse"
import type { NewItem } from "@/hooks/use-selected-item"
import { toProblem } from "@/lib/api-errors"
import { isForeign, kindOf, mayEditResource, notationOf } from "@/lib/resources"
import { canEdit } from "@/lib/roles"
import { ancestorsOf, labelOf, type Tree } from "@/lib/tree"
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

function Body({
  project,
  tree,
  resource,
  refs,
  terms,
}: {
  project: ReusingProject
  tree?: Tree
  resource: ResourceOut
  refs: RefHandler
  terms?: TermClasses
}) {
  const { t } = useTranslation()
  const registry = useRegistry(resource.type)
  const label = usePropertyLabel()
  const id = resource.local_id ?? ""
  const path = tree ? ancestorsOf(tree, id) : []
  const narrower = tree?.children.get(id) ?? []
  const notation = notationOf(resource)
  // A property's value in plain words; its OWL type and range address only in "Technical details" (WP-124).
  const property = Boolean(terms) && PROPERTY_TYPES.includes(resource.type)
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
      {property && terms && (
        <p>
          <span className="font-medium">{label("range")}: </span>
          <ValueSummary property={resource} terms={terms} refs={refs} />
        </p>
      )}
      {resource.type === CLASS && terms?.terms.has(id) && (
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

type Props = {
  project: ReusingProject
  tree?: Tree
  localId: string | null
  onSelect: (localId: string | null) => void
  /** A new entry being written (from the URL, `useSelectedItem`); `onCreate` starts one ("New child here"). */
  creating?: NewItem | null
  onCreate?: (item: NewItem) => void
  /** "Add property" on a class: a new property that applies to it (WP-124 task 4); the values are not kept in the URL. */
  onNewProperty?: (values: Record<string, unknown>) => void
  /** Reports whether the edit form of an entry has unsaved changes (a tree move of that entry waits, WP-033). */
  onDirtyChange?: (localId: string, dirty: boolean) => void
}

type Shared = { refs: RefHandler; builtOn: BuiltOn; context: FieldContext; terms?: TermClasses }

function Existing({
  project,
  tree,
  localId,
  onSelect,
  onCreate,
  onNewProperty,
  onDirtyChange,
  refs,
  builtOn,
  context,
  terms,
}: Props & Shared & { localId: string }) {
  const { t } = useTranslation()
  const resource = useResource(project.slug, localId)
  const [editing, setEditing] = useState(false)
  const [replacing, setReplacing] = useState<Attempt | null>(null)
  const [moved, setMoved] = useState<string | null>(null)
  const loaded = resource.data
  const title = (loaded?.data.prefLabel ?? loaded?.data.label) as Record<string, string> | undefined
  const mayEdit = loaded && mayEditResource(project, localId)
  // A copy taken from a built-on data model can only be removed again (WP-119); the server refuses while own entries use it.
  const reusedFrom =
    loaded && canEdit(project) && isForeign(project, localId)
      ? (builtOn.sourceOf(localId) ?? (builtOn.imports.length === 1 ? builtOn.imports[0].project : null))
      : null
  return (
    <>
      <SheetHeader>
        <SheetTitle>{title ? <LangText value={title} /> : localId}</SheetTitle>
        <SheetDescription className="sr-only">{t("resources.detail")}</SheetDescription>
        {mayEdit && !editing && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {t("resources.edit")}
            </Button>
            {onCreate && HIERARCHY[loaded.type] && (
              <Button size="sm" variant="outline" onClick={() => onCreate({ type: loaded.type, parent: localId })}>
                {t("resources.newChild")}
              </Button>
            )}
            {onNewProperty && loaded.type === CLASS && (
              <Button size="sm" variant="outline" onClick={() => onNewProperty({ domain: [{ ref: localId }] })}>
                {t("valueTypes.addProperty")}
              </Button>
            )}
            <ResourceMenu
              slug={project.slug}
              resource={loaded}
              tree={tree}
              refs={refs}
              onDeleted={() => onSelect(null)}
              onMoved={setMoved}
            />
          </div>
        )}
        {reusedFrom && loaded && (
          <div className="flex justify-end">
            <ResourceMenu
              slug={project.slug}
              resource={loaded}
              refs={refs}
              onDeleted={() => onSelect(null)}
              onMoved={setMoved}
              reusedFrom={reusedFrom}
            />
          </div>
        )}
        {moved && !editing && (
          <p role="status" className="text-sm text-muted-foreground">
            {moved}
          </p>
        )}
      </SheetHeader>
      {resource.isLoading && <Spinner aria-label={t("common.loading")} className="mx-4" />}
      {resource.error && (
        <div className="px-4">
          <ProblemAlert problem={toProblem(resource.error)} />
        </div>
      )}
      {loaded && editing && !replacing && (
        <div className="px-4">
          <ResourceForm
            slug={project.slug}
            target={{ resource: loaded }}
            context={{ ...context, self: localId, reverse: { slug: project.slug, resource: loaded } }}
            terms={terms}
            onReplace={setReplacing}
            onDirtyChange={onDirtyChange && ((dirty) => onDirtyChange(localId, dirty))}
            onDone={(id) => {
              setEditing(false)
              setMoved(null)
              if (id !== localId) onSelect(id)
            }}
          />
        </div>
      )}
      {loaded && replacing && (
        <div className="px-4">
          <ReplaceProperty
            slug={project.slug}
            old={loaded}
            attempt={replacing}
            context={context}
            terms={terms}
            onDone={(id) => {
              setReplacing(null)
              setEditing(false)
              if (id) onSelect(id)
            }}
          />
        </div>
      )}
      {loaded && !editing && <Body project={project} tree={tree} resource={loaded} refs={refs} terms={terms} />}
    </>
  )
}

/** A new entry: in a data model that builds on others, a new top-level class or property first searches those (D2, WP-119). */
function NewEntry({
  project,
  writing,
  onSelect,
  builtOn,
  taken,
  context,
  terms,
}: Props & {
  writing: NewItem
  builtOn: BuiltOn
  taken: (uri: string) => boolean
  context: FieldContext
  terms?: TermClasses
}) {
  const { t } = useTranslation()
  const [own, setOwn] = useState(false)
  const kind = elementKind(writing.type)
  const findFirst = !own && kind && !writing.parent && !writing.values && builtOn.elements.some((e) => e.kind === kind)
  return (
    <>
      <SheetHeader>
        <SheetTitle>{t(`resources.new.${kindOf(writing.type)}`)}</SheetTitle>
        <SheetDescription className="sr-only">{t("resources.detail")}</SheetDescription>
      </SheetHeader>
      <div className="px-4">
        {findFirst ? (
          <FindBeforeCreate
            slug={project.slug}
            kind={kind}
            builtOn={builtOn}
            taken={taken}
            onFound={onSelect}
            onOwn={() => setOwn(true)}
          />
        ) : (
          <ResourceForm slug={project.slug} target={writing} context={context} terms={terms} onDone={onSelect} />
        )}
      </div>
    </>
  )
}

/**
 * Side panel: the resource's values, path and children first (derived from the tree, never stored); code, web address and type as a
 * secondary line (ADR-0023). Editors switch it to the edit form, or write a new entry in it.
 */
export function ResourceDetail(props: Props) {
  const { i18n } = useTranslation()
  const { project, tree, localId, onSelect, creating = null } = props
  const refs: RefHandler = { label: (id) => (tree?.nodes.has(id) ? labelOf(tree, id) : null), open: onSelect }
  const writing = creating && mayEditResource(project, null) ? creating : null
  const builtOn = useBuiltOn(project)
  const taken = (uri: string) => tree?.nodes.has(uri) ?? false
  const reuse = useReuseSearch(project.slug, builtOn, taken, i18n.language)
  const context: FieldContext = { languages: project.languages, tree, refs, self: null, reuse }
  const terms = useTermClasses(project.slug, builtOn, project.kind === "ontology")
  return (
    <Sheet open={Boolean(localId || writing)} onOpenChange={(open) => !open && onSelect(null)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {writing && (
          <NewEntry
            key={writing.type}
            {...props}
            writing={writing}
            builtOn={builtOn}
            taken={taken}
            context={context}
            terms={terms}
          />
        )}
        {!writing && localId && (
          <Existing
            key={localId}
            {...props}
            localId={localId}
            refs={refs}
            builtOn={builtOn}
            context={context}
            terms={terms}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
