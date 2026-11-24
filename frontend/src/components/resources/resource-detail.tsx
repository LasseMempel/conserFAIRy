import { useState } from "react"
import type { ResourceOut } from "@/api/app/types.gen"
import { useTranslation } from "react-i18next"
import { CheckHint } from "@/components/ontology/check-hint"
import { FindBeforeCreate } from "@/components/ontology/find-before-create"
import { ActionMenu } from "@/components/graph/context-menu"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { EditorProvider, FieldScope } from "@/components/resources/edit/editor-context"
import { useEditor } from "@/components/resources/edit/use-editor"
import type { FieldContext } from "@/components/resources/edit/field-input"
import type { Attempt } from "@/components/resources/edit/entry-form"
import { EntryDialogs } from "@/components/resources/entry-dialogs"
import { ReplaceProperty } from "@/components/resources/replace-property"
import { ResourceForm } from "@/components/resources/edit/resource-form"
import type { RefHandler } from "@/components/resources/property-value"
import { ResourceBody } from "@/components/resources/resource-body"
import { LangText } from "@/components/values/lang-text"
import { useEntryActions } from "@/hooks/use-entry-actions"
import { useResource } from "@/hooks/use-resources"
import { useOntologyChecks } from "@/hooks/use-ontology-checks"
import { useTermClasses } from "@/hooks/use-term-classes"
import { elementKind, useBuiltOn, useReuseSearch, type ReusingProject } from "@/hooks/use-reuse"
import type { NewItem } from "@/hooks/use-selected-item"
import { toProblem } from "@/lib/api-errors"
import { kindOf, mayEditResource } from "@/lib/resources"
import { labelOf, type Tree } from "@/lib/tree"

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
  /** In the graph view the entry's actions are in the graph's menus (WP-191 D3): the panel keeps only "Edit", and it leaves the graph
   * usable (not modal; closed by its button or Escape, not by a click in the graph). */
  inGraph?: boolean
}

type ActionProps = Pick<Props, "project" | "tree" | "onSelect" | "onCreate" | "onNewProperty" | "inGraph"> & {
  resource: ResourceOut
  onEdit: () => void
  onMoved: (notice: string) => void
}

/** "Edit", the actions that add something (as buttons) and the others behind "⋯", all from `useEntryActions` (WP-191 D1). */
function DetailActions({
  project,
  tree,
  resource,
  inGraph,
  onEdit,
  onSelect,
  onCreate,
  onNewProperty,
  onMoved,
}: ActionProps) {
  const { t } = useTranslation()
  const { refs, builtOn } = useEditor()
  const entry = useEntryActions({ project, builtOn, movable: Boolean(tree), onCreate, onNewProperty })
  const localId = resource.local_id ?? ""
  const actions = inGraph ? [] : entry.actionsFor({ localId, type: resource.type })
  const mayEdit = mayEditResource(project, localId)
  if (!mayEdit && !actions.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {mayEdit && (
        <Button size="sm" variant="outline" onClick={onEdit}>
          {t("resources.edit")}
        </Button>
      )}
      {actions
        .filter((action) => action.group === "create")
        .map((action) => (
          <Button key={action.id} size="sm" variant="outline" disabled={action.disabled} onClick={action.run}>
            {action.label}
          </Button>
        ))}
      <ActionMenu
        actions={actions.filter((action) => action.group !== "create")}
        label={t("resources.menu")}
        size="icon-sm"
        className={mayEdit ? undefined : "ml-auto"}
      />
      <EntryDialogs
        slug={project.slug}
        dialog={entry.dialog}
        tree={tree}
        refs={refs}
        onClose={entry.close}
        onDeleted={() => onSelect(null)}
        onMoved={onMoved}
      />
    </div>
  )
}

function Existing({
  project,
  tree,
  localId,
  onSelect,
  onCreate,
  onNewProperty,
  onDirtyChange,
  inGraph,
}: Props & { localId: string }) {
  const { t } = useTranslation()
  const resource = useResource(project.slug, localId)
  const hint = useOntologyChecks(project.slug, project.kind === "ontology").codeOf(localId)
  const [editing, setEditing] = useState(false)
  const [replacing, setReplacing] = useState<Attempt | null>(null)
  const [moved, setMoved] = useState<string | null>(null)
  const loaded = resource.data
  const title = (loaded?.data.prefLabel ?? loaded?.data.label) as Record<string, string> | undefined
  return (
    <>
      <SheetHeader>
        <SheetTitle>{title ? <LangText value={title} /> : localId}</SheetTitle>
        <SheetDescription className="sr-only">{t("resources.detail")}</SheetDescription>
        <CheckHint code={hint} />
        {loaded && !editing && (
          <DetailActions
            project={project}
            tree={tree}
            resource={loaded}
            inGraph={inGraph}
            onEdit={() => setEditing(true)}
            onSelect={onSelect}
            onCreate={onCreate}
            onNewProperty={onNewProperty}
            onMoved={setMoved}
          />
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
          <FieldScope override={{ self: localId, reverse: { slug: project.slug, resource: loaded } }}>
            <ResourceForm
              target={{ resource: loaded }}
              onReplace={setReplacing}
              onDirtyChange={onDirtyChange && ((dirty) => onDirtyChange(localId, dirty))}
              onDone={(id) => {
                setEditing(false)
                setMoved(null)
                if (id !== localId) onSelect(id)
              }}
            />
          </FieldScope>
        </div>
      )}
      {loaded && replacing && (
        <div className="px-4">
          <ReplaceProperty
            old={loaded}
            attempt={replacing}
            onDone={(id) => {
              setReplacing(null)
              setEditing(false)
              if (id) onSelect(id)
            }}
          />
        </div>
      )}
      {loaded && !editing && <ResourceBody project={project} tree={tree} resource={loaded} />}
    </>
  )
}

/** A new entry: in a data model that builds on others, a new top-level class or property first searches those (D2, WP-119). */
function NewEntry({
  project,
  writing,
  onSelect,
  taken,
}: Props & { writing: NewItem; taken: (uri: string) => boolean }) {
  const { t } = useTranslation()
  const { builtOn } = useEditor()
  const [own, setOwn] = useState(false)
  const kind = elementKind(writing.type)
  const findFirst = !own && kind && !writing.parent && !writing.values && builtOn?.elements.some((e) => e.kind === kind)
  return (
    <>
      <SheetHeader>
        <SheetTitle>{t(`resources.new.${kindOf(writing.type)}`)}</SheetTitle>
        <SheetDescription className="sr-only">{t("resources.detail")}</SheetDescription>
      </SheetHeader>
      <div className="px-4">
        {findFirst && builtOn ? (
          <FindBeforeCreate
            slug={project.slug}
            kind={kind}
            builtOn={builtOn}
            taken={taken}
            onFound={onSelect}
            onOwn={() => setOwn(true)}
          />
        ) : (
          <ResourceForm target={writing} onDone={onSelect} />
        )}
      </div>
    </>
  )
}

/**
 * Side panel: the resource's values (`ResourceBody`); editors switch it to the edit form, or write a new entry in it. It provides the
 * editor (`EditorProvider`, WP-153) that the forms and inputs below read.
 */
export function ResourceDetail(props: Props) {
  const { i18n } = useTranslation()
  const { project, tree, localId, onSelect, creating = null, inGraph = false } = props
  const refs: RefHandler = { label: (id) => (tree?.nodes.has(id) ? labelOf(tree, id) : null), open: onSelect }
  const writing = creating && mayEditResource(project, null) ? creating : null
  const builtOn = useBuiltOn(project)
  const taken = (uri: string) => tree?.nodes.has(uri) ?? false
  const reuse = useReuseSearch(project.slug, builtOn, taken, i18n.language)
  const context: FieldContext = { languages: project.languages, tree, refs, self: null, reuse }
  const terms = useTermClasses(project.slug, builtOn, project.kind === "ontology")
  return (
    <Sheet open={Boolean(localId || writing)} onOpenChange={(open) => !open && onSelect(null)} modal={!inGraph}>
      <SheetContent
        className="w-full overflow-y-auto sm:max-w-xl"
        onInteractOutside={inGraph ? (event) => event.preventDefault() : undefined}
      >
        <EditorProvider slug={project.slug} context={context} terms={terms} builtOn={builtOn}>
          {writing && <NewEntry key={writing.type} {...props} writing={writing} taken={taken} />}
          {!writing && localId && <Existing key={localId} {...props} localId={localId} />}
        </EditorProvider>
      </SheetContent>
    </Sheet>
  )
}
