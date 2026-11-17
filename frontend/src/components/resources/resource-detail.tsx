import { useState } from "react"
import { useTranslation } from "react-i18next"
import { CheckHint } from "@/components/ontology/check-hint"
import { FindBeforeCreate } from "@/components/ontology/find-before-create"
import { ProblemAlert } from "@/components/problem-alert"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { EditorProvider, FieldScope } from "@/components/resources/edit/editor-context"
import { useEditor } from "@/components/resources/edit/use-editor"
import type { FieldContext } from "@/components/resources/edit/field-input"
import type { Attempt } from "@/components/resources/edit/entry-form"
import { ReplaceProperty } from "@/components/resources/replace-property"
import { ResourceForm } from "@/components/resources/edit/resource-form"
import type { RefHandler } from "@/components/resources/property-value"
import { ResourceBody } from "@/components/resources/resource-body"
import { ResourceMenu } from "@/components/resources/resource-menu"
import { LangText } from "@/components/values/lang-text"
import { CLASS, HIERARCHY, useResource } from "@/hooks/use-resources"
import { useOntologyChecks } from "@/hooks/use-ontology-checks"
import { useTermClasses } from "@/hooks/use-term-classes"
import { elementKind, useBuiltOn, useReuseSearch, type ReusingProject } from "@/hooks/use-reuse"
import type { NewItem } from "@/hooks/use-selected-item"
import { toProblem } from "@/lib/api-errors"
import { isForeign, kindOf, mayEditResource } from "@/lib/resources"
import { canEdit } from "@/lib/roles"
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
}

function Existing({
  project,
  tree,
  localId,
  onSelect,
  onCreate,
  onNewProperty,
  onDirtyChange,
}: Props & { localId: string }) {
  const { t } = useTranslation()
  const { refs, builtOn } = useEditor()
  const resource = useResource(project.slug, localId)
  const hint = useOntologyChecks(project.slug, project.kind === "ontology").codeOf(localId)
  const [editing, setEditing] = useState(false)
  const [replacing, setReplacing] = useState<Attempt | null>(null)
  const [moved, setMoved] = useState<string | null>(null)
  const loaded = resource.data
  const title = (loaded?.data.prefLabel ?? loaded?.data.label) as Record<string, string> | undefined
  const mayEdit = loaded && mayEditResource(project, localId)
  // A copy taken from a built-on data model can only be removed again (WP-119); the server refuses while own entries use it.
  const reusedFrom =
    loaded && builtOn && canEdit(project) && isForeign(project, localId)
      ? (builtOn.sourceOf(localId) ?? (builtOn.imports.length === 1 ? builtOn.imports[0].project : null))
      : null
  return (
    <>
      <SheetHeader>
        <SheetTitle>{title ? <LangText value={title} /> : localId}</SheetTitle>
        <SheetDescription className="sr-only">{t("resources.detail")}</SheetDescription>
        <CheckHint code={hint} />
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
        <EditorProvider slug={project.slug} context={context} terms={terms} builtOn={builtOn}>
          {writing && <NewEntry key={writing.type} {...props} writing={writing} taken={taken} />}
          {!writing && localId && <Existing key={localId} {...props} localId={localId} />}
        </EditorProvider>
      </SheetContent>
    </Sheet>
  )
}
