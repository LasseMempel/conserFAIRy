import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { ResourceTree } from "@/components/resources/resource-tree"
import { CLASS, useResourceTree } from "@/hooks/use-resources"
import { useSelectedItem } from "@/hooks/use-selected-item"
import { useTreeMove } from "@/hooks/use-tree-move"
import { toProblem } from "@/lib/api-errors"

/** The class hierarchy (`rdfs:subClassOf` inside the project; classes whose parents are external are roots) with the detail panel. */
export function ClassBrowser({ project }: { project: ProjectOut }) {
  const { t, i18n } = useTranslation()
  const [selected, select, creating, create] = useSelectedItem()
  const tree = useResourceTree(project.slug, CLASS, i18n.language.split("-")[0])
  const move = useTreeMove(project, tree.data)
  return (
    <div className="grid gap-3">
      <div className="flex justify-end"><NewResourceButton project={project} type={CLASS} onCreate={create} /></div>
      {tree.isLoading && <Spinner aria-label={t("common.loading")} />}
      {tree.error && <ProblemAlert problem={toProblem(tree.error)} />}
      <MoveFeedback notice={move.notice} mutation={move.mutation} />
      {tree.data && <ResourceTree tree={tree.data} selected={selected} onSelect={select} label={t("resources.classTree")}
        {...move.treeProps} />}
      <ResourceDetail project={project} tree={tree.data} localId={selected} onSelect={select} creating={creating} onCreate={create}
        onDirtyChange={move.setDirty} />
    </div>
  )
}
