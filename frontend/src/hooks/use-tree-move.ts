import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { ProjectOut } from "@/api/app/types.gen"
import { useMoveResource } from "@/hooks/use-resources"
import type { OnMove } from "@/lib/move"
import { mayEditResource } from "@/lib/resources"
import { labelOf, type Tree } from "@/lib/tree"

/** The notice after a move (D3): "Moved X under Y", or to the top level. */
export function useMovedText(tree: Tree | undefined) {
  const { t } = useTranslation()
  const label = (id: string) => (tree ? labelOf(tree, id) : id)
  return (id: string, to: string | null) =>
    to
      ? t("resources.move.movedUnder", { label: label(id), parent: label(to) })
      : t("resources.move.movedTop", { label: label(id) })
}

/**
 * Drag and drop moves of one tree view (the class graph's connections wait for the same `dirty` entry, WP-118): offered to editors of a project that is not fixed, never for imported entries of a reused
 * project nor for the entry whose edit form has unsaved changes (`setDirty`). `notice` is announced after a move.
 */
export function useTreeMove(project: ProjectOut, tree: Tree | undefined) {
  const mutation = useMoveResource(project.slug)
  const movedText = useMovedText(tree)
  const [notice, setNotice] = useState<string | null>(null)
  const [dirty, setDirtyId] = useState<string | null>(null)
  const onMove: OnMove = (localId, from, to) => {
    setNotice(null)
    mutation.mutateAsync({ localId, from, to, replace: false }).then(
      () => setNotice(movedText(localId, to)),
      () => {}
    )
  }
  const treeProps = mayEditResource(project, null)
    ? { onMove, canMove: (id: string) => id !== dirty && mayEditResource(project, id) && !mutation.isPending }
    : {}
  const setDirty = (localId: string, isDirty: boolean) =>
    setDirtyId((current) => (isDirty ? localId : current === localId ? null : current))
  return { treeProps, notice, mutation, setDirty, dirty }
}
