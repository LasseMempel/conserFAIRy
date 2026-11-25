import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { DownloadMenu } from "@/components/download-menu"
import { ProblemAlert } from "@/components/problem-alert"
import { Spinner } from "@/components/ui/spinner"
import { LanguageSwitch } from "@/components/resources/language-switch"
import { NewResourceButton } from "@/components/resources/new-resource-button"
import { MoveFeedback } from "@/components/resources/move-feedback"
import { ResourceDetail } from "@/components/resources/resource-detail"
import { ResourceTree } from "@/components/resources/resource-tree"
import { ViewSwitch } from "@/components/resources/view-switch"
import { ConceptTable } from "@/components/vocabulary/concept-table"
import { CONCEPT, useResourceTree } from "@/hooks/use-resources"
import { useSelectedItem } from "@/hooks/use-selected-item"
import { useTreeMove } from "@/hooks/use-tree-move"
import { useView } from "@/hooks/use-view"
import { toProblem } from "@/lib/api-errors"
import { projectRdfUrl, vocabularyDownloads } from "@/lib/export-urls"
import { mayEditResource } from "@/lib/resources"

/** The concepts of a vocabulary as table or tree (remembered per project) with the detail panel. */
export function ConceptsView({ project }: { project: ProjectOut }) {
  const { t, i18n } = useTranslation()
  const [view, setView] = useView("concepts", project.slug)
  const ui = i18n.language.split("-")[0]
  const [lang, setLang] = useState(project.languages.includes(ui) ? ui : (project.languages[0] ?? "de"))
  const [selected, select, creating, create] = useSelectedItem()
  const tree = useResourceTree(project.slug, CONCEPT, lang)
  const move = useTreeMove(project, tree.data)
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ViewSwitch kind="concepts" value={view} onChange={setView} />
        <div className="flex flex-wrap items-center gap-2">
          <LanguageSwitch languages={project.languages} value={lang} onChange={setLang} />
          <DownloadMenu
            label={t("exports.downloadAll")}
            downloads={vocabularyDownloads((format) => projectRdfUrl(project.slug, format), t)}
          />
          <NewResourceButton project={project} type={CONCEPT} onCreate={create} />
        </div>
      </div>
      {view === "table" && (
        <ConceptTable
          slug={project.slug}
          lang={lang}
          languages={project.languages}
          tree={tree.data}
          onSelect={select}
          mayEdit={(localId) => mayEditResource(project, localId)}
        />
      )}
      {view === "tree" && tree.isLoading && <Spinner aria-label={t("common.loading")} />}
      {view === "tree" && tree.error && <ProblemAlert problem={toProblem(tree.error)} />}
      {view === "tree" && <MoveFeedback notice={move.notice} mutation={move.mutation} />}
      {view === "tree" && tree.data && (
        <ResourceTree
          tree={tree.data}
          selected={selected}
          onSelect={select}
          label={t("resources.conceptTree")}
          {...move.treeProps}
        />
      )}
      <ResourceDetail
        project={project}
        tree={tree.data}
        localId={selected}
        onSelect={select}
        creating={creating}
        onCreate={create}
        onDirtyChange={move.setDirty}
      />
    </div>
  )
}
