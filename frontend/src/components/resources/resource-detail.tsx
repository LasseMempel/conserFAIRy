import { useTranslation } from "react-i18next"
import type { ProjectOut, ResourceOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { PropertyValue, type RefHandler } from "@/components/resources/property-value"
import { ResourceFields } from "@/components/resources/resource-fields"
import { CopyButton } from "@/components/values/copy-button"
import { LangText } from "@/components/values/lang-text"
import { useRegistry, useResource } from "@/hooks/use-resources"
import { toProblem } from "@/lib/api-errors"
import { isForeign, notationOf } from "@/lib/resources"
import { ancestorsOf, labelOf, type Tree } from "@/lib/tree"

type Props = { project: ProjectOut; tree?: Tree; localId: string | null; onSelect: (localId: string | null) => void }

function RefList({ ids, refs }: { ids: string[]; refs: RefHandler }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {ids.map((id) => <li key={id}><PropertyValue value={{ ref: id }} refs={refs} /></li>)}
    </ul>
  )
}

function Body({ project, tree, resource, refs }: { project: ProjectOut; tree?: Tree; resource: ResourceOut; refs: RefHandler }) {
  const { t } = useTranslation()
  const registry = useRegistry(resource.type)
  const id = resource.local_id ?? ""
  const path = tree ? ancestorsOf(tree, id) : []
  const narrower = tree?.children.get(id) ?? []
  const notation = notationOf(resource)
  return (
    <div className="grid gap-4 px-4 pb-4 text-sm">
      {(resource.status === "deprecated" || isForeign(project, resource.local_id)) && (
        <div className="flex flex-wrap gap-1">
          {resource.status === "deprecated" && <Badge variant="destructive">{t("resources.deprecated")}</Badge>}
          {isForeign(project, resource.local_id) && <Badge variant="secondary">{t("resources.foreign")}</Badge>}
        </div>
      )}
      {resource.replaced_by && (
        <p><span className="text-muted-foreground">{t("resources.replacedBy")}: </span><PropertyValue value={resource.replaced_by} refs={refs} /></p>
      )}
      {path.length > 0 && (
        <nav aria-label={t("resources.path")}>
          <ol className="flex flex-wrap items-center gap-1 text-xs">
            {path.map((ancestor) => <li key={ancestor} className="after:ml-1 after:content-['›']"><PropertyValue value={{ ref: ancestor }} refs={refs} /></li>)}
          </ol>
        </nav>
      )}
      {registry.data && <ResourceFields data={resource.data} properties={registry.data} refs={refs} />}
      {narrower.length > 0 && (
        <section className="grid gap-1">
          <h3 className="text-xs font-medium uppercase text-muted-foreground">{t("resources.children", { count: narrower.length })}</h3>
          <RefList ids={narrower} refs={refs} />
        </section>
      )}
      <p className="flex flex-wrap items-center gap-x-2 border-t pt-3 text-xs text-muted-foreground">
        {notation && <span>{t("resources.notation")}: <span className="font-mono">{notation}</span></span>}
        {resource.uri && <span className="flex items-center gap-1"><span className="font-mono break-all">{resource.uri}</span><CopyButton value={resource.uri} /></span>}
        <span className="font-mono">{resource.type}</span>
      </p>
    </div>
  )
}

/** Side panel: the resource's values, path and children first (derived from the tree, never stored); code, web address and type as a secondary line (ADR-0023). */
export function ResourceDetail({ project, tree, localId, onSelect }: Props) {
  const { t } = useTranslation()
  const resource = useResource(project.slug, localId)
  const refs: RefHandler = { label: (id) => (tree?.nodes.has(id) ? labelOf(tree, id) : null), open: onSelect }
  const loaded = resource.data
  const title = (loaded?.data.prefLabel ?? loaded?.data.label) as Record<string, string> | undefined
  return (
    <Sheet open={Boolean(localId)} onOpenChange={(open) => !open && onSelect(null)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{title ? <LangText value={title} /> : (localId ?? "")}</SheetTitle>
          <SheetDescription className="sr-only">{t("resources.detail")}</SheetDescription>
        </SheetHeader>
        {resource.isLoading && <Spinner aria-label={t("common.loading")} className="mx-4" />}
        {resource.error && <div className="px-4"><ProblemAlert problem={toProblem(resource.error)} /></div>}
        {loaded && <Body project={project} tree={tree} resource={loaded} refs={refs} />}
      </SheetContent>
    </Sheet>
  )
}
